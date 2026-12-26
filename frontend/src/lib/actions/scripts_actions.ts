'use server';

import { revalidatePath } from 'next/cache';
import { apiDelete, apiPost, apiPut } from '@/lib/api';
import type { BffResult } from '@/types/api';
import type { SaveScriptPayload, ScriptDetailItem } from '@/types/automation';

/**
 * [API #35] POST /api/v1/scripts — Tạo kịch bản tự động lai mới.
 */
export async function create_script_action(
  payload: SaveScriptPayload,
): Promise<BffResult<ScriptDetailItem>> {
  const res = await apiPost<ScriptDetailItem>('/scripts', payload);
  if (res.success) {
    revalidatePath('/scripts');
  }
  return res;
}

/**
 * [API #38] PUT /api/v1/scripts/:id — Cập nhật kịch bản và chuỗi bước lệnh.
 */
export async function update_script_action(
  id: string,
  payload: SaveScriptPayload,
): Promise<BffResult<ScriptDetailItem>> {
  const res = await apiPut<ScriptDetailItem>(`/scripts/${id}`, payload);
  if (res.success) {
    revalidatePath('/scripts');
    revalidatePath(`/scripts/${id}`);
  }
  return res;
}

/**
 * [API #37] POST /api/v1/scripts/:id/clones — Nhân bản nhanh kịch bản.
 */
export async function clone_script_action(
  id: string,
): Promise<BffResult<ScriptDetailItem>> {
  const res = await apiPost<ScriptDetailItem>(`/scripts/${id}/clones`, {});
  if (res.success) {
    revalidatePath('/scripts');
  }
  return res;
}

/**
 * [API #39] PUT /api/v1/scripts/:id/status — Khóa mềm / Mở khóa kịch bản.
 */
export async function toggle_script_status_action(
  id: string,
  status: 0 | 1,
): Promise<BffResult<{ _id: string; status: number }>> {
  const res = await apiPut<{ _id: string; status: number }>(
    `/scripts/${id}/status`,
    { status },
  );
  if (res.success) {
    revalidatePath('/scripts');
    revalidatePath(`/scripts/${id}`);
  }
  return res;
}

/**
 * [API #40] DELETE /api/v1/scripts/:id — Xóa cứng kịch bản (chặn 409 nếu có lịch sử thực thi).
 */
export async function delete_script_action(
  id: string,
): Promise<BffResult<{ _id: string; message: string }>> {
  const res = await apiDelete<{ _id: string; message: string }>(
    `/scripts/${id}`,
  );
  if (res.success) {
    revalidatePath('/scripts');
  }
  return res;
}
