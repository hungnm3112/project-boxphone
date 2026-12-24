import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { randomBytes } from 'crypto';
import {
  STREAM_TICKET_TTL_SEC,
  STREAM_WS_PATH,
  StreamTicketRecord,
  StreamTicketResponse,
} from '../../types/streams_types';

export interface TicketOwnerContext {
  user_id: string;
  username: string;
  permissions: string[];
}

/**
 * Issues and validates short-lived (60s), strictly one-time-use RAM tickets
 * for authenticating WebSocket `/ws/streams?ticket=<stream_ticket>` handshakes
 * without exposing JWTs to `localStorage` or browser JS.
 */
@Injectable()
export class StreamTicketService implements OnModuleDestroy {
  private readonly tickets = new Map<string, StreamTicketRecord>();
  private readonly cleanup_timer: ReturnType<typeof setInterval>;

  constructor() {
    this.cleanup_timer = setInterval(() => {
      this.purge_expired_tickets();
    }, 30_000);
    this.cleanup_timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.cleanup_timer);
    this.tickets.clear();
  }

  issue_ticket(owner: TicketOwnerContext): StreamTicketResponse {
    this.purge_expired_tickets();

    const token = `st_${randomBytes(24).toString('hex')}`;
    const expires_at = Date.now() + STREAM_TICKET_TTL_SEC * 1000;

    this.tickets.set(token, {
      ticket: token,
      user_id: owner.user_id,
      username: owner.username,
      permissions: [...owner.permissions],
      expires_at,
    });

    return {
      stream_ticket: token,
      ws_path: STREAM_WS_PATH,
      expires_in_sec: STREAM_TICKET_TTL_SEC,
    };
  }

  /**
   * Atomically validates and deletes a ticket so it can never be replayed.
   */
  consume_ticket(
    raw_ticket: string | null | undefined,
  ): StreamTicketRecord | null {
    if (!raw_ticket || typeof raw_ticket !== 'string') {
      return null;
    }

    const trimmed = raw_ticket.trim();
    if (!trimmed.startsWith('st_') || trimmed.length < 16) {
      return null;
    }

    const record = this.tickets.get(trimmed);
    if (!record) {
      return null;
    }

    // Xóa ngay lập tức để đảm bảo vé chỉ dùng đúng 1 lần duy nhất
    this.tickets.delete(trimmed);

    if (Date.now() > record.expires_at) {
      return null;
    }

    return record;
  }

  get_active_ticket_count(): number {
    this.purge_expired_tickets();
    return this.tickets.size;
  }

  private purge_expired_tickets(): void {
    const now = Date.now();
    for (const [key, record] of this.tickets.entries()) {
      if (now > record.expires_at) {
        this.tickets.delete(key);
      }
    }
  }
}
