'use server';

import { revalidatePath } from 'next/cache';
import { apiDelete, apiPut } from '@/lib/api';
import type { BffResult } from '@/types/api';
import type {
  ApkPackageItem,
  UpdateApkMetadataPayload,
} from '@/types/automation';

/**
 * [API #30] PUT /api/v1/apk-packages/:id — Cập nhật metadata gói APK.
 */
export async function update_apk_package_action(
  id: string,
  payload: UpdateApkMetadataPayload,
): Promise<BffResult<ApkPackageItem>> {
  const res = await apiPut<ApkPackageItem>(`/apk-packages/${id}`, payload);
  if (res.success) {
    revalidatePath('/apk-packages');
    revalidatePath('/scripts');
  }
  return res;
}

/**
 * [API #31] PUT /api/v1/apk-packages/:id/status — Khóa mềm / Mở khóa gói APK.
 */
export async function toggle_apk_package_status_action(
  id: string,
  status: 0 | 1,
): Promise<BffResult<{ _id: string; status: number }>> {
  const res = await apiPut<{ _id: string; status: number }>(
    `/apk-packages/${id}/status`,
    { status },
  );
  if (res.success) {
    revalidatePath('/apk-packages');
    revalidatePath('/scripts');
  }
  return res;
}

/**
 * [API #32] DELETE /api/v1/apk-packages/:id — Xóa cứng gói APK (chặn 409 nếu đang tham chiếu).
 */
export async function delete_apk_package_action(
  id: string,
): Promise<BffResult<{ _id: string; message: string }>> {
  const res = await apiDelete<{ _id: string; message: string }>(
    `/apk-packages/${id}`,
  );
  if (res.success) {
    revalidatePath('/apk-packages');
    revalidatePath('/scripts');
  }
  return res;
}
