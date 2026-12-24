import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { AnyBulkWriteOperation, Model } from 'mongoose';
import { AdbBlacklistGuard } from '../adb/adb_blacklist_guard';
import { AdbManagerService } from '../adb/adb_manager_service';
import { RealtimeEventsBus } from '../../common/events/realtime_events_bus';
import { SystemSettingsService } from '../system_settings/system_settings_service';
import { Device, DeviceDocument } from './schemas/device_schema';

/**
 * JOB-01 (FDD-04): Periodic background watchdog verifying `:5555` device health.
 * Có thể tắt hoàn toàn qua `ADB_WATCHDOG_ENABLED=false` (mặc định tắt trong khi song hành Xiaowei)
 * và luôn tôn trọng tuyệt đối AdbBlacklistGuard 3 tầng.
 */
@Injectable()
export class DeviceWatchdogService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DeviceWatchdogService.name);
  private timer_handle: ReturnType<typeof setTimeout> | null = null;
  private is_running_tick = false;
  private is_stopped = false;

  constructor(
    private readonly config_service: ConfigService,
    private readonly blacklist_guard: AdbBlacklistGuard,
    private readonly adb_manager_service: AdbManagerService,
    private readonly system_settings_service: SystemSettingsService,
    private readonly realtime_events_bus: RealtimeEventsBus,
    @InjectModel(Device.name)
    private readonly device_model: Model<DeviceDocument>,
  ) {}

  onModuleInit(): void {
    const watchdog_enabled =
      this.config_service.get<string>('ADB_WATCHDOG_ENABLED') === 'true';
    const is_test_env = this.config_service.get<string>('NODE_ENV') === 'test';

    if (!watchdog_enabled || is_test_env) {
      this.logger.log(
        'DeviceWatchdogService (JOB-01) is disabled via ADB_WATCHDOG_ENABLED (Safe Coexistence Mode)',
      );
      return;
    }

    this.schedule_next_tick(15000);
  }

  onModuleDestroy(): void {
    this.is_stopped = true;
    if (this.timer_handle) {
      clearTimeout(this.timer_handle);
      this.timer_handle = null;
    }
  }

  private schedule_next_tick(delay_ms: number): void {
    if (this.is_stopped) {
      return;
    }
    this.timer_handle = setTimeout(() => {
      void this.run_heartbeat_cycle();
    }, delay_ms);
  }

  async run_heartbeat_cycle(): Promise<void> {
    if (this.is_running_tick || this.is_stopped) {
      return;
    }

    this.is_running_tick = true;
    let next_interval_sec = 20;

    try {
      const settings =
        await this.system_settings_service.get_default_settings();
      next_interval_sec = settings.heartbeat_interval_sec || 20;

      const active_devices = await this.device_model
        .find({ status: 1 })
        .select(
          '_id serial mac_address ip_address adb_port battery_level current_job_id connection_status',
        )
        .lean();

      const now = new Date();
      const bulk_ops: AnyBulkWriteOperation<Device>[] = [];

      for (const dev of active_devices) {
        if (dev.connection_status === 'busy') {
          continue;
        }
        if (this.blacklist_guard.is_device_blacklisted(dev)) {
          continue;
        }

        const probe = await this.adb_manager_service.check_device_online({
          serial: dev.serial,
          mac_address: dev.mac_address,
          ip_address: dev.ip_address,
          adb_port: dev.adb_port,
        });

        const next_status = probe.is_online ? 'online' : 'offline';
        const set_fields: Record<string, unknown> = {
          connection_status: next_status,
        };
        if (probe.is_online) {
          set_fields.last_seen_at = now;
          if (probe.battery_level !== undefined) {
            set_fields.battery_level = probe.battery_level;
          }
        }

        bulk_ops.push({
          updateOne: {
            filter: { _id: dev._id, connection_status: { $ne: 'busy' } },
            update: { $set: set_fields },
          },
        });

        const next_battery = probe.battery_level ?? dev.battery_level ?? 0;
        if (
          next_status !== dev.connection_status ||
          next_battery !== dev.battery_level
        ) {
          this.realtime_events_bus.emit_device_status_changed({
            device_id: String(dev._id),
            connection_status: next_status,
            ip_address: dev.ip_address,
            battery_level: next_battery,
            current_job_id: dev.current_job_id
              ? String(dev.current_job_id)
              : null,
          });
        }
      }

      if (bulk_ops.length > 0) {
        await this.device_model.bulkWrite(bulk_ops);
      }
    } catch (err: unknown) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : 'Watchdog error' },
        'DeviceWatchdogService heartbeat cycle warning',
      );
    } finally {
      this.is_running_tick = false;
      this.schedule_next_tick(next_interval_sec * 1000);
    }
  }
}
