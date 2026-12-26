import { ConfigService } from '@nestjs/config';
import { Model } from 'mongoose';
import sharp from 'sharp';
import { STREAM_CODEC_FLAGS, STREAM_WS_PATH } from '../../types/streams_types';
import { AdbBlacklistGuard } from '../adb/adb_blacklist_guard';
import { AdbManagerService } from '../adb/adb_manager_service';
import { DeviceDocument } from '../devices/schemas/device_schema';
import { SystemSettingsService } from '../system_settings/system_settings_service';
import { ScrcpyStreamService } from './scrcpy_stream_service';
import {
  pack_binary_stream_frame,
  STREAM_FRAME_HEADER_BYTES,
  unpack_binary_stream_frame,
} from './stream_frame_protocol';
import { StreamTicketService } from './stream_ticket_service';

describe('StreamsModule (FDD-06 — Nhịp 3A)', () => {
  describe('stream_frame_protocol (29-byte binary header)', () => {
    it('packs and unpacks 24-byte device_id, codec_flag, width/height, and binary payload accurately', () => {
      const device_id = '6760b2000000000000000017';
      const payload = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x11, 0x22]);

      const packet = pack_binary_stream_frame({
        device_id,
        codec_flag: STREAM_CODEC_FLAGS.JPEG,
        width: 156,
        height: 320,
        frame_bytes: payload,
      });

      expect(packet.length).toBe(STREAM_FRAME_HEADER_BYTES + payload.length);
      const parsed = unpack_binary_stream_frame(packet);
      expect(parsed).not.toBeNull();
      expect(parsed?.device_id).toBe(device_id);
      expect(parsed?.codec_flag).toBe(STREAM_CODEC_FLAGS.JPEG);
      expect(parsed?.width).toBe(156);
      expect(parsed?.height).toBe(320);
      expect(parsed?.frame_bytes.equals(payload)).toBe(true);
    });

    it('rejects invalid device_id length', () => {
      expect(() =>
        pack_binary_stream_frame({
          device_id: 'short_id',
          codec_flag: STREAM_CODEC_FLAGS.JPEG,
          width: 100,
          height: 200,
          frame_bytes: Buffer.from([1, 2, 3]),
        }),
      ).toThrow();
    });
  });

  describe('StreamTicketService (one-time 60s RAM ticket)', () => {
    let ticket_service: StreamTicketService;

    beforeEach(() => {
      ticket_service = new StreamTicketService();
    });

    afterEach(() => {
      ticket_service.onModuleDestroy();
    });

    it('issues a valid ticket and strictly enforces one-time consumption', () => {
      const res = ticket_service.issue_ticket({
        user_id: '6760a1000000000000000001',
        username: 'admin',
        permissions: ['streams.read'],
      });

      expect(res.stream_ticket.startsWith('st_')).toBe(true);
      expect(res.ws_path).toBe(STREAM_WS_PATH);
      expect(res.expires_in_sec).toBe(60);

      const first = ticket_service.consume_ticket(res.stream_ticket);
      expect(first).not.toBeNull();
      expect(first?.username).toBe('admin');

      // Dùng lại lần 2 phải bị từ chối tuyệt đối
      const second_replay = ticket_service.consume_ticket(res.stream_ticket);
      expect(second_replay).toBeNull();
    });
  });

  describe('ScrcpyStreamService (Multiplexing + Aspect Ratio + 8 FB Blacklist Guard)', () => {
    let stream_service: ScrcpyStreamService;
    let capture_mock: jest.Mock<Promise<Buffer | null>, [unknown]>;
    let find_lean_mock: jest.Mock;

    beforeEach(async () => {
      const synthetic_png = await sharp({
        create: {
          width: 1080,
          height: 2400,
          channels: 3,
          background: { r: 24, g: 90, b: 210 },
        },
      })
        .png()
        .toBuffer();

      capture_mock = jest.fn().mockResolvedValue(synthetic_png);
      find_lean_mock = jest.fn();

      const fake_device_model = {
        find: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            lean: find_lean_mock,
          }),
        }),
      } as unknown as Model<DeviceDocument>;

      const config_service = new ConfigService({
        ADB_BLACKLIST_DISABLED: 'false',
      });
      const blacklist_guard = new AdbBlacklistGuard(config_service);

      const fake_adb_manager = {
        capture_device_png_frame: capture_mock,
      } as unknown as AdbManagerService;

      const fake_settings_service = {
        get_default_settings: jest.fn().mockResolvedValue({
          grid_fps: 3,
          grid_max_size: 320,
        }),
      } as unknown as SystemSettingsService;

      stream_service = new ScrcpyStreamService(
        fake_device_model,
        blacklist_guard,
        fake_adb_manager,
        fake_settings_service,
      );
    });

    afterEach(() => {
      stream_service.onModuleDestroy();
    });

    it('blocks blacklisted FB Livestream devices (Zero-Touch) and never invokes ADB capture', async () => {
      const fb_slot_01_id = '6760b2000000000000000001';
      find_lean_mock.mockResolvedValue([
        {
          _id: fb_slot_01_id,
          serial: 'RF8NA0XYGWV',
          mac_address: '00:E0:9A:1C:67:F8',
          ip_address: '192.168.1.42',
          adb_port: 5555,
        },
      ]);

      const frames: Buffer[] = [];
      const res = await stream_service.subscribe_grid(
        'client-fb-check',
        { device_ids: [fb_slot_01_id], fps: 3, max_size: 320 },
        (pkt) => frames.push(pkt),
      );

      expect(res.skipped_blacklisted).toBe(1);
      expect(res.subscribed_ids).toEqual([]);
      expect(stream_service.get_active_producer_count()).toBe(0);
      expect(capture_mock).not.toHaveBeenCalled();
    });

    it('multiplexes 2 viewers onto 1 shared producer, preserves 1080x2400 -> 144x320 aspect ratio, and stops at 0 viewers', async () => {
      const allowed_id = '6760b2000000000000000017';
      find_lean_mock.mockResolvedValue([
        {
          _id: allowed_id,
          serial: 'ce091719b123456701',
          mac_address: '00:E0:9A:AA:BB:CC',
          ip_address: '192.168.1.40',
          adb_port: 5555,
        },
      ]);

      const client_a_frames: Buffer[] = [];
      const client_b_frames: Buffer[] = [];

      await stream_service.subscribe_grid(
        'client-a',
        { device_ids: [allowed_id], fps: 2, max_size: 320 },
        (pkt) => client_a_frames.push(pkt),
      );
      await stream_service.subscribe_grid(
        'client-b',
        { device_ids: [allowed_id], fps: 3, max_size: 320 },
        (pkt) => client_b_frames.push(pkt),
      );

      expect(stream_service.get_active_producer_count()).toBe(1);

      // Chờ khung hình đầu tiên hoàn tất nén sharp JPEG (chịu tải khi 8 Jest worker chạy song song)
      for (
        let tries = 0;
        tries < 40 &&
        (client_a_frames.length === 0 || client_b_frames.length === 0);
        tries++
      ) {
        await new Promise((r) => setTimeout(r, 50));
      }

      expect(client_a_frames.length).toBeGreaterThanOrEqual(1);
      expect(client_b_frames.length).toBeGreaterThanOrEqual(1);

      const unpacked = unpack_binary_stream_frame(client_a_frames[0]);
      expect(unpacked?.device_id).toBe(allowed_id);
      expect(unpacked?.codec_flag).toBe(STREAM_CODEC_FLAGS.JPEG);
      expect(unpacked?.width).toBe(144);
      expect(unpacked?.height).toBe(320);

      // Hủy client-a vẫn còn client-b -> producer giữ nguyên 1
      stream_service.unsubscribe_grid('client-a', [allowed_id]);
      expect(stream_service.get_active_producer_count()).toBe(1);

      // Đóng client-b -> số người xem về 0 -> producer tự động thu hồi sạch sẽ
      stream_service.remove_client('client-b');
      expect(stream_service.get_active_producer_count()).toBe(0);
    });
  });
});
