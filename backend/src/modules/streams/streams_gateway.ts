import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { randomUUID } from 'crypto';
import { IncomingMessage, Server as HttpServer } from 'http';
import { Socket } from 'net';
import { Subscription } from 'rxjs';
import { Duplex } from 'stream';
import { RawData, WebSocket, WebSocketServer } from 'ws';
import { RealtimeEventsBus } from '../../common/events/realtime_events_bus';
import {
  STREAM_WS_PATH,
  StreamTicketRecord,
  WsOutgoingMessage,
} from '../../types/streams_types';
import { StreamTicketService } from './stream_ticket_service';
import { StreamWsRouter } from './stream_ws_router';

const MAX_CLIENT_BUFFER_BYTES = 2_097_152; // 2 MB ngưỡng chống nghẽn RAM

interface ConnectedStreamClient {
  client_id: string;
  ws: WebSocket;
  is_alive: boolean;
  ticket: StreamTicketRecord;
}

function reject_ws_upgrade(socket: Duplex, status_text: string): void {
  try {
    socket.write(
      `HTTP/1.1 ${status_text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
    );
  } catch {
    // Bỏ qua nếu socket đã đóng
  } finally {
    socket.destroy();
  }
}

@Injectable()
export class StreamsGateway implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(StreamsGateway.name);
  private readonly wss = new WebSocketServer({
    noServer: true,
    maxPayload: 64 * 1024,
    perMessageDeflate: false,
  });
  private readonly clients = new Map<string, ConnectedStreamClient>();
  private readonly allowed_origins: Set<string>;
  private http_server: HttpServer | null = null;
  private upgrade_handler:
    | ((req: IncomingMessage, socket: Duplex, head: Buffer) => void)
    | null = null;
  private ping_timer: ReturnType<typeof setInterval> | null = null;
  private events_sub: Subscription | null = null;
  private job_events_sub: Subscription | null = null;
  private clipboard_sub: Subscription | null = null;

  constructor(
    private readonly http_adapter_host: HttpAdapterHost,
    private readonly config_service: ConfigService,
    private readonly stream_ticket_service: StreamTicketService,
    private readonly stream_ws_router: StreamWsRouter,
    private readonly realtime_events_bus: RealtimeEventsBus,
  ) {
    const raw_origins =
      this.config_service.get<string>('ALLOWED_ORIGINS') ??
      'http://localhost:1300,http://127.0.0.1:1300,http://192.168.1.71:1300';
    this.allowed_origins = new Set(
      raw_origins
        .split(',')
        .map((o) => o.trim())
        .filter((o) => o.length > 0),
    );
  }

  onModuleInit(): void {
    const server = this.http_adapter_host.httpAdapter?.getHttpServer() as
      | HttpServer
      | undefined;
    if (!server || typeof server.on !== 'function') return;

    this.http_server = server;
    this.upgrade_handler = (req, socket, head) =>
      this.handle_http_upgrade(req, socket, head);
    this.http_server.on('upgrade', this.upgrade_handler);

    this.events_sub = this.realtime_events_bus
      .on_device_status_changed()
      .subscribe((data) => {
        this.broadcast_json({ event: 'device:status_changed', data });
      });

    this.job_events_sub = this.realtime_events_bus
      .on_job_progress_updated()
      .subscribe((data) => {
        this.broadcast_json({ event: 'job:progress_updated', data });
      });

    this.clipboard_sub = this.realtime_events_bus
      .on_device_clipboard()
      .subscribe((data) => {
        this.broadcast_json({ event: 'device:clipboard', data });
      });

    this.ping_timer = setInterval(() => this.sweep_stale_connections(), 30_000);
    this.ping_timer.unref();
  }

  onModuleDestroy(): void {
    if (this.ping_timer) clearInterval(this.ping_timer);
    if (this.events_sub) this.events_sub.unsubscribe();
    if (this.job_events_sub) this.job_events_sub.unsubscribe();
    if (this.clipboard_sub) this.clipboard_sub.unsubscribe();
    if (this.http_server && this.upgrade_handler) {
      this.http_server.off('upgrade', this.upgrade_handler);
    }
    for (const client of this.clients.values()) {
      this.stream_ws_router.on_client_disconnected(client.client_id);
      client.ws.terminate();
    }
    this.clients.clear();
    this.wss.close();
  }

  broadcast_json<T>(message: WsOutgoingMessage<T>): void {
    const serialized = JSON.stringify(message);
    for (const client of this.clients.values()) {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(serialized);
      }
    }
  }

  private handle_http_upgrade(
    req: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ): void {
    let parsed_url: URL;
    try {
      parsed_url = new URL(req.url ?? '/', 'http://localhost');
    } catch {
      reject_ws_upgrade(socket, '400 Bad Request');
      return;
    }
    if (parsed_url.pathname !== STREAM_WS_PATH) return;

    const origin = req.headers.origin;
    if (origin && !this.allowed_origins.has(origin)) {
      reject_ws_upgrade(socket, '403 Forbidden');
      return;
    }

    const ticket = this.stream_ticket_service.consume_ticket(
      parsed_url.searchParams.get('ticket'),
    );
    if (!ticket) {
      reject_ws_upgrade(socket, '401 Unauthorized');
      return;
    }
    if (!ticket.permissions.includes('streams.read')) {
      reject_ws_upgrade(socket, '403 Forbidden');
      return;
    }

    (socket as Socket).setNoDelay?.(true);
    this.wss.handleUpgrade(req, socket, head, (ws) =>
      this.register_client(ws, ticket),
    );
  }

  private register_client(ws: WebSocket, ticket: StreamTicketRecord): void {
    const client_id = randomUUID();
    const entry: ConnectedStreamClient = {
      client_id,
      ws,
      is_alive: true,
      ticket,
    };
    this.clients.set(client_id, entry);

    const send_binary = (packet: Buffer): void => {
      if (
        ws.readyState === WebSocket.OPEN &&
        ws.bufferedAmount < MAX_CLIENT_BUFFER_BYTES
      ) {
        ws.send(packet, { binary: true });
      }
    };

    ws.on('pong', () => {
      entry.is_alive = true;
    });

    ws.on('message', (raw: RawData, is_binary: boolean) => {
      if (is_binary) return;
      const text =
        typeof raw === 'string'
          ? raw
          : Buffer.isBuffer(raw)
            ? raw.toString('utf8')
            : Buffer.concat(raw as Buffer[]).toString('utf8');
      void this.stream_ws_router.route_text_message(
        { client_id, ws, ticket, send_binary },
        text,
      );
    });

    const cleanup = () => {
      if (this.clients.delete(client_id)) {
        this.stream_ws_router.on_client_disconnected(client_id);
      }
    };

    ws.on('close', cleanup);
    ws.on('error', (err) => {
      this.logger.debug({ client_id, err: err.message }, 'WS client error');
      cleanup();
    });

    if (ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          event: 'stream:connected',
          data: { client_id, username: ticket.username },
        }),
      );
    }
  }

  private sweep_stale_connections(): void {
    for (const [client_id, client] of this.clients.entries()) {
      if (!client.is_alive) {
        this.clients.delete(client_id);
        this.stream_ws_router.on_client_disconnected(client_id);
        client.ws.terminate();
        continue;
      }
      client.is_alive = false;
      client.ws.ping();
    }
  }
}
