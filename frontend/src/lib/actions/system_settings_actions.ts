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
