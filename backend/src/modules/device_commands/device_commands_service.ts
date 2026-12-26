import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error_codes';
import { ControlInputPayload } from '../../types/streams_types';
import { AdbBlacklistGuard } from '../adb/adb_blacklist_guard';
import { AdbInputExecutor } from '../adb/adb_input_executor';
import { ScrcpyFocusSessionManager } from '../adb/scrcpy_focus_session_manager';
import { Device, DeviceDocument } from '../devices/schemas/device_schema';
import { warm_slave_sessions_bg } from '../streams/scrcpy_focus_orchestrator';
import { sanitize_device_id_list } from '../streams/stream_frame_resizer';
import {
  assert_valid_ratio,
  build_batch_shell_command,
  build_per_device_control_cmd,
  try_inject_fast_scrcpy_discrete,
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
  fast_scrcpy_ids: Set<string>;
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
    @Optional()
    private readonly focus_session_manager?: ScrcpyFocusSessionManager,
  ) {}

  clear_client_touch_state(client_id: string): void {
    this.touch_states.delete(client_id);
  }

  async execute_batch_command(
    dto: ExecuteDeviceCommandDto,
  ): Promise<DeviceCommandSummary> {
    const unique_ids = Array.from(new Set(dto.device_ids));
    const devices = await this.device_model
      .find({ _id: { $in: unique_ids }, status: 1 })
      .select('_id serial mac_address ip_address adb_port connection_status')
      .lean();
    if (devices.length === 0) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy thiết bị đang hoạt động khớp danh sách yêu cầu',
      });
    }
    const shell_cmd = build_batch_shell_command(dto);
    const allowed = devices.filter(
      (d) => d.connection_status !== 'offline' && !this.blacklist_guard.is_device_blacklisted(d),
    );
    if (allowed.length === 0) {
      throw new BadGatewayException({
        code: ERROR_CODES.DEVICE_ADB_UNREACHABLE,
        message: 'Tất cả thiết bị đích đang mất kết nối (offline) hoặc đang cách ly Livestream',
      });
    }
    const timeout = dto.command_type === 'paste_text' ? 4000 : 2500;
    const res = await Promise.all(
      allowed.map((d) => this.adb_input_executor.execute_device_shell_command(d, shell_cmd, timeout)),
    );
    const succeeded = res.filter(Boolean).length;
    if (succeeded === 0) {
      throw new BadGatewayException({
        code: ERROR_CODES.DEVICE_ADB_UNREACHABLE,
        message: 'Không thể kết nối ADB tới bất kỳ thiết bị đích nào',
      });
    }
    return { total: devices.length, succeeded, failed: devices.length - succeeded };
  }

  /**
   * Real-time (~2ms) `scrcpy` Control Socket injection for Master & warmed Slaves,
   * with automatic ADB shell fallback for cold Slaves.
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

    const combined_ids = sanitize_device_id_list(
      [payload.master_device_id, ...(payload.slave_device_ids ?? [])],
      45,
    );

    // Đường siêu tốc ~2ms cho touch_move trên các máy đã giữ kênh scrcpy (0 truy vấn DB!)
    if (action === 'touch_move') {
      const xr = assert_valid_ratio(payload.x_ratio, 'x_ratio');
      const yr = assert_valid_ratio(payload.y_ratio, 'y_ratio');
      const state = this.touch_states.get(client_id);
      if (state) {
        state.last_x_ratio = xr;
        state.last_y_ratio = yr;
        for (const fast_id of state.fast_scrcpy_ids) {
          this.focus_session_manager?.inject_touch(fast_id, 'move', xr, yr);
        }
      }
      return {
        total: combined_ids.length,
        succeeded: state ? state.fast_scrcpy_ids.size : 0,
        failed: 0,
      };
    }

    if (action === 'touch_down') {
      const xr = assert_valid_ratio(payload.x_ratio, 'x_ratio');
      const yr = assert_valid_ratio(payload.y_ratio, 'y_ratio');
      const fast_ids = new Set<string>();
      for (const id of combined_ids) {
        if (this.focus_session_manager?.inject_touch(id, 'down', xr, yr)) {
          fast_ids.add(id);
        }
      }
      this.touch_states.set(client_id, {
        start_x_ratio: xr,
        start_y_ratio: yr,
        last_x_ratio: xr,
        last_y_ratio: yr,
        down_at: Date.now(),
        fast_scrcpy_ids: fast_ids,
      });
      if (fast_ids.size < combined_ids.length && this.focus_session_manager) {
        const missing = combined_ids.filter((id) => !fast_ids.has(id)).slice(0, 45);
        if (missing.length > 0) {
          void warm_slave_sessions_bg(
            client_id,
            missing,
            this.device_model,
            this.focus_session_manager,
          );
        }
      }
      return {
        total: combined_ids.length,
        succeeded: fast_ids.size,
        failed: 0,
      };
    }

    if (combined_ids.length === 0) {
      return { total: 0, succeeded: 0, failed: 0 };
    }

    if (action === 'touch_up') {
      return this.handle_touch_up_dispatch(client_id, combined_ids, payload);
    }

    return this.dispatch_discrete_action(combined_ids, payload);
  }

  private async handle_touch_up_dispatch(
    client_id: string,
    combined_ids: string[],
    payload: ControlInputPayload,
  ): Promise<DeviceCommandSummary> {
    const end_x = assert_valid_ratio(payload.x_ratio, 'x_ratio');
    const end_y = assert_valid_ratio(payload.y_ratio, 'y_ratio');
    const tracked = this.touch_states.get(client_id);
    this.touch_states.delete(client_id);

    let fast_ok = 0;
    const fallback_ids: string[] = [];
    for (const id of combined_ids) {
      if (
        tracked?.fast_scrcpy_ids.has(id) &&
        this.focus_session_manager?.inject_touch(id, 'up', end_x, end_y)
      ) {
        fast_ok++;
      } else {
        fallback_ids.push(id);
      }
    }

    if (fallback_ids.length === 0) {
      return { total: combined_ids.length, succeeded: fast_ok, failed: 0 };
    }

    const dist = tracked
      ? Math.hypot(end_x - tracked.start_x_ratio, end_y - tracked.start_y_ratio)
      : 0;
    const elapsed_ms = tracked ? Math.max(50, Date.now() - tracked.down_at) : 80;
    const fallback_payload: ControlInputPayload =
      !tracked || (dist < 0.04 && elapsed_ms < 750)
        ? { ...payload, action_type: 'tap', x_ratio: end_x, y_ratio: end_y }
        : {
            ...payload,
            action_type: 'swipe',
            x_ratio: tracked.start_x_ratio,
            y_ratio: tracked.start_y_ratio,
            end_x_ratio: end_x,
            end_y_ratio: end_y,
            duration_ms: Math.min(1500, Math.max(120, elapsed_ms)),
          };

    const fb_res = await this.dispatch_discrete_action(
      fallback_ids,
      fallback_payload,
    );
    return {
      total: combined_ids.length,
      succeeded: fast_ok + fb_res.succeeded,
      failed: combined_ids.length - (fast_ok + fb_res.succeeded),
    };
  }

  private async dispatch_discrete_action(
    target_ids: string[],
    payload: ControlInputPayload,
  ): Promise<DeviceCommandSummary> {
    const devices = (await this.device_model
      .find({ _id: { $in: target_ids }, status: 1 })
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
      active_targets.map(async (dev) => {
        const dev_id = String(dev._id);
        if (
          try_inject_fast_scrcpy_discrete(
            this.focus_session_manager,
            dev_id,
            payload,
          )
        ) {
          return true;
        }
        const cmd = build_per_device_control_cmd(
          dev.screen_width,
          dev.screen_height,
          payload,
        );
        return this.adb_input_executor.execute_device_shell_command(dev, cmd, 3500);
      }),
    );

    const succeeded = results.filter(Boolean).length;
    return {
      total: devices.length,
      succeeded,
      failed: devices.length - succeeded,
    };
  }
}
