import { BadGatewayException, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Model } from 'mongoose';
import { AdbBlacklistGuard } from '../adb/adb_blacklist_guard';
import { AdbInputExecutor } from '../adb/adb_input_executor';
import {
  ANDROID_META_CTRL_ON,
  derive_device_scid_hex,
  encode_scrcpy_inject_text,
  encode_scrcpy_keycode_tap,
  encode_scrcpy_set_clipboard,
  encode_scrcpy_touch_event,
  h264_contains_idr_keyframe,
} from '../adb/scrcpy_control_encoder';
import { DeviceDocument } from '../devices/schemas/device_schema';
import {
  build_unicode_paste_shell_command,
  map_ratio_to_device_pixel,
} from './coordinate_mapper';
import { DeviceCommandsService } from './device_commands_service';

describe('DeviceCommandsModule & Synchronizer Engine (FDD-07 — Nhịp 4A)', () => {
  describe('map_ratio_to_device_pixel (SM-G950F 1080x2220 vs SM-N770F 1080x2400)', () => {
    it('maps normalized ratios accurately across heterogeneous screen resolutions', () => {
      // SM-G950F (1080x2220)
      expect(map_ratio_to_device_pixel(0.5, 0.5, 1080, 2220)).toEqual({
        x_px: 540,
        y_px: 1110,
      });
      expect(map_ratio_to_device_pixel(0.5, 0.72, 1080, 2220)).toEqual({
        x_px: 540,
        y_px: 1598,
      });

      // SM-N770F (1080x2400)
      expect(map_ratio_to_device_pixel(0.5, 0.5, 1080, 2400)).toEqual({
        x_px: 540,
        y_px: 1200,
      });
      expect(map_ratio_to_device_pixel(0.5, 0.72, 1080, 2400)).toEqual({
        x_px: 540,
        y_px: 1728,
      });

      // Biên [0.0, 0.0] và [1.0, 1.0] nằm gọn trong vùng cảm ứng hợp lệ
      expect(map_ratio_to_device_pixel(0, 0, 1080, 2400)).toEqual({
        x_px: 0,
        y_px: 0,
      });
      expect(map_ratio_to_device_pixel(1, 1, 1080, 2400)).toEqual({
        x_px: 1079,
        y_px: 2399,
      });
    });

    it('rejects coordinates outside [0.0, 1.0] or non-finite values', () => {
      expect(() => map_ratio_to_device_pixel(-0.01, 0.5, 1080, 2220)).toThrow(
        BadRequestException,
      );
      expect(() => map_ratio_to_device_pixel(0.5, 1.001, 1080, 2400)).toThrow(
        BadRequestException,
      );
      expect(() =>
        map_ratio_to_device_pixel(Number.NaN, 0.5, 1080, 2400),
      ).toThrow(BadRequestException);
    });
  });

  describe('build_unicode_paste_shell_command (Vietnamese Unicode safety)', () => {
    it('encodes Vietnamese diacritics losslessly as UTF-8 Base64 without shell injection', () => {
      const sample = "Xin chào BoxPhone Việt Nam $100 'VIP'";
      const cmd = build_unicode_paste_shell_command(sample);
      const expected_b64 = Buffer.from(sample, 'utf8').toString('base64');

      expect(cmd).toContain(`XW_INPUT_B64 --es msg '${expected_b64}'`);
      expect(cmd).not.toContain('$100');
      expect(Buffer.from(expected_b64, 'base64').toString('utf8')).toBe(sample);
    });
  });

  describe('scrcpy_control_encoder v2.7 (32B touch, Dual-SCID, Ctrl+A meta, clipboard & H.264 IDR)', () => {
    it('encodes binary touch, keycode, Dual-SCID, and clipboard packets matching scrcpy-server v2.7', () => {
      expect(derive_device_scid_hex('grid', '6760b200000000001234abcd')).toBe('1234abcd');
      expect(derive_device_scid_hex('master', '6760b200000000001234abcd')).toBe('2234abcd');

      const touch_down = encode_scrcpy_touch_event({
        action: 'down',
        x_ratio: 0.5,
        y_ratio: 0.5,
        video_width: 464,
        video_height: 960,
      });
      expect(touch_down.length).toBe(32);
      expect(touch_down.readUInt8(0)).toBe(2);
      expect(touch_down.readUInt8(1)).toBe(0);
      expect(touch_down.readBigInt64BE(2)).toBe(0n);
      expect(touch_down.readInt32BE(10)).toBe(232);
      expect(touch_down.readInt32BE(14)).toBe(480);
      expect(touch_down.readUInt16BE(22)).toBe(0xffff);
      expect(touch_down.readInt32BE(24)).toBe(0);
      expect(touch_down.readInt32BE(28)).toBe(0);

      const ctrl_a_pkt = encode_scrcpy_keycode_tap(29, ANDROID_META_CTRL_ON);
      expect(ctrl_a_pkt.length).toBe(28);
      expect(ctrl_a_pkt.readInt32BE(2)).toBe(29);
      expect(ctrl_a_pkt.readInt32BE(10)).toBe(ANDROID_META_CTRL_ON);
      expect(ctrl_a_pkt.readInt32BE(24)).toBe(ANDROID_META_CTRL_ON);

      const clip_pkt = encode_scrcpy_set_clipboard('Xin chào', 7n, true);
      expect(clip_pkt.readUInt8(0)).toBe(9);
      expect(clip_pkt.readBigUInt64BE(1)).toBe(7n);
      expect(clip_pkt.readUInt8(9)).toBe(1);

      const txt_pkt = encode_scrcpy_inject_text('https://youtube.com');
      expect(txt_pkt.readUInt8(0)).toBe(1);
      expect(txt_pkt.readUInt32BE(1)).toBe(19);

      const idr_nal = Buffer.from([0x00, 0x00, 0x00, 0x01, 0x65, 0x88, 0x84]);
      const p_nal = Buffer.from([0x00, 0x00, 0x00, 0x01, 0x41, 0x9a]);
      expect(h264_contains_idr_keyframe(idr_nal)).toBe(true);
      expect(h264_contains_idr_keyframe(p_nal)).toBe(false);
    });
  });

  describe('DeviceCommandsService (Master -> Slaves Synchronizer & API #25)', () => {
    let service: DeviceCommandsService;
    let exec_mock: jest.Mock<Promise<boolean>, [unknown, string, number?]>;
    let find_lean_mock: jest.Mock;

    const master_n770f_id = '6760b2000000000000000010';
    const slave_g950f_id = '6760b2000000000000000017';
    const fb_blacklisted_id = '6760b2000000000000000001';

    beforeEach(() => {
      exec_mock = jest.fn().mockResolvedValue(true);
      find_lean_mock = jest.fn();

      const fake_device_model = {
        find: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            lean: find_lean_mock,
          }),
        }),
      } as unknown as Model<DeviceDocument>;

      const guard = new AdbBlacklistGuard(
        new ConfigService({ ADB_BLACKLIST_DISABLED: 'false' }),
      );
      const fake_executor = {
        execute_device_shell_command: exec_mock,
      } as unknown as AdbInputExecutor;

      service = new DeviceCommandsService(
        fake_device_model,
        guard,
        fake_executor,
      );
    });

    it('scales tap & swipe coordinates per device resolution while skipping blacklisted FB phones', async () => {
      find_lean_mock.mockResolvedValue([
        {
          _id: master_n770f_id,
          serial: 'RF8N999999A',
          mac_address: '00:E0:9A:11:22:33',
          ip_address: '192.168.1.60',
          adb_port: 5555,
          screen_width: 1080,
          screen_height: 2400,
          connection_status: 'online',
        },
        {
          _id: slave_g950f_id,
          serial: 'ce091719b123456701',
          mac_address: '00:E0:9A:44:55:66',
          ip_address: '192.168.1.40',
          adb_port: 5555,
          screen_width: 1080,
          screen_height: 2220,
          connection_status: 'online',
        },
        {
          _id: fb_blacklisted_id,
          serial: 'RF8NA0XYGWV',
          mac_address: '00:E0:9A:1C:67:F8',
          ip_address: '192.168.1.42',
          adb_port: 5555,
          screen_width: 1080,
          screen_height: 2400,
          connection_status: 'online',
        },
      ]);

      const tap_res = await service.dispatch_synchronized_input('client-1', {
        master_device_id: master_n770f_id,
        slave_device_ids: [slave_g950f_id, fb_blacklisted_id],
        action_type: 'tap',
        x_ratio: 0.5,
        y_ratio: 0.5,
      });

      expect(tap_res).toEqual({ total: 3, succeeded: 2, failed: 1 });
      expect(exec_mock).toHaveBeenCalledTimes(2);
      const issued_cmds = exec_mock.mock.calls.map((c) => c[1]);
      expect(issued_cmds).toContain('input tap 540 1200'); // SM-N770F
      expect(issued_cmds).toContain('input tap 540 1110'); // SM-G950F

      // Kéo vuốt từ touch_down -> touch_up
      exec_mock.mockClear();
      await service.dispatch_synchronized_input('client-1', {
        master_device_id: master_n770f_id,
        action_type: 'touch_down',
        x_ratio: 0.5,
        y_ratio: 0.8,
      });
      await service.dispatch_synchronized_input('client-1', {
        master_device_id: master_n770f_id,
        slave_device_ids: [slave_g950f_id],
        action_type: 'touch_up',
        x_ratio: 0.5,
        y_ratio: 0.25,
      });

      const swipe_cmds = exec_mock.mock.calls.map((c) => c[1]);
      expect(
        swipe_cmds.some((cmd) => cmd.startsWith('input swipe 540 1920 540 600 ')),
      ).toBe(true);
      expect(
        swipe_cmds.some((cmd) => cmd.startsWith('input swipe 540 1776 540 555 ')),
      ).toBe(true);
    });

    it('throws 502 DEVICE_ADB_UNREACHABLE on POST /device-commands when all target phones are offline', async () => {
      find_lean_mock.mockResolvedValue([
        {
          _id: slave_g950f_id,
          serial: 'ce091719b123456701',
          mac_address: '00:E0:9A:44:55:66',
          ip_address: '192.168.1.40',
          adb_port: 5555,
          screen_width: 1080,
          screen_height: 2220,
          connection_status: 'offline',
        },
      ]);

      await expect(
        service.execute_batch_command({
          device_ids: [slave_g950f_id],
          command_type: 'wake',
        }),
      ).rejects.toThrow(BadGatewayException);
    });
  });
});
