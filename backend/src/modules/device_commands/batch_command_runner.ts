import { BadGatewayException, NotFoundException } from '@nestjs/common';
import { Model } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error_codes';
import { RealtimeEventsBus } from '../../common/events/realtime_events_bus';
import { AdbBlacklistGuard } from '../adb/adb_blacklist_guard';
import { AdbInputExecutor } from '../adb/adb_input_executor';
import { DeviceDocument } from '../devices/schemas/device_schema';
import { build_batch_shell_command } from './coordinate_mapper';
import { ExecuteDeviceCommandDto } from './dto/execute-device-command.dto';

export async function run_batch_device_command(params: {
  dto: ExecuteDeviceCommandDto;
  device_model: Model<DeviceDocument>;
  blacklist_guard: AdbBlacklistGuard;
  adb_input_executor: AdbInputExecutor;
  realtime_events_bus?: RealtimeEventsBus;
}): Promise<{ total: number; succeeded: number; failed: number }> {
  const unique_ids = Array.from(new Set(params.dto.device_ids));
  const devices = await params.device_model
    .find({ _id: { $in: unique_ids }, status: 1 })
    .select('_id serial mac_address ip_address adb_port connection_status current_job_id')
    .lean();

  if (devices.length === 0) {
    throw new NotFoundException({
      code: ERROR_CODES.NOT_FOUND,
      message: 'Không tìm thấy thiết bị đang hoạt động khớp danh sách yêu cầu',
    });
  }

  const shell_cmd = build_batch_shell_command(params.dto);
  const allowed = devices.filter(
    (d) =>
      d.connection_status !== 'offline' &&
      !params.blacklist_guard.is_device_blacklisted(d),
  );
  if (allowed.length === 0) {
    throw new BadGatewayException({
      code: ERROR_CODES.DEVICE_ADB_UNREACHABLE,
      message:
        'Tất cả thiết bị đích đang mất kết nối (offline) hoặc đang cách ly Livestream',
    });
  }

  const timeout = params.dto.command_type === 'paste_text' ? 4000 : 3000;
  const succeeded_docs: typeof allowed = [];
  for (let i = 0; i < allowed.length; i += 8) {
    const batch = allowed.slice(i, i + 8);
    const res = await Promise.all(
      batch.map((d) =>
        params.adb_input_executor.execute_device_shell_command(d, shell_cmd, timeout),
      ),
    );
    batch.forEach((d, idx) => {
      if (res[idx]) succeeded_docs.push(d);
    });
  }

  if (succeeded_docs.length === 0) {
    throw new BadGatewayException({
      code: ERROR_CODES.DEVICE_ADB_UNREACHABLE,
      message: 'Không thể kết nối ADB tới bất kỳ thiết bị đích nào',
    });
  }

  if (params.dto.command_type === 'mock_battery_full') {
    await params.device_model.updateMany(
      { _id: { $in: succeeded_docs.map((d) => d._id) } },
      { $set: { battery_level: 100 } },
    );
    for (const d of succeeded_docs) {
      params.realtime_events_bus?.emit_device_status_changed({
        device_id: String(d._id),
        connection_status: d.connection_status as 'online' | 'offline' | 'busy',
        ip_address: d.ip_address,
        battery_level: 100,
        current_job_id: d.current_job_id ? String(d.current_job_id) : null,
      });
    }
  }

  return {
    total: devices.length,
    succeeded: succeeded_docs.length,
    failed: devices.length - succeeded_docs.length,
  };
}
