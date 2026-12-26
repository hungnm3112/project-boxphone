'use server';

import { revalidatePath } from 'next/cache';
import { apiGet, apiPost, apiPut } from '@/lib/api';
import type { BffResult } from '@/types/api';
import type { ApkPackageLookup } from '@/types/automation';
import type { DeviceGroupLookup, DeviceLookupItem } from '@/types/devices';
import type {
  CreateExecutionJobPayload,
  EnqueuedJobResponse,
  ExecutionLaunchLookups,
  ScriptLookupOption,
} from '@/types/execution';

/**
 * Tải đồng thời danh sách Kịch bản, Gói APK, Nhóm máy và Thiết bị cho hộp thoại Khởi chạy Tác vụ.
 */
export async function fetch_execution_lookups_action(): Promise<ExecutionLaunchLookups> {
  const [scripts_res, apks_res, groups_res, devices_res] = await Promise.all([
    apiGet<ScriptLookupOption[]>('/scripts/lookup'),
    apiGet<ApkPackageLookup[]>('/apk-packages/lookup'),
    apiGet<DeviceGroupLookup[]>('/device-groups/lookup'),
    apiGet<DeviceLookupItem[]>('/devices/lookup'),
  ]);

  return {
    scripts: scripts_res.success ? scripts_res.data : [],
    apks: apks_res.success ? apks_res.data : [],
    groups: groups_res.success ? groups_res.data : [],
    devices: devices_res.success ? devices_res.data : [],
  };
}

/**
 * [API #42] POST /api/v1/execution-jobs — Khởi tạo phiên chạy hàng loạt (202 Accepted).
 */
export async function create_execution_job_action(
  payload: CreateExecutionJobPayload,
): Promise<BffResult<EnqueuedJobResponse>> {
  const res = await apiPost<EnqueuedJobResponse>('/execution-jobs', payload);
  if (res.success) {
    revalidatePath('/execution-jobs');
    revalidatePath('/devices');
    revalidatePath('/screen-wall');
  }
  return res;
}

/**
 * [API #44] PUT /api/v1/execution-jobs/:id/job-status — Dừng khẩn cấp phiên đang chạy.
 */
export async function stop_execution_job_action(
  id: string,
): Promise<BffResult<{ _id: string; job_status: 'stopped' }>> {
  const res = await apiPut<{ _id: string; job_status: 'stopped' }>(
    `/execution-jobs/${id}/job-status`,
    { job_status: 'stopped' },
  );
  if (res.success) {
    revalidatePath('/execution-jobs');
    revalidatePath(`/execution-jobs/${id}`);
    revalidatePath('/devices');
    revalidatePath('/screen-wall');
  }
  return res;
}
