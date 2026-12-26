'use server';

import { revalidatePath } from 'next/cache';
import { apiPost } from '@/lib/api';
import type { BffResult } from '@/types/api';
import type {
  BatchDeviceCommandPayload,
  DeviceCommandSummary,
  StreamTicketPayload,
} from '@/types/streams';

/**
 * [API #24] POST /api/v1/streams/tickets — Cấp vé WebSocket dùng 1 lần (TTL 60s).
 */
export async function issue_stream_ticket_action(): Promise<
  BffResult<StreamTicketPayload>
> {
  return apiPost<StreamTicketPayload>('/streams/tickets', {});
}

/**
 * [API #25] POST /api/v1/device-commands — Gửi lệnh hệ thống đồng loạt (`reboot`, `wake`, `mock_battery_full`, `key_event`, `paste_text`).
 */
export async function execute_batch_device_command_action(
  payload: BatchDeviceCommandPayload,
): Promise<BffResult<DeviceCommandSummary>> {
  const res = await apiPost<DeviceCommandSummary>('/device-commands', payload);
  if (res.success && payload.command_type === 'mock_battery_full') {
    revalidatePath('/devices');
    revalidatePath('/screen-wall');
  }
  return res;
}
