import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error_codes';
import {
  build_date_range_filter,
  ensure_valid_object_id,
} from '../../common/dto/pagination_query.dto';
import { RealtimeEventsBus } from '../../common/events/realtime_events_bus';
import { generate_unsign_search } from '../../common/helpers/unsign_search_helper';
import { PaginatedList } from '../../types/devices_types';
import { AdbBlacklistGuard } from '../adb/adb_blacklist_guard';
import {
  ApkPackage,
  ApkPackageDocument,
} from '../apk_packages/schemas/apk_package_schema';
import {
  DeviceGroup,
  DeviceGroupDocument,
} from '../device_groups/schemas/device_group_schema';
import { Device, DeviceDocument } from '../devices/schemas/device_schema';
import { Script, ScriptDocument } from '../scripts/schemas/script_schema';
import {
  CreateExecutionJobDto,
  StopExecutionJobDto,
} from './dto/create-execution-job.dto';
import { QueryExecutionJobsDto } from './dto/query-execution-jobs.dto';
import {
  generate_next_job_code,
  resolve_validated_job_targets,
} from './execution_job_target_resolver';
import { ExecutionWorkerService } from './execution_worker_service';
import {
  ExecutionJob,
  ExecutionJobDocument,
} from './schemas/execution_job_schema';

const JOB_LIST_PROJECTION =
  '_id ID job_type script_id apk_id group_id total_devices success_count failed_count job_status started_at finished_at createdAt updatedAt';

@Injectable()
export class ExecutionJobsService {
  constructor(
    @InjectModel(ExecutionJob.name)
    private readonly job_model: Model<ExecutionJobDocument>,
    @InjectModel(Device.name)
    private readonly device_model: Model<DeviceDocument>,
    @InjectModel(DeviceGroup.name)
    private readonly group_model: Model<DeviceGroupDocument>,
    @InjectModel(Script.name)
    private readonly script_model: Model<ScriptDocument>,
    @InjectModel(ApkPackage.name)
    private readonly apk_model: Model<ApkPackageDocument>,
    private readonly blacklist_guard: AdbBlacklistGuard,
    private readonly worker_service: ExecutionWorkerService,
    private readonly realtime_bus: RealtimeEventsBus,
  ) {}

  async find_all(
    query: QueryExecutionJobsDto,
  ): Promise<PaginatedList<Record<string, unknown>>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: Record<string, unknown> = {};

    if (query.job_type) filter.job_type = query.job_type;
    if (query.job_status) filter.job_status = query.job_status;
    if (query.script_id) filter.script_id = new Types.ObjectId(query.script_id);
    if (query.keyword?.trim()) {
      const escaped = query.keyword
        .trim()
        .toLowerCase()
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.unsign_search = { $regex: escaped, $options: 'i' };
    }
    const date_range = build_date_range_filter(query.from_date, query.to_date);
    if (date_range) filter.createdAt = date_range;

    const [items, total] = await Promise.all([
      this.job_model
        .find(filter)
        .select(JOB_LIST_PROJECTION)
        .populate('script_id', '_id name total_steps loop_count')
        .populate('apk_id', '_id name package_name version_name')
        .populate('group_id', '_id name color')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.job_model.countDocuments(filter),
    ]);

