import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { RealtimeEventsBus } from '../../common/events/realtime_events_bus';
import { AdbInputExecutor } from '../adb/adb_input_executor';
import {
  ApkPackage,
  ApkPackageDocument,
} from '../apk_packages/schemas/apk_package_schema';
import { Device, DeviceDocument } from '../devices/schemas/device_schema';
import {
  ExecutionLog,
  ExecutionLogDocument,
} from '../execution_logs/schemas/execution_log_schema';
import { FilesService } from '../files/files_service';
import {
  Script,
  ScriptDocument,
  ScriptStep,
} from '../scripts/schemas/script_schema';
import { run_isolated_device_job_flow } from './device_job_flow_runner';
import {
  ExecutionJob,
  ExecutionJobDocument,
  ExecutionJobStatus,
} from './schemas/execution_job_schema';

const MAX_CONCURRENT_APK_INSTALLS = 6;

@Injectable()
export class ExecutionWorkerService implements OnModuleInit {
  private readonly logger = new Logger(ExecutionWorkerService.name);
  private readonly stopped_job_ids = new Set<string>();
  private active_apk_installs = 0;
  private readonly apk_wait_queue: Array<() => void> = [];

  constructor(
    @InjectModel(ExecutionJob.name)
    private readonly job_model: Model<ExecutionJobDocument>,
    @InjectModel(ExecutionLog.name)
    private readonly log_model: Model<ExecutionLogDocument>,
    @InjectModel(Device.name)
    private readonly device_model: Model<DeviceDocument>,
    @InjectModel(Script.name)
    private readonly script_model: Model<ScriptDocument>,
    @InjectModel(ApkPackage.name)
    private readonly apk_model: Model<ApkPackageDocument>,
    private readonly adb_executor: AdbInputExecutor,
    private readonly files_service: FilesService,
    private readonly realtime_bus: RealtimeEventsBus,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.job_model.updateMany(
      { job_status: { $in: ['pending', 'running'] } },
      { $set: { job_status: 'stopped', finished_at: new Date() } },
    );
    await this.device_model.updateMany(
      { connection_status: 'busy' },
      { $set: { connection_status: 'online', current_job_id: null } },
    );
  }

  request_stop_job(job_id: string): void {
    this.stopped_job_ids.add(job_id);
  }

  is_job_stopped(job_id: string): boolean {
    return this.stopped_job_ids.has(job_id);
  }

  enqueue_job(job_id: string): void {
    setImmediate(() => {
      void this.run_job_pipeline(job_id).catch((err: unknown) => {
        this.logger.error(
          { job_id, err: err instanceof Error ? err.message : 'worker crash' },
          'Unhandled ExecutionWorkerService pipeline error',
        );
      });
    });
  }

  private async with_apk_install_slot<T>(task: () => Promise<T>): Promise<T> {
    if (this.active_apk_installs >= MAX_CONCURRENT_APK_INSTALLS) {
      await new Promise<void>((res) => this.apk_wait_queue.push(res));
    }
    this.active_apk_installs++;
    try {
      return await task();
    } finally {
      this.active_apk_installs = Math.max(0, this.active_apk_installs - 1);
      const next = this.apk_wait_queue.shift();
      if (next) next();
    }
  }

