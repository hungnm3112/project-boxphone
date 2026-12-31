import { HttpException, Injectable } from '@nestjs/common';
import { WebSocket } from 'ws';
import {
  BinaryFrameSender,
  ControlInputPayload,
  HoverPredictPayload,
  StreamTicketRecord,
  SubscribeFocusPayload,
  SubscribeGridPayload,
  UnsubscribeFocusPayload,
  UnsubscribeGridPayload,
  WarmSlavesPayload,
  WsIncomingMessage,
  WsOutgoingMessage,
} from '../../types/streams_types';
import { DeviceCommandsService } from '../device_commands/device_commands_service';
import { ScrcpyStreamService } from './scrcpy_stream_service';

export interface WsRouterClientContext {
  client_id: string;
  ws: WebSocket;
  ticket: StreamTicketRecord;
  send_binary: BinaryFrameSender;
}

@Injectable()
export class StreamWsRouter {
  constructor(
    private readonly scrcpy_stream_service: ScrcpyStreamService,
    private readonly device_commands_service: DeviceCommandsService,
  ) {}

  on_client_disconnected(client_id: string): void {
    this.scrcpy_stream_service.remove_client(client_id);
    this.device_commands_service.clear_client_touch_state(client_id);
  }

  async route_text_message(
    ctx: WsRouterClientContext,
    raw_text: string,
  ): Promise<void> {
    let parsed: WsIncomingMessage | null = null;
    try {
      parsed = JSON.parse(raw_text) as WsIncomingMessage;
    } catch {
      this.send_json(ctx.ws, {
        event: 'stream:error',
        data: { code: 'INVALID_JSON', message: 'Gói tin JSON không hợp lệ' },
      });
      return;
    }
    if (!parsed || typeof parsed.event !== 'string') return;

    try {
      switch (parsed.event) {
        case 'stream:subscribe_grid': {
          const result = await this.scrcpy_stream_service.subscribe_grid(
            ctx.client_id,
            (parsed.data ?? {}) as SubscribeGridPayload,
            ctx.send_binary,
          );
          this.send_json(ctx.ws, {
            event: 'stream:subscribed_grid',
            data: result,
          });
          return;
        }
        case 'stream:unsubscribe_grid': {
          const payload = (parsed.data ?? {}) as UnsubscribeGridPayload;
          const removed = this.scrcpy_stream_service.unsubscribe_grid(
            ctx.client_id,
            payload.device_ids ?? [],
          );
          this.send_json(ctx.ws, {
            event: 'stream:unsubscribed_grid',
            data: { removed },
          });
          return;
        }
        case 'stream:subscribe_focus': {
          const result = await this.scrcpy_stream_service.subscribe_focus(
            ctx.client_id,
            (parsed.data ?? {}) as SubscribeFocusPayload,
            ctx.send_binary,
          );
          this.send_json(ctx.ws, {
            event: 'stream:subscribed_focus',
            data: result,
          });
          return;
        }
        case 'stream:unsubscribe_focus': {
          const payload = (parsed.data ?? {}) as UnsubscribeFocusPayload;
          const removed = this.scrcpy_stream_service.unsubscribe_focus(
            ctx.client_id,
            payload.master_device_id,
          );
          this.send_json(ctx.ws, {
            event: 'stream:unsubscribed_focus',
            data: { removed },
          });
          return;
        }
        case 'stream:warm_slaves': {
          const payload = (parsed.data ?? {}) as WarmSlavesPayload;
          const warming = this.scrcpy_stream_service.warm_slaves(
            ctx.client_id,
            payload.slave_device_ids ?? [],
          );
          this.send_json(ctx.ws, {
            event: 'stream:warming_slaves',
            data: { warming },
          });
          return;
        }
        case 'stream:hover_predict': {
          await this.scrcpy_stream_service.hover_predict_focus(
            (parsed.data ?? {}) as HoverPredictPayload,
          );
          return;
        }
        case 'control:input': {
          if (!ctx.ticket.permissions.includes('streams.write')) {
            this.send_json(ctx.ws, {
              event: 'stream:error',
              data: {
                code: 'FORBIDDEN',
                message: 'Tài khoản không có quyền điều khiển thiết bị (streams.write)',
              },
            });
            return;
          }
          const summary =
            await this.device_commands_service.dispatch_synchronized_input(
              ctx.client_id,
              (parsed.data ?? {}) as ControlInputPayload,
            );
          this.send_json(ctx.ws, {
            event: 'control:ack',
            data: summary,
          });
          return;
        }
      }
    } catch (err: unknown) {
      const msg =
        err instanceof HttpException
          ? err.message
          : 'Không thể xử lý yêu cầu điều khiển trên thiết bị';
      this.send_json(ctx.ws, {
        event: 'stream:error',
        data: { code: 'CONTROL_INPUT_ERROR', message: msg },
      });
    }
  }

  private send_json<T>(ws: WebSocket, msg: WsOutgoingMessage<T>): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }
}
