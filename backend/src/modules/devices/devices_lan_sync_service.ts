import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { AnyBulkWriteOperation, Model } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error_codes';
import { generate_unsign_search } from '../../common/helpers/unsign_search_helper';
import { AdbBlacklistGuard } from '../adb/adb_blacklist_guard';
import { AdbManagerService } from '../adb/adb_manager_service';
import { parse_lan_subnet_range } from '../system_settings/dto/create-system-setting.dto';
import { SystemSettingsService } from '../system_settings/system_settings_service';
import { LanScanDto } from './dto/lan-scan.dto';
import { Device, DeviceDocument } from './schemas/device_schema';

export interface LanScanSummaryResponse {
  lan_subnet: string;
  scanned_ips: number;
  skipped_blacklisted: number;
  online_found: number;
  newly_added: number;
  matched_updated: number;
  offline_count: number;
}

@Injectable()
export class DevicesLanSyncService {
  constructor(
    private readonly adb_manager_service: AdbManagerService,
    private readonly blacklist_guard: AdbBlacklistGuard,
    private readonly system_settings_service: SystemSettingsService,
    @InjectModel(Device.name)
    private readonly device_model: Model<DeviceDocument>,
  ) {}

  /**
   * Scan LAN `:5555` and reconcile devices persistently by `serial` (fallback `mac_address`).
   * Bảo toàn tuyệt đối `slot_number`, `name`, `group_id`, `note` kể cả khi Router cấp lại IP DHCP.
   */
  async scan_and_reconcile(dto: LanScanDto): Promise<LanScanSummaryResponse> {
    const default_settings =
      await this.system_settings_service.get_default_settings();
    const lan_subnet = (dto.lan_subnet ?? default_settings.lan_subnet).trim();
    const adb_port = dto.adb_port ?? default_settings.adb_port;

    if (!parse_lan_subnet_range(lan_subnet)) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Dải IP LAN không hợp lệ (ví dụ chuẩn: 192.168.1.1-254)',
        details: [
          {
            field: 'lan_subnet',
            message: 'Định dạng A.B.C.start-end không hợp lệ',
          },
        ],
      });
    }

    const hw_report = await this.adb_manager_service.scan_lan_devices(
      lan_subnet,
      adb_port,
    );

    const existing_devices = await this.device_model
      .find()
      .select(
        '_id serial mac_address slot_number name ip_address group_id note connection_status status',
      )
      .lean();

    const by_serial = new Map(
      existing_devices.map((d) => [d.serial.toUpperCase(), d]),
    );
    const by_mac = new Map(
      existing_devices
        .filter((d) => Boolean(d.mac_address))
        .map((d) => [String(d.mac_address).toUpperCase(), d]),
    );

    const now = new Date();
    const seen_ids = new Set<string>();
    const bulk_ops: AnyBulkWriteOperation<Device>[] = [];
    let newly_added = 0;
    let matched_updated = 0;

    for (const hw of hw_report.devices) {
      if (this.blacklist_guard.is_device_blacklisted(hw)) {
        continue;
      }

      const matched =
        by_serial.get(hw.serial.toUpperCase()) ??
        (hw.mac_address ? by_mac.get(hw.mac_address.toUpperCase()) : undefined);

      if (matched) {
        matched_updated++;
        seen_ids.add(String(matched._id));
        const next_conn_status =
          matched.connection_status === 'busy' ? 'busy' : 'online';
        const next_mac = hw.mac_address ?? matched.mac_address;

        bulk_ops.push({
          updateOne: {
            filter: { _id: matched._id },
            update: {
              $set: {
                serial: hw.serial,
                mac_address: next_mac,
                ip_address: hw.ip_address,
                adb_port: hw.adb_port,
                model: hw.model,
                android_version: hw.android_version,
                sdk_int: hw.sdk_int,
                cpu_abi: hw.cpu_abi,
                is_rooted: hw.is_rooted,
                screen_width: hw.screen_width,
                screen_height: hw.screen_height,
                screen_density: hw.screen_density,
                battery_level: hw.battery_level,
                connection_status: next_conn_status,
                last_seen_at: now,
                unsign_search: generate_unsign_search([
                  hw.serial,
                  next_mac,
                  matched.slot_number,
                  matched.name,
                  hw.ip_address,
                  hw.model,
                  matched.note,
                ]),
              },
            },
          },
        });
      } else {
        newly_added++;
        const default_name = `${hw.model ?? 'Android'} (${hw.ip_address})`;
        bulk_ops.push({
          insertOne: {
            document: {
              serial: hw.serial,
              mac_address: hw.mac_address,
              slot_number: null,
              name: default_name,
              ip_address: hw.ip_address,
              adb_port: hw.adb_port,
              model: hw.model,
              android_version: hw.android_version,
              sdk_int: hw.sdk_int,
              cpu_abi: hw.cpu_abi,
              is_rooted: hw.is_rooted,
              screen_width: hw.screen_width,
              screen_height: hw.screen_height,
              screen_density: hw.screen_density,
              battery_level: hw.battery_level,
              group_id: null,
              connection_status: 'online',
              current_job_id: null,
              last_seen_at: now,
              note: null,
              unsign_search: generate_unsign_search([
                hw.serial,
                hw.mac_address,
                default_name,
                hw.ip_address,
                hw.model,
              ]),
              status: 1,
            },
          },
        });
      }
    }

    // Đánh dấu offline cho các máy trong DB không phản hồi ở lượt quét (bỏ qua máy busy & máy Blacklist)
    let offline_count = 0;
    for (const old_dev of existing_devices) {
      if (seen_ids.has(String(old_dev._id))) {
        continue;
      }
      if (this.blacklist_guard.is_device_blacklisted(old_dev)) {
        continue;
      }
      offline_count++;
      if (old_dev.connection_status === 'online') {
        bulk_ops.push({
          updateOne: {
            filter: { _id: old_dev._id, connection_status: 'online' },
            update: { $set: { connection_status: 'offline' } },
          },
        });
      }
    }

    if (bulk_ops.length > 0) {
      await this.device_model.bulkWrite(bulk_ops);
    }

    return {
      lan_subnet,
      scanned_ips: hw_report.scanned_ips,
      skipped_blacklisted: hw_report.skipped_blacklisted,
      online_found: hw_report.devices.length,
      newly_added,
      matched_updated,
      offline_count,
    };
  }
}
