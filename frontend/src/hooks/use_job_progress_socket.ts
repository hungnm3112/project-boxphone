'use client';

import { useEffect, useRef, useState } from 'react';
import { issue_stream_ticket_action } from '@/lib/actions/streams_actions';
import { resolve_stream_ws_url } from '@/lib/stream_binary_decoder';
import type { RealtimeJobProgressPatch } from '@/types/execution';

/**
 * Subscribes to `/ws/streams` JSON notifications (`job:progress_updated`)
 * so `/execution-jobs` and `/execution-jobs/[id]` reflect real-time step/device progress.
 */
export function use_job_progress_socket(
  on_job_progress: (patch: RealtimeJobProgressPatch) => void,
) {
  const [is_ws_connected, set_is_ws_connected] = useState(false);
  const cb_ref = useRef(on_job_progress);
  cb_ref.current = on_job_progress;

  useEffect(() => {
    let cancelled = false;
    let active_ws: WebSocket | null = null;
    let retry_timer: ReturnType<typeof setTimeout> | null = null;

    const connect = async () => {
      if (cancelled) return;
      const ticket_res = await issue_stream_ticket_action();
      if (cancelled) return;
      if (!ticket_res.success) {
        retry_timer = setTimeout(() => void connect(), 4000);
        return;
      }

      const ws = new WebSocket(
        resolve_stream_ws_url(
          ticket_res.data.ws_path,
          ticket_res.data.stream_ticket,
        ),
      );
      active_ws = ws;

      ws.onopen = () => {
        if (!cancelled) set_is_ws_connected(true);
      };

      ws.onmessage = (evt: MessageEvent) => {
        if (typeof evt.data !== 'string') return;
        try {
          const parsed = JSON.parse(evt.data) as {
            event?: string;
            data?: RealtimeJobProgressPatch;
          };
          if (parsed.event === 'job:progress_updated' && parsed.data) {
            cb_ref.current(parsed.data);
          }
        } catch {
          // Bỏ qua gói không phải JSON
        }
      };

      ws.onclose = () => {
        set_is_ws_connected(false);
        if (!cancelled) {
          retry_timer = setTimeout(() => void connect(), 3000);
        }
      };
    };

    void connect();

    return () => {
      cancelled = true;
      if (retry_timer) clearTimeout(retry_timer);
      if (active_ws) active_ws.close();
    };
  }, []);

  return { is_ws_connected };
}
