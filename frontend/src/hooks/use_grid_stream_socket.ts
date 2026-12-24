'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { issue_stream_ticket_action } from '@/lib/actions/streams_actions';
import {
  decode_binary_stream_frame,
  resolve_stream_ws_url,
} from '@/lib/stream_binary_decoder';
import type {
  DeviceCanvasFrameHandler,
  GridFpsOption,
  RealtimeDeviceStatusPatch,
  StreamBandwidthStats,
  WsStreamConnectionState,
} from '@/types/streams';

interface WsServerEnvelope {
  event: string;
  data?: unknown;
}

export function use_grid_stream_socket({
  visible_device_ids,
  fps,
  max_size = 320,
  is_paused,
  on_device_status_changed,
}: {
  visible_device_ids: string[];
  fps: GridFpsOption;
  max_size?: number;
  is_paused: boolean;
  on_device_status_changed: (patch: RealtimeDeviceStatusPatch) => void;
}) {
  const [conn_state, set_conn_state] = useState<WsStreamConnectionState>('idle');
  const [error_hint, set_error_hint] = useState<string | null>(null);
  const [stats, set_stats] = useState<StreamBandwidthStats>({
    frames_per_sec: 0,
    kilobytes_per_sec: 0,
    subscribed_count: 0,
  });

  const sinks_ref = useRef<Map<string, DeviceCanvasFrameHandler>>(new Map());
  const ws_ref = useRef<WebSocket | null>(null);
  const subscribed_set_ref = useRef<Set<string>>(new Set());
  const applied_fps_ref = useRef<number>(fps);
  const visible_ids_ref = useRef<string[]>(visible_device_ids);
  const fps_ref = useRef<GridFpsOption>(fps);
  const status_cb_ref = useRef(on_device_status_changed);
  const frames_acc_ref = useRef(0);
  const bytes_acc_ref = useRef(0);
  const reconnect_nonce_state = useState(0);
  const reconnect_nonce = reconnect_nonce_state[0];
  const set_reconnect_nonce = reconnect_nonce_state[1];

  visible_ids_ref.current = visible_device_ids;
  fps_ref.current = fps;
  status_cb_ref.current = on_device_status_changed;

  const register_canvas_sink = useCallback(
    (device_id: string, handler: DeviceCanvasFrameHandler | null) => {
      if (handler) {
        sinks_ref.current.set(device_id, handler);
      } else {
        sinks_ref.current.delete(device_id);
      }
    },
    [],
  );

  const sync_subscriptions = useCallback(
    (ws: WebSocket, next_ids: string[], next_fps: GridFpsOption, force_all: boolean) => {
      if (ws.readyState !== WebSocket.OPEN) return;

      const next_set = new Set(next_ids);
      const prev_set = subscribed_set_ref.current;

      const to_unsub: string[] = [];
      for (const old_id of prev_set) {
        if (!next_set.has(old_id)) {
          to_unsub.push(old_id);
        }
      }
      if (to_unsub.length > 0) {
        ws.send(
          JSON.stringify({
            event: 'stream:unsubscribe_grid',
            data: { device_ids: to_unsub },
          }),
        );
      }

      const fps_changed = applied_fps_ref.current !== next_fps;
      const to_sub =
        force_all || fps_changed
          ? next_ids
          : next_ids.filter((id) => !prev_set.has(id));

      if (to_sub.length > 0) {
        ws.send(
          JSON.stringify({
            event: 'stream:subscribe_grid',
            data: { device_ids: to_sub, fps: next_fps, max_size },
          }),
        );
      }

      subscribed_set_ref.current = next_set;
      applied_fps_ref.current = next_fps;
    },
    [max_size],
  );

  // Bộ đếm FPS & Băng thông LAN cập nhật đúng 1 lần/giây (không gây re-render theo từng frame)
  useEffect(() => {
    const timer = setInterval(() => {
      const f = frames_acc_ref.current;
      const b = bytes_acc_ref.current;
      frames_acc_ref.current = 0;
      bytes_acc_ref.current = 0;
      set_stats({
        frames_per_sec: f,
        kilobytes_per_sec: Math.round((b / 1024) * 10) / 10,
        subscribed_count: subscribed_set_ref.current.size,
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Quản lý kết nối WebSocket Binary với vé dùng 1 lần (One-time Stream Ticket)
  useEffect(() => {
    if (is_paused) {
      set_conn_state('paused');
      return;
    }

    let cancelled = false;
    let reconnect_timer: ReturnType<typeof setTimeout> | null = null;
    let active_ws: WebSocket | null = null;

    const connect = async (is_retry: boolean) => {
      if (cancelled) return;
      set_conn_state(is_retry ? 'reconnecting' : 'connecting');

      const ticket_res = await issue_stream_ticket_action();
      if (cancelled) return;

      if (!ticket_res.success) {
        set_conn_state('error');
        set_error_hint(ticket_res.message);
        reconnect_timer = setTimeout(() => void connect(true), 4000);
        return;
      }

      const ws_url = resolve_stream_ws_url(
        ticket_res.data.ws_path,
        ticket_res.data.stream_ticket,
      );
      const ws = new WebSocket(ws_url);
      ws.binaryType = 'arraybuffer';
      active_ws = ws;
      ws_ref.current = ws;
      subscribed_set_ref.current = new Set();

      ws.onopen = () => {
        if (cancelled) {
          ws.close();
          return;
        }
        set_conn_state('connected');
        set_error_hint(null);
        sync_subscriptions(ws, visible_ids_ref.current, fps_ref.current, true);
      };

      ws.onmessage = (evt: MessageEvent) => {
        if (evt.data instanceof ArrayBuffer) {
          frames_acc_ref.current += 1;
          bytes_acc_ref.current += evt.data.byteLength;
          const decoded = decode_binary_stream_frame(evt.data);
          if (decoded) {
            const sink = sinks_ref.current.get(decoded.device_id);
            if (sink) sink(decoded);
          }
          return;
        }

        if (typeof evt.data === 'string') {
          try {
            const msg = JSON.parse(evt.data) as WsServerEnvelope;
            if (msg.event === 'device:status_changed' && msg.data) {
              status_cb_ref.current(msg.data as RealtimeDeviceStatusPatch);
            }
          } catch {
            // Bỏ qua gói JSON không hợp lệ
          }
        }
      };

      ws.onclose = () => {
        if (ws_ref.current === ws) {
          ws_ref.current = null;
          subscribed_set_ref.current.clear();
        }
        if (!cancelled) {
          set_conn_state('reconnecting');
          reconnect_timer = setTimeout(() => void connect(true), 2500);
        }
      };

      ws.onerror = () => {
        set_error_hint('Mất kết nối luồng hình ảnh WebSocket, đang tự thử lại...');
      };
    };

    void connect(false);

    return () => {
      cancelled = true;
      if (reconnect_timer) clearTimeout(reconnect_timer);
      subscribed_set_ref.current.clear();
      if (active_ws) {
        if (active_ws.readyState === WebSocket.OPEN) {
          active_ws.close(1000, 'View unmounted or paused');
        } else {
          active_ws.close();
        }
      }
      ws_ref.current = null;
    };
  }, [is_paused, reconnect_nonce, sync_subscriptions]);

  // Đồng bộ diff subscribe / unsubscribe tức thì khi người dùng lọc nhóm, cuộn trang hoặc đổi FPS
  const ids_key = visible_device_ids.join(',');
  useEffect(() => {
    const ws = ws_ref.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || is_paused) return;
    sync_subscriptions(ws, visible_ids_ref.current, fps, false);
  }, [ids_key, fps, is_paused, sync_subscriptions]);

  const force_reconnect = useCallback(() => {
    set_reconnect_nonce((n) => n + 1);
  }, [set_reconnect_nonce]);

  return {
    conn_state,
    error_hint,
    stats,
    register_canvas_sink,
    force_reconnect,
  };
}
