'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { issue_stream_ticket_action } from '@/lib/actions/streams_actions';
import { is_h264_webcodecs_supported } from '@/lib/h264_webcodecs_player';
import {
  decode_binary_stream_frame,
  resolve_stream_ws_url,
} from '@/lib/stream_binary_decoder';
import type {
  DeviceCanvasFrameHandler, GridFpsOption, RealtimeDeviceStatusPatch,
  StreamBandwidthStats, WsControlInputPayload, WsStreamConnectionState,
} from '@/types/streams';

interface WsServerEnvelope { event: string; data?: unknown; }

export function use_grid_stream_socket({
  visible_device_ids, fps, max_size = 480, is_paused, on_device_status_changed,
}: {
  visible_device_ids: string[]; fps: GridFpsOption; max_size?: number;
  is_paused: boolean; on_device_status_changed: (patch: RealtimeDeviceStatusPatch) => void;
}) {
  const [conn_state, set_conn_state] = useState<WsStreamConnectionState>('idle');
  const [error_hint, set_error_hint] = useState<string | null>(null);
  const [stats, set_stats] = useState<StreamBandwidthStats>({ frames_per_sec: 0, kilobytes_per_sec: 0, subscribed_count: 0 });
  const sinks_ref = useRef<Map<string, Map<string, DeviceCanvasFrameHandler>>>(new Map());
  const ws_ref = useRef<WebSocket | null>(null);
  const subscribed_set_ref = useRef<Set<string>>(new Set());
  const active_focus_id_ref = useRef<string | null>(null);
  const focus_opts_ref = useRef({ fps: 30, max_size: 1120, bitrate: 2_800_000 });
  const applied_fps_ref = useRef<number>(fps);
  const visible_ids_ref = useRef<string[]>(visible_device_ids);
  const fps_ref = useRef<GridFpsOption>(fps);
  const status_cb_ref = useRef(on_device_status_changed);
  const frames_acc_ref = useRef(0);
  const bytes_acc_ref = useRef(0);

  visible_ids_ref.current = visible_device_ids;
  fps_ref.current = fps;
  status_cb_ref.current = on_device_status_changed;

  const register_canvas_sink = useCallback(
    (device_id: string, handler: DeviceCanvasFrameHandler | null, sink_key = 'grid') => {
      if (handler) {
        let map = sinks_ref.current.get(device_id);
        if (!map) { map = new Map(); sinks_ref.current.set(device_id, map); }
        map.set(sink_key, handler);
      } else {
        const map = sinks_ref.current.get(device_id);
        if (map) { map.delete(sink_key); if (map.size === 0) sinks_ref.current.delete(device_id); }
      }
    },
    [],
  );

  const send_ws_json = useCallback((event: string, data: unknown): boolean => {
    const ws = ws_ref.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({ event, data }));
    return true;
  }, []);

  const subscribe_focus_stream = useCallback(
    (
      master_device_id: string,
      slave_device_ids: string[] = [],
      focus_fps = 30,
      focus_max_size = 1120,
      force_fresh = false,
      focus_bitrate = 2_800_000,
    ) => {
      active_focus_id_ref.current = master_device_id;
      focus_opts_ref.current = { fps: focus_fps, max_size: focus_max_size, bitrate: focus_bitrate };
      send_ws_json('stream:subscribe_focus', {
        master_device_id,
        slave_device_ids,
        fps: focus_fps,
        max_size: focus_max_size,
        bitrate: focus_bitrate,
        force_fresh,
        prefer_jpeg: !is_h264_webcodecs_supported(),
      });
    },
    [send_ws_json],
  );

  const unsubscribe_focus_stream = useCallback(
    (master_device_id?: string) => {
      active_focus_id_ref.current = null;
      send_ws_json('stream:unsubscribe_focus', { master_device_id });
    },
    [send_ws_json],
  );

  const warm_focus_slaves = useCallback(
    (slave_device_ids: string[]) => {
      if (slave_device_ids.length === 0) return;
      send_ws_json('stream:warm_slaves', { slave_device_ids });
    },
    [send_ws_json],
  );

  const hover_predict_stream = useCallback(
    (device_id: string | null) => {
      const fo = focus_opts_ref.current;
      send_ws_json('stream:hover_predict', { device_id, fps: fo.fps, max_size: fo.max_size, bitrate: fo.bitrate });
    },
    [send_ws_json],
  );

  const send_control_input = useCallback((payload: WsControlInputPayload): boolean => send_ws_json('control:input', payload), [send_ws_json]);

  const sync_subscriptions = useCallback(
    (ws: WebSocket, next_ids: string[], next_fps: GridFpsOption, force_all: boolean) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      const next_set = new Set(next_ids);
      const prev_set = subscribed_set_ref.current;

      const to_unsub = Array.from(prev_set).filter((id) => !next_set.has(id));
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

      if (force_all && active_focus_id_ref.current) {
        const fo = focus_opts_ref.current;
        ws.send(
          JSON.stringify({
            event: 'stream:subscribe_focus',
            data: {
              master_device_id: active_focus_id_ref.current,
              fps: fo.fps,
              max_size: fo.max_size,
              bitrate: fo.bitrate,
              force_fresh: true,
              prefer_jpeg: !is_h264_webcodecs_supported(),
            },
          }),
        );
      }
    },
    [max_size],
  );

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
            const sink_map = sinks_ref.current.get(decoded.device_id);
            if (sink_map) {
              for (const fn of sink_map.values()) fn(decoded);
            }
          }
          return;
        }
        if (typeof evt.data === 'string') {
          try {
            const msg = JSON.parse(evt.data) as WsServerEnvelope;
            if (msg.event === 'device:status_changed' && msg.data) {
              status_cb_ref.current(msg.data as RealtimeDeviceStatusPatch);
            } else if (msg.event === 'device:clipboard' && msg.data) {
              const clip = msg.data as { device_id?: string; text?: string };
              if (clip.text && typeof navigator !== 'undefined' && navigator.clipboard) {
                void navigator.clipboard.writeText(clip.text).catch(() => undefined);
              }
            }
          } catch {
            // Bỏ qua gói JSON không hợp lệ
          }
        }
      };

      ws.onclose = () => {
        if (ws_ref.current === ws) { ws_ref.current = null; subscribed_set_ref.current.clear(); }
        if (!cancelled) { set_conn_state('reconnecting'); reconnect_timer = setTimeout(() => void connect(true), 2500); }
      };
      ws.onerror = () => set_error_hint('Mất kết nối WebSocket, đang tự động thử lại...');
    };

    void connect(false);

    return () => {
      cancelled = true;
      if (reconnect_timer) clearTimeout(reconnect_timer);
      subscribed_set_ref.current.clear();
      if (active_ws) active_ws.close();
      ws_ref.current = null;
    };
  }, [is_paused, sync_subscriptions]);

  const ids_key = visible_device_ids.join(',');
  useEffect(() => {
    const ws = ws_ref.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || is_paused) return;
    sync_subscriptions(ws, visible_ids_ref.current, fps, false);
  }, [ids_key, fps, is_paused, sync_subscriptions]);

  return {
    conn_state,
    error_hint,
    stats,
    register_canvas_sink,
    subscribe_focus_stream,
    unsubscribe_focus_stream,
    warm_focus_slaves,
    hover_predict_stream,
    send_control_input,
  };
}
