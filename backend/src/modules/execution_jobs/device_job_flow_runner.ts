import { Model, Types } from 'mongoose';
import { RealtimeEventsBus } from '../../common/events/realtime_events_bus';
import { AdbInputExecutor } from '../adb/adb_input_executor';
import { DeviceDocument } from '../devices/schemas/device_schema';
import { ExecutionLogDocument } from '../execution_logs/schemas/execution_log_schema';
import { FilesService } from '../files/files_service';
import { ScriptStep } from '../scripts/schemas/script_schema';
import {
  ExecutionJob,
  ExecutionJobDocument,
  JobDeviceStatus,
} from './schemas/execution_job_schema';
import {
  cancellable_sleep,
  execute_single_script_step,
  WorkerTargetDevice,
} from './script_step_runner';

export async function run_isolated_device_job_flow(params: {
  job: ExecutionJob & { _id: Types.ObjectId };
  device: WorkerTargetDevice;
  loop_count: number;
  steps: ScriptStep[];
  apk_file_map: Map<string, { name: string; file_path: string }>;
  counters: { success: number; failed: number };
  job_model: Model<ExecutionJobDocument>;
  log_model: Model<ExecutionLogDocument>;
  device_model: Model<DeviceDocument>;
  adb_executor: AdbInputExecutor;
  files_service: FilesService;
  realtime_bus: RealtimeEventsBus;
  with_apk_install_slot: <T>(fn: () => Promise<T>) => Promise<T>;
  is_stopped: () => boolean;
}): Promise<void> {
  const dev_obj_id = new Types.ObjectId(params.device._id);
  let dev_status: JobDeviceStatus = 'running';
  let last_loop = 0;
  let last_step = 0;
  let err_msg: string | null = null;

  await patch_single_device_progress({
    job: params.job,
    dev_obj_id,
    job_model: params.job_model,
    realtime_bus: params.realtime_bus,
    is_stopped: params.is_stopped,
    counters: params.counters,
    patch: {
      device_status: 'running',
      current_loop: 1,
      current_step: 0,
      error_message: null,
      started_at: new Date(),
    },
  });

  try {
    outer_loop: for (let loop = 1; loop <= params.loop_count; loop++) {
      last_loop = loop;
      for (const step of params.steps) {
        if (params.is_stopped()) {
          dev_status = 'stopped';
          break outer_loop;
        }
        last_step = step.step_order;
        await patch_single_device_progress({
          job: params.job,
          dev_obj_id,
          job_model: params.job_model,
          realtime_bus: params.realtime_bus,
          is_stopped: params.is_stopped,
          counters: params.counters,
          patch: {
            device_status: 'running',
            current_loop: loop,
            current_step: step.step_order,
            error_message: null,
          },
        });

        const t0 = Date.now();
        const outcome = await execute_single_script_step({
          device: params.device,
          step,
          apk_file_map: params.apk_file_map,
          adb_executor: params.adb_executor,
          files_service: params.files_service,
          with_apk_install_slot: params.with_apk_install_slot,
          is_stopped: params.is_stopped,
        });
        const elapsed = Date.now() - t0;

        if (outcome.ok) {
          await params.log_model.create({
            job_id: params.job._id,
            device_id: dev_obj_id,
            script_id: params.job.script_id,
            loop_index: loop,
            step_order: step.step_order,
            action_type: step.action_type,
            log_status: 'success',
            duration_ms: elapsed,
            message: `[Bước ${step.step_order}] ${step.name}: ${outcome.message}`,
            error_detail: null,
            status: 1,
          });
        } else if (step.on_error === 'continue') {
          await params.log_model.create({
            job_id: params.job._id,
            device_id: dev_obj_id,
            script_id: params.job.script_id,
            loop_index: loop,
            step_order: step.step_order,
            action_type: step.action_type,
            log_status: 'skipped',
            duration_ms: elapsed,
            message: `[Bỏ qua lỗi Bước ${step.step_order}] ${outcome.message}`,
            error_detail: outcome.error_detail,
            status: 1,
          });
        } else {
          await params.log_model.create({
            job_id: params.job._id,
            device_id: dev_obj_id,
            script_id: params.job.script_id,
            loop_index: loop,
            step_order: step.step_order,
            action_type: step.action_type,
            log_status: 'failed',
            duration_ms: elapsed,
            message: `[Lỗi Bước ${step.step_order}] ${outcome.message}`,
            error_detail: outcome.error_detail,
            status: 1,
          });
          dev_status = params.is_stopped() ? 'stopped' : 'failed';
          err_msg = outcome.message;
          break outer_loop;
        }

        if (step.action_type !== 'wait' && step.delay_ms > 0) {
          const alive = await cancellable_sleep(step.delay_ms, params.is_stopped);
          if (!alive) {
            dev_status = 'stopped';
            break outer_loop;
          }
        }
      }
    }

    if (dev_status === 'running') {
      dev_status = params.is_stopped() ? 'stopped' : 'completed';
    }
  } catch (err: unknown) {
    dev_status = 'failed';
    err_msg = err instanceof Error ? err.message : 'Lỗi thực thi bất ngờ trên máy';
  }

  if (dev_status === 'completed') params.counters.success++;
  if (dev_status === 'failed') params.counters.failed++;

  await patch_single_device_progress({
    job: params.job,
    dev_obj_id,
    job_model: params.job_model,
    realtime_bus: params.realtime_bus,
    is_stopped: params.is_stopped,
    counters: params.counters,
    patch: {
      device_status: dev_status,
      current_loop: last_loop,
      current_step: last_step,
      error_message: err_msg,
      finished_at: new Date(),
    },
  });

  await params.device_model.updateOne(
    { _id: dev_obj_id, current_job_id: params.job._id },
    { $set: { connection_status: 'online', current_job_id: null } },
  );
  params.realtime_bus.emit_device_status_changed({
    device_id: params.device._id,
    connection_status: 'online',
    ip_address: params.device.ip_address,
    battery_level: params.device.battery_level,
    current_job_id: null,
  });
}