  private async run_job_pipeline(job_id: string): Promise<void> {
    const job_obj_id = new Types.ObjectId(job_id);
    const job = await this.job_model.findById(job_obj_id).lean();
    if (!job || job.job_status === 'stopped') {
      this.stopped_job_ids.delete(job_id);
      return;
    }

    await this.job_model.updateOne(
      { _id: job_obj_id, job_status: 'pending' },
      { $set: { job_status: 'running', started_at: new Date() } },
    );

    const { loop_count, steps, apk_file_map } = await this.load_execution_plan(
      job.job_type,
      job.script_id,
      job.apk_id,
    );

    const devices = await this.device_model
      .find({ _id: { $in: job.target_device_ids } })
      .select(
        '_id serial mac_address ip_address adb_port name slot_number screen_width screen_height battery_level',
      )
      .lean();

    const counters = { success: 0, failed: 0 };
    this.emit_progress(job, 'running', counters);

    await Promise.allSettled(
      devices.map((dev) =>
        run_isolated_device_job_flow({
          job,
          device: { ...dev, _id: String(dev._id) },
          loop_count,
          steps,
          apk_file_map,
          counters,
          job_model: this.job_model,
          log_model: this.log_model,
          device_model: this.device_model,
          adb_executor: this.adb_executor,
          files_service: this.files_service,
          realtime_bus: this.realtime_bus,
          with_apk_install_slot: (fn) => this.with_apk_install_slot(fn),
          is_stopped: () => this.is_job_stopped(job_id),
        }),
      ),
    );

    const was_stopped = this.is_job_stopped(job_id);
    this.stopped_job_ids.delete(job_id);

    const final_status: ExecutionJobStatus = was_stopped
      ? 'stopped'
      : counters.success === 0 && counters.failed > 0
        ? 'failed'
        : 'completed';

    await this.job_model.updateOne(
      { _id: job_obj_id },
      {
        $set: {
          job_status: final_status,
          success_count: counters.success,
          failed_count: counters.failed,
          finished_at: new Date(),
        },
      },
    );

    this.emit_progress(job, final_status, counters);
  }

  private async load_execution_plan(
    job_type: 'run_script' | 'install_apk',
    script_id: Types.ObjectId | null,
    apk_id: Types.ObjectId | null,
  ): Promise<{
    loop_count: number;
    steps: ScriptStep[];
    apk_file_map: Map<string, { name: string; file_path: string }>;
  }> {
    const apk_file_map = new Map<string, { name: string; file_path: string }>();

    if (job_type === 'install_apk' && apk_id) {
      const apk = await this.apk_model
        .findById(apk_id)
        .select('_id name file_path')
        .lean();
      if (apk) {
        apk_file_map.set(String(apk._id), {
          name: apk.name,
          file_path: apk.file_path,
        });
      }
      return {
        loop_count: 1,
        steps: [
          {
            step_order: 1,
            name: `Cài đặt gói APK ${apk?.name ?? ''}`.trim(),
            action_type: 'install_apk',
            x_ratio: null,
            y_ratio: null,
            end_x_ratio: null,
            end_y_ratio: null,
            duration_ms: 300,
            selector_type: null,
            selector_value: null,
            input_text: null,
            key_code: null,
            package_name: null,
            apk_id,
            delay_ms: 0,
            timeout_ms: 120000,
            on_error: 'stop_device',
          },
        ],
        apk_file_map,
      };
    }

    const script = script_id
      ? await this.script_model.findById(script_id).select('loop_count steps').lean()
      : null;
    const steps = script?.steps ?? [];
    const referenced_apk_ids = steps
      .filter((s) => s.action_type === 'install_apk' && s.apk_id)
      .map((s) => s.apk_id as Types.ObjectId);

    if (referenced_apk_ids.length > 0) {
      const apks = await this.apk_model
        .find({ _id: { $in: referenced_apk_ids } })
        .select('_id name file_path')
        .lean();
      for (const a of apks) {
        apk_file_map.set(String(a._id), { name: a.name, file_path: a.file_path });
      }
    }

    return { loop_count: script?.loop_count ?? 1, steps, apk_file_map };
  }

  private emit_progress(
    job: ExecutionJob & { _id: Types.ObjectId },
    status: ExecutionJobStatus,
    counters: { success: number; failed: number },
  ): void {
    this.realtime_bus.emit_job_progress_updated({
      job_id: String(job._id),
      ID: job.ID,
      job_type: job.job_type,
      job_status: status,
      total_devices: job.total_devices,
      success_count: counters.success,
      failed_count: counters.failed,
    });
  }
}
