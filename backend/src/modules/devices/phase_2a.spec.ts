import { ConflictException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Types } from 'mongoose';
import {
  AdbBlacklistGuard,
  DEFAULT_FB_LIVESTREAM_IPS,
  DEFAULT_FB_LIVESTREAM_MACS,
  DEFAULT_FB_LIVESTREAM_SERIALS,
} from '../adb/adb_blacklist_guard';
import { AdbManagerService } from '../adb/adb_manager_service';
import { DeviceGroupsService } from '../device_groups/device_groups_service';
import { SystemSettingsService } from '../system_settings/system_settings_service';
import { DevicesLanSyncService } from './devices_lan_sync_service';
import { DevicesService } from './devices_service';

describe('Phase 2A Unit Tests — 3-Layer FB Blacklist, Serial+MAC Sync & 409 Integrity', () => {
  let blacklist_guard: AdbBlacklistGuard;

  beforeEach(() => {
    const config_service = {
      get: jest.fn(() => undefined),
    } as unknown as ConfigService;
    blacklist_guard = new AdbBlacklistGuard(config_service);
  });

  describe('AdbBlacklistGuard (Protecting 8 FB Livestream Devices)', () => {
    it('should block all 8 FB Livestream devices by IP, MAC (even on DHCP IP change), and Serial', () => {
      for (const ip of DEFAULT_FB_LIVESTREAM_IPS) {
        expect(blacklist_guard.is_ip_or_mac_blacklisted(ip, null)).toBe(true);
      }

      // Kể cả khi Router cấp IP mới (.199), địa chỉ MAC OTG trong bảng ARP vẫn chặn đứng từ vòng 1
      for (const mac of DEFAULT_FB_LIVESTREAM_MACS) {
        expect(
          blacklist_guard.is_ip_or_mac_blacklisted(
            '192.168.1.199',
            mac.toLowerCase().replace(/:/g, '-'),
          ),
        ).toBe(true);
      }

      for (const serial of DEFAULT_FB_LIVESTREAM_SERIALS) {
        expect(blacklist_guard.is_device_blacklisted({ serial })).toBe(true);
        expect(() =>
          blacklist_guard.assert_device_allowed({ serial }),
        ).toThrow(ForbiddenException);
      }
    });

    it('should allow non-blacklisted BoxPhone devices (e.g. Slot 03 RF8N70VY9CH / 192.168.1.81)', () => {
      expect(
        blacklist_guard.is_ip_or_mac_blacklisted(
          '192.168.1.81',
          '00:E0:9A:1B:E0:08',
        ),
      ).toBe(false);
      expect(
        blacklist_guard.is_device_blacklisted({
          serial: 'RF8N70VY9CH',
          mac_address: '00:E0:9A:1B:E0:08',
          ip_address: '192.168.1.81',
        }),
      ).toBe(false);
    });
  });

  describe('DevicesLanSyncService (Persistent Serial + MAC Reconciliation across DHCP IP changes)', () => {
    it('should update changed DHCP IP while preserving slot_number, name, and group_id', async () => {
      const existing_id = new Types.ObjectId();
      const group_id = new Types.ObjectId();

      const mock_adb_manager = {
        scan_lan_devices: jest.fn().mockResolvedValue({
          scanned_ips: 254,
          skipped_blacklisted: 8,
          devices: [
            {
              serial: 'RF8N70VY9CH',
              mac_address: '00:E0:9A:1B:E0:08',
              ip_address: '192.168.1.145', // IP mới sau khi đổi DHCP (cũ là .81)
              adb_port: 5555,
              model: 'SM-N770F',
              android_version: '11',
              sdk_int: 30,
              cpu_abi: 'arm64-v8a',
              is_rooted: true,
              screen_width: 1080,
              screen_height: 2400,
              screen_density: 420,
              battery_level: 98,
            },
          ],
        }),
      } as unknown as AdbManagerService;

      const mock_settings_service = {
        get_default_settings: jest.fn().mockResolvedValue({
          lan_subnet: '192.168.1.1-254',
          adb_port: 5555,
        }),
      } as unknown as SystemSettingsService;

      const bulk_write_mock = jest.fn().mockResolvedValue({});
      const mock_device_model = {
        find: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue([
              {
                _id: existing_id,
                serial: 'RF8N70VY9CH',
                mac_address: '00:E0:9A:1B:E0:08',
                slot_number: 3,
                name: 'Máy 03 - Note10L',
                ip_address: '192.168.1.81',
                group_id,
                note: 'Máy cày chính',
                connection_status: 'offline',
                status: 1,
              },
            ]),
          }),
        }),
        bulkWrite: bulk_write_mock,
      };

      const sync_service = new DevicesLanSyncService(
        mock_adb_manager,
        blacklist_guard,
        mock_settings_service,
        mock_device_model as never,
      );

      const summary = await sync_service.scan_and_reconcile({});
      expect(summary.skipped_blacklisted).toBe(8);
      expect(summary.matched_updated).toBe(1);
      expect(summary.newly_added).toBe(0);

      const ops = bulk_write_mock.mock.calls[0][0] as Array<{
        updateOne: { update: { $set: Record<string, unknown> } };
      }>;
      const updated_set = ops[0].updateOne.update.$set;
      expect(updated_set.ip_address).toBe('192.168.1.145');
      // Không ghi đè slot_number, name hay group_id đã cấu hình
      expect(updated_set.slot_number).toBeUndefined();
      expect(updated_set.name).toBeUndefined();
      expect(updated_set.group_id).toBeUndefined();
    });
  });

  describe('Referential Integrity 409 CONFLICT Checks', () => {
    it('should block deleting DeviceGroup when devices are still assigned (409 DEVICE_GROUP_IN_USE)', async () => {
      const group_id = new Types.ObjectId();
      const mock_conn = {
        collection: jest.fn().mockReturnValue({
          countDocuments: jest.fn().mockResolvedValue(0),
        }),
      };
      const mock_group_model = {
        findById: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue({ _id: group_id }),
          }),
        }),
        deleteOne: jest.fn(),
      };
      const mock_device_model = {
        countDocuments: jest.fn().mockResolvedValue(4),
      };

      const group_service = new DeviceGroupsService(
        mock_conn as never,
        mock_group_model as never,
        mock_device_model as never,
      );

      await expect(group_service.remove(String(group_id))).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(mock_group_model.deleteOne).not.toHaveBeenCalled();
    });

    it('should block deleting Device when busy or referenced in ExecutionLog (409 DEVICE_IN_USE)', async () => {
      const dev_id = new Types.ObjectId();
      const mock_conn = {
        collection: jest.fn((col_name: string) => ({
          countDocuments: jest
            .fn()
            .mockResolvedValue(col_name === 'ExecutionLog' ? 12 : 0),
        })),
      };
      const mock_device_model = {
        findById: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue({
              _id: dev_id,
              connection_status: 'online',
            }),
          }),
        }),
        deleteOne: jest.fn(),
      };

      const devices_service = new DevicesService(
        mock_conn as never,
        blacklist_guard,
        mock_device_model as never,
        {} as never,
      );

      await expect(devices_service.remove(String(dev_id))).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(mock_device_model.deleteOne).not.toHaveBeenCalled();
    });
  });
});
