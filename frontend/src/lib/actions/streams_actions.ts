'use server';

import { apiPost } from '@/lib/api';
import type { BffResult } from '@/types/api';
import type { StreamTicketPayload } from '@/types/streams';

/**
 * Requests a 60-second one-time `stream_ticket` from Backend API #24 (`POST /api/v1/streams/tickets`)
 * using the server-side `httpOnly` cookie session (never exposing JWTs to `localStorage`).
 */
export async function issue_stream_ticket_action(): Promise<
  BffResult<StreamTicketPayload>
> {
  return apiPost<StreamTicketPayload>('/streams/tickets', {});
}