async function patch_single_device_progress(params: {
  job: ExecutionJob & { _id: Types.ObjectId };
  dev_obj_id: Types.ObjectId;
  job_model: Model<ExecutionJobDocument>;
  realtime_bus: RealtimeEventsBus;
  is_stopped: () => boolean;
  counters: { success: number; failed: number };
  patch: {
    device_status: JobDeviceStatus;
    current_loop: number;
    current_step: number;
    error_message: string | null;
    started_at?: Date;
    finished_at?: Date;
  };
}): Promise<void> {
  const { patch } = params;
  const set_doc: Record<string, unknown> = {
    'device_results.$.device_status': patch.device_status,
    'device_results.$.current_loop': patch.current_loop,
    'device_results.$.current_step': patch.current_step,
    'device_results.$.error_message': patch.error_message,
    success_count: params.counters.success,
    failed_count: params.counters.failed,
  };
  if (patch.started_at) set_doc['device_results.$.started_at'] = patch.started_at;
  if (patch.finished_at) set_doc['device_results.$.finished_at'] = patch.finished_at;

  await params.job_model.updateOne(
    { _id: params.job._id, 'device_results.device_id': params.dev_obj_id },
    { $set: set_doc },
  );

  params.realtime_bus.emit_job_progress_updated({
    job_id: String(params.job._id),
    ID: params.job.ID,
    job_type: params.job.job_type,
    job_status: params.is_stopped() ? 'stopped' : 'running',
    total_devices: params.job.total_devices,
    success_count: params.counters.success,
    failed_count: params.counters.failed,
    updated_device: {
      device_id: String(params.dev_obj_id),
      device_status: patch.device_status,
      current_loop: patch.current_loop,
      current_step: patch.current_step,
      error_message: patch.error_message,
    },
  });
}