    return {
      items: items as unknown as Record<string, unknown>[],
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async create_and_enqueue(
    dto: CreateExecutionJobDto,
    triggered_by_user_id: string,
  ): Promise<{
    job_id: string;
    ID: string;
    job_status: 'pending';
    total_devices: number;
    message: string;
  }> {
    const resolved = await resolve_validated_job_targets({
      dto,
      script_model: this.script_model,
      apk_model: this.apk_model,
      group_model: this.group_model,
      device_model: this.device_model,
      blacklist_guard: this.blacklist_guard,
    });

    const job_code = await generate_next_job_code(this.job_model);
    const target_obj_ids = resolved.allowed_devices.map((d) => d._id);

    const created = await this.job_model.create({
      ID: job_code,
      job_type: dto.job_type,
      script_id: resolved.script_obj_id,
      apk_id: resolved.apk_obj_id,
      group_id: resolved.group_obj_id,
      triggered_by: new Types.ObjectId(triggered_by_user_id),
      target_device_ids: target_obj_ids,
      device_results: target_obj_ids.map((d_id) => ({
        device_id: d_id,
        device_status: 'pending',
        current_loop: 0,
        current_step: 0,
        error_message: null,
        started_at: null,
        finished_at: null,
      })),
      total_devices: target_obj_ids.length,
      success_count: 0,
      failed_count: 0,
      job_status: 'pending',
      unsign_search: generate_unsign_search([job_code, resolved.target_title]),
      status: 1,
    });

    await this.device_model.updateMany(
      { _id: { $in: target_obj_ids } },
      { $set: { connection_status: 'busy', current_job_id: created._id } },
    );

    for (const d of resolved.allowed_devices) {
      this.realtime_bus.emit_device_status_changed({
        device_id: String(d._id),
        connection_status: 'busy',
        ip_address: d.ip_address,
        battery_level: d.battery_level,
        current_job_id: String(created._id),
      });
    }

    this.worker_service.enqueue_job(String(created._id));

    return {
      job_id: String(created._id),
      ID: created.ID,
      job_status: 'pending',
      total_devices: target_obj_ids.length,
      message: 'Đã đưa phiên thực thi vào hàng đợi xử lý ngầm',
    };
  }

  async find_one(id: string): Promise<Record<string, unknown>> {
    const obj_id = ensure_valid_object_id(id);
    const job = await this.job_model
      .findById(obj_id)
      .populate('script_id', '_id name total_steps loop_count')
      .populate('apk_id', '_id name package_name version_name')
      .populate('group_id', '_id name color')
      .populate('device_results.device_id', '_id slot_number name ip_address model')
      .lean();

    if (!job) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy phiên thực thi tác vụ',
      });
    }
    return job as unknown as Record<string, unknown>;
  }

  async stop_job(
    id: string,
    _dto: StopExecutionJobDto,
  ): Promise<{ _id: string; job_status: 'stopped' }> {
    void _dto;
    const obj_id = ensure_valid_object_id(id);
    const job = await this.job_model
      .findById(obj_id)
      .select('_id ID job_type job_status total_devices success_count failed_count')
      .lean();
    if (!job) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy phiên thực thi để dừng',
      });
    }

    if (
      job.job_status === 'completed' ||
      job.job_status === 'failed' ||
      job.job_status === 'stopped'
    ) {
      throw new ConflictException({
        code: ERROR_CODES.JOB_ALREADY_FINISHED,
        message: `Phiên '${job.ID}' đã kết thúc trước đó (${job.job_status})`,
      });
    }

    this.worker_service.request_stop_job(String(obj_id));

    await this.job_model.updateOne(
      { _id: obj_id },
      {
        $set: {
          job_status: 'stopped',
          finished_at: new Date(),
          'device_results.$[elem].device_status': 'stopped',
          'device_results.$[elem].finished_at': new Date(),
        },
      },
      {
        arrayFilters: [{ 'elem.device_status': { $in: ['pending', 'running'] } }],
      },
    );

    const busy_devs = await this.device_model
      .find({ current_job_id: obj_id })
      .select('_id ip_address battery_level')
      .lean();
    await this.device_model.updateMany(
      { current_job_id: obj_id },
      { $set: { connection_status: 'online', current_job_id: null } },
    );
    for (const d of busy_devs) {
      this.realtime_bus.emit_device_status_changed({
        device_id: String(d._id),
        connection_status: 'online',
        ip_address: d.ip_address,
        battery_level: d.battery_level,
        current_job_id: null,
      });
    }

    this.realtime_bus.emit_job_progress_updated({
      job_id: String(obj_id),
      ID: job.ID,
      job_type: job.job_type,
      job_status: 'stopped',
      total_devices: job.total_devices,
      success_count: job.success_count,
      failed_count: job.failed_count,
    });

    return { _id: String(obj_id), job_status: 'stopped' };
  }
}
