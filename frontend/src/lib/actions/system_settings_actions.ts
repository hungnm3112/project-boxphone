'use server';

import { revalidateTag } from 'next/cache';
import { apiPut } from '@/lib/api';
import type { BffResult } from '@/types/api';
import type {
  SystemSettingItem,
  UpdateSystemSettingPayload,
} from '@/types/auth';

export async function update_system_settings_action(
  payload: UpdateSystemSettingPayload,
): Promise<BffResult<SystemSettingItem>> {
  const result = await apiPut<SystemSettingItem>('/system-settings', payload);
  if (result.success) {
    revalidateTag('system-settings', { expire: 0 });
  }
  return result;
}

export async function toggle_livestream_guard_action(
  livestream_guard_enabled: boolean,
): Promise<BffResult<SystemSettingItem>> {
  const result = await apiPut<SystemSettingItem>('/system-settings', {
    livestream_guard_enabled,
  });
  if (result.success) {
    revalidateTag('system-settings', { expire: 0 });
    revalidateTag('devices', { expire: 0 });
  }
  return result;
}
