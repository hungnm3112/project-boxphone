'use server';

import { revalidateTag } from 'next/cache';
import { apiDelete, apiPost, apiPut } from '@/lib/api';
import type { BffResult } from '@/types/api';
import type {
  DeviceItem,
  LanScanPayload,
  LanScanSummary,
  UpdateDevicePayload,
} from '@/types/devices';

function invalidate_devices_caches(): void {
  revalidateTag('devices', { expire: 0 });
  revalidateTag('device-groups', { expire: 0 });
}

export async function scan_lan_devices_action(
  payload: LanScanPayload = {},
): Promise<BffResult<LanScanSummary>> {
  const result = await apiPost<LanScanSummary>('/devices/lan-scans', payload);
  if (result.success) {
    invalidate_devices_caches();
  }
  return result;
}

export async function update_device_action(
  device_id: string,
  payload: UpdateDevicePayload,
): Promise<BffResult<DeviceItem>> {
  const result = await apiPut<DeviceItem>(`/devices/${device_id}`, payload);
  if (result.success) {
    invalidate_devices_caches();
  }
  return result;
}

export async function toggle_device_status_action(
  device_id: string,
  status: 0 | 1,
): Promise<BffResult<{ _id: string; status: number }>> {
  const result = await apiPut<{ _id: string; status: number }>(
    `/devices/${device_id}/status`,
    { status },
  );
  if (result.success) {
    invalidate_devices_caches();
  }
  return result;
}

export async function delete_device_action(
  device_id: string,
): Promise<BffResult<{ _id: string; message: string }>> {
  const result = await apiDelete<{ _id: string; message: string }>(
    `/devices/${device_id}`,
  );
  if (result.success) {
    invalidate_devices_caches();
  }
  return result;
}
