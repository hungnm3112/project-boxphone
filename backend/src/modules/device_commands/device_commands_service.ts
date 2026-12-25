import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error_codes';
import { ControlInputPayload } from '../../types/streams_types';
import { AdbBlacklistGuard } from '../adb/adb_blacklist_guard';
import { AdbInputExecutor } from '../adb/adb_input_executor';
import { Device, DeviceDocument } from '../devices/schemas/device_schema';
import { sanitize_device_id_list } from '../streams/stream_frame_resizer';
import {
  assert_valid_ratio,
  build_batch_shell_command,
  build_per_device_control_cmd,
} from './coordinate_mapper';
import { ExecuteDeviceCommandDto } from './dto/execute-device-command.dto';

export interface DeviceCommandSummary {
  total: number;
  succeeded: number;
  failed: number;
}

interface ActiveTouchState {
  start_x_ratio: number;
  start_y_ratio: number;
  last_x_ratio: number;
  last_y_ratio: number;
  down_at: number;
}

interface ControlTargetDevice {
  _id: unknown;
  serial: string;
  mac_address: string | null;
  ip_address: string;
  adb_port: number;
  screen_width: number;
  screen_height: number;
  connection_status: string;
}

@Injectable()
export class DeviceCommandsService {
  private readonly touch_states = new Map<string, ActiveTouchState>();

  constructor(
    @InjectModel(Device.name)
    private readonly device_model: Model<DeviceDocument>,
    private readonly blacklist_guard: AdbBlacklistGuard,
    private readonly adb_input_executor: AdbInputExecutor,
  ) {}

  clear_client_touch_state(client_id: string): void {
    this.touch_states.delete(client_id);
  }

  /**
   * [API #25] POST /api/v1/device-commands (200 OK)
   */
  async execute_batch_command(
    dto: ExecuteDeviceCommandDto,
  ): Promise<DeviceCommandSummary> {
    const unique_ids = Array.from(new Set(dto.device_ids));
    const devices = await this.device_model
      .find({ _id: { $in: unique_ids }, status: 1 })
      .select(
        '_id serial mac_address ip_address adb_port screen_width screen_height connection_status',
      )
      .lean();

    if (devices.length === 0) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy thiết bị đang hoạt động khớp danh sách yêu cầu',
      });
    }

    const shell_cmd = build_batch_shell_command(dto);
    const allowed_online = devices.filter(
      (d) =>
        d.connection_status !== 'offline' &&
        !this.blacklist_guard.is_device_blacklisted(d),
    );

    if (allowed_online.length === 0) {
      throw new BadGatewayException({
        code: ERROR_CODES.DEVICE_ADB_UNREACHABLE,
        message:
          'Tất cả thiết bị đích đang mất kết nối (offline) hoặc đang được cách ly bảo vệ Livestream',
      });
    }

    const results = await Promise.all(
      allowed_online.map((dev) =>
        this.adb_input_executor.execute_device_shell_command(
          dev,
          shell_cmd,
          dto.command_type === 'paste_text' ? 4000 : 2500,
        ),
      ),
    );

    const succeeded = results.filter(Boolean).length;
    if (succeeded === 0) {
      throw new BadGatewayException({
        code: ERROR_CODES.DEVICE_ADB_UNREACHABLE,
        message: 'Không thể kết nối ADB tới bất kỳ thiết bị đích nào',
      });
    }

    return {
      total: devices.length,
      succeeded,
      failed: devices.length - succeeded,
    };
  }

  /**
   * WebSocket `control:input`: Quy đổi `(x_ratio, y_ratio)` theo độ phân giải riêng từng máy
   * (`1080x2220` vs `1080x2400`) và phát lệnh song song xuống Master + Slaves.
   */
  async dispatch_synchronized_input(
    client_id: string,
    payload: ControlInputPayload,
  ): Promise<DeviceCommandSummary> {
    const action = payload?.action_type;
    if (!action) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Thiếu trường action_type trong gói control:input',
      });
    }

    if (action === 'touch_down') {
      const xr = assert_valid_ratio(payload.x_ratio, 'x_ratio');
      const yr = assert_valid_ratio(payload.y_ratio, 'y_ratio');
      this.touch_states.set(client_id, {
        start_x_ratio: xr,
        start_y_ratio: yr,
        last_x_ratio: xr,
        last_y_ratio: yr,
        down_at: Date.now(),
      });
      return { total: 0, succeeded: 0, failed: 0 };
    }

    if (action === 'touch_move') {
      const existing = this.touch_states.get(client_id);
      if (existing) {
        existing.last_x_ratio = assert_valid_ratio(payload.x_ratio, 'x_ratio');
        existing.last_y_ratio = assert_valid_ratio(payload.y_ratio, 'y_ratio');
      }
      return { total: 0, succeeded: 0, failed: 0 };
    }

    const resolved =
      action === 'touch_up'
        ? this.resolve_touch_up_gesture(client_id, payload)
        : payload;

    const combined_ids = sanitize_device_id_list(
      [resolved.master_device_id, ...(resolved.slave_device_ids ?? [])],
      45,
    );
    if (combined_ids.length === 0) {
      return { total: 0, succeeded: 0, failed: 0 };
    }

    const devices = (await this.device_model
      .find({ _id: { $in: combined_ids }, status: 1 })
      .select(
        '_id serial mac_address ip_address adb_port screen_width screen_height connection_status',
      )
      .lean()) as ControlTargetDevice[];

    const active_targets = devices.filter(
      (d) =>
        d.connection_status !== 'offline' &&
        !this.blacklist_guard.is_device_blacklisted(d),
    );
    if (active_targets.length === 0) {
      return { total: devices.length, succeeded: 0, failed: devices.length };
    }

    const results = await Promise.all(
      active_targets.map((dev) => {
        const cmd = build_per_device_control_cmd(
          dev.screen_width,
          dev.screen_height,
          resolved,
        );
        return this.adb_input_executor.execute_device_shell_command(
          dev,
          cmd,
          3500,
        );
      }),
    );

    const succeeded = results.filter(Boolean).length;
    return {
      total: devices.length,
      succeeded,
      failed: devices.length - succeeded,
    };
  }

  private resolve_touch_up_gesture(
    client_id: string,
    payload: ControlInputPayload,
  ): ControlInputPayload {
    const end_x = assert_valid_ratio(payload.x_ratio, 'x_ratio');
    const end_y = assert_valid_ratio(payload.y_ratio, 'y_ratio');
    const tracked = this.touch_states.get(client_id);
    this.touch_states.delete(client_id);

    if (!tracked) {
      return { ...payload, action_type: 'tap', x_ratio: end_x, y_ratio: end_y };
    }

    const dist = Math.hypot(
      end_x - tracked.start_x_ratio,
      end_y - tracked.start_y_ratio,
    );
    const elapsed_ms = Math.max(50, Date.now() - tracked.down_at);

    if (dist < 0.015 && elapsed_ms < 320) {
      return { ...payload, action_type: 'tap', x_ratio: end_x, y_ratio: end_y };
    }

    return {
      ...payload,
      action_type: 'swipe',
      x_ratio: tracked.start_x_ratio,
      y_ratio: tracked.start_y_ratio,
      end_x_ratio: end_x,
      end_y_ratio: end_y,
      duration_ms: Math.min(1500, Math.max(120, elapsed_ms)),
    };
  }
}
