import type { ApkPackageLookup } from './automation';
import type { DeviceGroupLookup, DeviceLookupItem } from './devices';

export type ExecutionJobType = 'run_script' | 'install_apk';

export type ExecutionJobStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'stopped'
  | 'failed';

export type JobDeviceStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'stopped';

export type ExecutionLogStatus = 'success' | 'failed' | 'skipped';

export interface ScriptLookupOption {
  _id: string;
  name: string;
  description: string | null;
  loop_count: number;
  total_steps: number;
}

export interface ExecutionLaunchLookups {
  scripts: ScriptLookupOption[];
  apks: ApkPackageLookup[];
  groups: DeviceGroupLookup[];
  devices: DeviceLookupItem[];
}

export interface CreateExecutionJobPayload {
  job_type: ExecutionJobType;
  script_id?: string | null;
  apk_id?: string | null;
  group_id?: string | null;
  target_device_ids?: string[];
}

export interface EnqueuedJobResponse {
  job_id: string;
  ID: string;
  job_status: ExecutionJobStatus;
  total_devices: number;
  message: string;
}

export interface ExecutionJobSummaryItem {
  _id: string;
  ID: string;
  job_type: ExecutionJobType;
  script_id: {
    _id: string;
    name: string;
    total_steps?: number;
    loop_count?: number;
  } | null;
  apk_id: {
    _id: string;
    name: string;
    package_name: string;
    version_name: string;
  } | null;
  group_id: {
    _id: string;
    name: string;
    color: string;
  } | null;
  total_devices: number;
  success_count: number;
  failed_count: number;
  job_status: ExecutionJobStatus;
  started_at: string | null;
  finished_at: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface JobDeviceResultItem {
  device_id:
    | {
        _id: string;
        slot_number: number | null;
        name: string;
        ip_address: string;
        model: string | null;
      }
    | string;
  device_status: JobDeviceStatus;
  current_loop: number;
  current_step: number;
  error_message: string | null;
  started_at: string | null;
  finished_at: string | null;
}

export interface ExecutionJobDetailItem extends ExecutionJobSummaryItem {
  device_results: JobDeviceResultItem[];
}

export interface ExecutionLogItem {
  _id: string;
  job_id: string;
  job_code: string | null;
  device: {
    _id: string;
    slot_number: number | null;
    name: string;
  } | null;
  script_id: string | null;
  loop_index: number;
  step_order: number;
  action_type: string;
  log_status: ExecutionLogStatus;
  duration_ms: number;
  message: string;
  error_detail: string | null;
  createdAt: string;
}

export interface RealtimeJobProgressPatch {
  job_id: string;
  ID: string;
  job_type: ExecutionJobType;
  job_status: ExecutionJobStatus;
  total_devices: number;
  success_count: number;
  failed_count: number;
  updated_device?: {
    device_id: string;
    device_status: JobDeviceStatus;
    current_loop: number;
    current_step: number;
    error_message: string | null;
  };
}

export function get_job_status_badge(status: ExecutionJobStatus | JobDeviceStatus): {
  label: string;
  cls: string;
} {
  switch (status) {
    case 'pending':
      return { label: 'Chờ chạy', cls: 'bg-slate-800 text-slate-300' };
    case 'running':
      return { label: 'Đang thực thi', cls: 'bg-indigo-500/20 text-indigo-200' };
    case 'completed':
      return { label: 'Hoàn thành', cls: 'bg-success-muted text-emerald-300' };
    case 'stopped':
      return { label: 'Đã dừng', cls: 'bg-amber-500/20 text-amber-200' };
    case 'failed':
      return { label: 'Thất bại', cls: 'bg-danger-muted text-red-200' };
  }
}

export function get_log_status_badge(status: ExecutionLogStatus): {
  label: string;
  cls: string;
} {
  switch (status) {
    case 'success':
      return { label: 'Thành công', cls: 'bg-success-muted text-emerald-300' };
    case 'skipped':
      return { label: 'Bỏ qua lỗi', cls: 'bg-amber-500/20 text-amber-200' };
    case 'failed':
      return { label: 'Lỗi bước', cls: 'bg-danger-muted text-red-200' };
  }
}

export function format_vn_datetime(iso_str: string | null | undefined): string {
  if (!iso_str) return '—';
  const d = new Date(iso_str);
  if (Number.isNaN(d.getTime())) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}
