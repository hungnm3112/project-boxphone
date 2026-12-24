'use server';

import { revalidateTag } from 'next/cache';
import { apiDelete, apiPost, apiPut } from '@/lib/api';
import type { BffResult } from '@/types/api';
import type {
  CreateDeviceGroupPayload,
  DeviceGroupItem,
  UpdateDeviceGroupPayload,
} from '@/types/devices';

function invalidate_device_group_caches(): void {
  revalidateTag('device-groups', { expire: 0 });
  revalidateTag('devices', { expire: 0 });
}

export async function create_device_group_action(
  payload: CreateDeviceGroupPayload,
): Promise<BffResult<DeviceGroupItem>> {
  const result = await apiPost<DeviceGroupItem>('/device-groups', payload);
  if (result.success) {
    invalidate_device_group_caches();
  }
  return result;
}

export async function update_device_group_action(
  group_id: string,
  payload: UpdateDeviceGroupPayload,
): Promise<BffResult<DeviceGroupItem>> {
  const result = await apiPut<DeviceGroupItem>(
    `/device-groups/${group_id}`,
    payload,
  );
  if (result.success) {
    invalidate_device_group_caches();
  }
  return result;
}

export async function assign_group_devices_action(
  group_id: string,
  device_ids: string[],
): Promise<BffResult<{ _id: string; assigned_count: number }>> {
  const result = await apiPut<{ _id: string; assigned_count: number }>(
    `/device-groups/${group_id}/devices`,
    { device_ids },
  );
  if (result.success) {
    invalidate_device_group_caches();
  }
  return result;
}

export async function toggle_device_group_status_action(
  group_id: string,
  status: 0 | 1,
): Promise<BffResult<{ _id: string; status: number }>> {
  const result = await apiPut<{ _id: string; status: number }>(
    `/device-groups/${group_id}/status`,
    { status },
  );
  if (result.success) {
    invalidate_device_group_caches();
  }
  return result;
}

export async function delete_device_group_action(
  group_id: string,
): Promise<BffResult<{ _id: string; message: string }>> {
  const result = await apiDelete<{ _id: string; message: string }>(
    `/device-groups/${group_id}`,
  );
  if (result.success) {
    invalidate_device_group_caches();
  }
  return result;
}
