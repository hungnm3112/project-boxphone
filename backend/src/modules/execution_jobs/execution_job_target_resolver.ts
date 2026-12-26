import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error_codes';
import { ensure_valid_object_id } from '../../common/dto/pagination_query.dto';
import { AdbBlacklistGuard } from '../adb/adb_blacklist_guard';
import { ApkPackageDocument } from '../apk_packages/schemas/apk_package_schema';
import { DeviceGroupDocument } from '../device_groups/schemas/device_group_schema';
import { DeviceDocument } from '../devices/schemas/device_schema';
import { ScriptDocument } from '../scripts/schemas/script_schema';
import { CreateExecutionJobDto } from './dto/create-execution-job.dto';
import { ExecutionJobDocument } from './schemas/execution_job_schema';

export interface ResolvedJobTargets {
  target_title: string;
  script_obj_id: Types.ObjectId | null;
  apk_obj_id: Types.ObjectId | null;
  group_obj_id: Types.ObjectId | null;
  allowed_devices: Array<{
    _id: Types.ObjectId;
    name: string;
    ip_address: string;
    battery_level: number;
  }>;
}

export async function resolve_validated_job_targets(params: {
  dto: CreateExecutionJobDto;
  script_model: Model<ScriptDocument>;
  apk_model: Model<ApkPackageDocument>;
  group_model: Model<DeviceGroupDocument>;
  device_model: Model<DeviceDocument>;
  blacklist_guard: AdbBlacklistGuard;
}): Promise<ResolvedJobTargets> {
  const { dto } = params;
  let target_title = '';
  let script_obj_id: Types.ObjectId | null = null;
  let apk_obj_id: Types.ObjectId | null = null;

  if (dto.job_type === 'run_script') {
    script_obj_id = ensure_valid_object_id(dto.script_id ?? '', 'script_id');
    const script = await params.script_model
      .findOne({ _id: script_obj_id, status: 1 })
      .select('_id name')
      .lean();
    if (!script) {
      throw new NotFoundException({
        code: ERROR_CODES.FOREIGN_KEY_NOT_FOUND,
        message: 'Kịch bản tự động không tồn tại hoặc đang bị khóa mềm',
      });
    }
    target_title = script.name;
  } else {
    apk_obj_id = ensure_valid_object_id(dto.apk_id ?? '', 'apk_id');
    const apk = await params.apk_model
      .findOne({ _id: apk_obj_id, status: 1 })
      .select('_id name version_name')
      .lean();
    if (!apk) {
      throw new NotFoundException({
        code: ERROR_CODES.FOREIGN_KEY_NOT_FOUND,
        message: 'Gói ứng dụng APK không tồn tại hoặc đang bị khóa mềm',
      });
    }
    target_title = `${apk.name} ${apk.version_name}`;
  }

  let group_obj_id: Types.ObjectId | null = null;
  let device_filter: Record<string, unknown>;

  if (dto.group_id) {
    group_obj_id = ensure_valid_object_id(dto.group_id, 'group_id');
    const grp = await params.group_model
      .findOne({ _id: group_obj_id, status: 1 })
      .select('_id')
      .lean();
    if (!grp) {
      throw new NotFoundException({
        code: ERROR_CODES.FOREIGN_KEY_NOT_FOUND,
        message: 'Nhóm thiết bị đích không tồn tại hoặc đang bị khóa',
      });
    }
    device_filter = { group_id: group_obj_id, status: 1 };
  } else if (dto.target_device_ids && dto.target_device_ids.length > 0) {
    const unique_ids = Array.from(new Set(dto.target_device_ids)).map(
      (id) => new Types.ObjectId(id),
    );
    device_filter = { _id: { $in: unique_ids }, status: 1 };
  } else {
    throw new BadRequestException({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Phải chọn ít nhất 1 thiết bị đích hoặc chọn cả nhóm thiết bị',
    });
  }

  const raw_devices = await params.device_model
    .find(device_filter)
    .select('_id serial mac_address ip_address adb_port name connection_status battery_level')
    .lean();

  const allowed_devices = raw_devices.filter(
    (d) =>
      d.connection_status !== 'offline' &&
      !params.blacklist_guard.is_device_blacklisted(d),
  );
  if (allowed_devices.length === 0) {
    throw new BadRequestException({
      code: ERROR_CODES.VALIDATION_ERROR,
      message:
        'Không có thiết bị Online hợp lệ nào để chạy (các máy đang Offline hoặc đang cách ly Livestream FB)',
    });
  }

  const busy_devices = allowed_devices.filter(
    (d) => d.connection_status === 'busy',
  );
  if (busy_devices.length > 0) {
    throw new ConflictException({
      code: ERROR_CODES.DEVICE_ALREADY_BUSY,
      message: `${busy_devices.length} thiết bị đích đang bận thực thi phiên khác, vui lòng chờ hoặc dừng phiên cũ`,
      details: busy_devices.map((b) => ({
        field: 'target_device_ids',
        message: `Máy '${b.name}' (${b.ip_address}) đang bận`,
      })),
    });
  }

  return {
    target_title,
    script_obj_id,
    apk_obj_id,
    group_obj_id,
    allowed_devices,
  };
}

export async function generate_next_job_code(
  job_model: Model<ExecutionJobDocument>,
): Promise<string> {
  const latest = await job_model
    .findOne()
    .select('ID')
    .sort({ createdAt: -1 })
    .lean();
  const match = latest?.ID ? /^JOB(\d+)$/.exec(latest.ID) : null;
  const next_num = match ? Number(match[1]) + 1 : 1;
  return `JOB${String(next_num).padStart(4, '0')}`;
}
