'use client';

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { ArrowLeft, CircleDot, Layers, Loader2 } from 'lucide-react';
import { compute_contained_canvas_ratio } from '@/lib/canvas_pointer_ratio';
import { cn } from '@/lib/cn';
import type { DeviceItem } from '@/types/devices';
import type {
  DecodedBinaryStreamFrame,
  DeviceCanvasFrameHandler,
  WsControlInputPayload,
} from '@/types/streams';

interface DragPreviewState {
  start_x: number;
  start_y: number;
  curr_x: number;
  curr_y: number;
  down_at: number;
}

export function FocusMasterStage({
  master_device,
  slave_ids,
  register_canvas_sink,
  on_dispatch_input,
}: {
  master_device: DeviceItem;
  slave_ids: string[];
  register_canvas_sink: (
    device_id: string,
    handler: DeviceCanvasFrameHandler | null,
    sink_key?: string,
  ) => void;
  on_dispatch_input: (payload: WsControlInputPayload) => void;
}) {
  const canvas_ref = useRef<HTMLCanvasElement | null>(null);
  const decoding_ref = useRef(false);
  const mounted_ref = useRef(true);
  const has_frame_ref = useRef(false);
  const drag_ref = useRef<DragPreviewState | null>(null);

  const [has_frame, set_has_frame] = useState(false);
  const [frame_dims, set_frame_dims] = useState<{ w: number; h: number }>({
    w: master_device.screen_width || 1080,
    h: master_device.screen_height || 2220,
  });
  const [touch_ripple, set_touch_ripple] = useState<{
    x_pct: number;
    y_pct: number;
  } | null>(null);

  useEffect(() => {
    mounted_ref.current = true;
    has_frame_ref.current = false;
    set_has_frame(false);
    const canvas_el = canvas_ref.current;

    const handle_frame: DeviceCanvasFrameHandler = (
      frame: DecodedBinaryStreamFrame,
    ) => {
      if (decoding_ref.current || !mounted_ref.current) return;
      if (!canvas_ref.current) return;

      decoding_ref.current = true;
      const copy = frame.frame_bytes.slice();
      const blob = new Blob([copy.buffer], { type: frame.mime_type });

      void createImageBitmap(blob)
        .then((bitmap) => {
          try {
            const cvs = canvas_ref.current;
            if (!mounted_ref.current || !cvs) return;
            if (cvs.width !== bitmap.width || cvs.height !== bitmap.height) {
              cvs.width = bitmap.width;
              cvs.height = bitmap.height;
              set_frame_dims({ w: bitmap.width, h: bitmap.height });
            }
            const ctx = cvs.getContext('2d', { alpha: false });
            if (ctx) ctx.drawImage(bitmap, 0, 0);
            if (!has_frame_ref.current) {
              has_frame_ref.current = true;
              set_has_frame(true);
            }
          } finally {
            bitmap.close();
          }
        })
        .catch(() => {
          // Bỏ qua frame lỗi đơn lẻ
        })
        .finally(() => {
          decoding_ref.current = false;
        });
    };

    register_canvas_sink(master_device._id, handle_frame, 'focus');

    return () => {
      mounted_ref.current = false;
      register_canvas_sink(master_device._id, null, 'focus');
      if (canvas_el) {
        canvas_el.width = 0;
        canvas_el.height = 0;
      }
    };
  }, [master_device._id, register_canvas_sink]);

  const handle_pointer_down = (evt: ReactPointerEvent<HTMLCanvasElement>) => {
    if (evt.button !== 0 || !canvas_ref.current) return;
    evt.currentTarget.setPointerCapture(evt.pointerId);
    const pt = compute_contained_canvas_ratio(
      evt.clientX,
      evt.clientY,
      canvas_ref.current,
    );
    if (!pt) return;
    drag_ref.current = {
      start_x: pt.x_ratio,
      start_y: pt.y_ratio,
      curr_x: pt.x_ratio,
      curr_y: pt.y_ratio,
      down_at: performance.now(),
    };
    set_touch_ripple({ x_pct: pt.x_ratio * 100, y_pct: pt.y_ratio * 100 });
  };

  const handle_pointer_move = (evt: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drag_ref.current || !canvas_ref.current) return;
    const pt = compute_contained_canvas_ratio(
      evt.clientX,
      evt.clientY,
      canvas_ref.current,
    );
    if (!pt) return;
    drag_ref.current.curr_x = pt.x_ratio;
    drag_ref.current.curr_y = pt.y_ratio;
    set_touch_ripple({ x_pct: pt.x_ratio * 100, y_pct: pt.y_ratio * 100 });
  };

  const handle_pointer_up = (evt: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = drag_ref.current;
    drag_ref.current = null;
    setTimeout(() => set_touch_ripple(null), 180);
    if (!drag || !canvas_ref.current) return;

    const pt =
      compute_contained_canvas_ratio(
        evt.clientX,
        evt.clientY,
        canvas_ref.current,
      ) ?? { x_ratio: drag.curr_x, y_ratio: drag.curr_y };

    const dist = Math.hypot(
      pt.x_ratio - drag.start_x,
      pt.y_ratio - drag.start_y,
    );
    const dt = Math.round(performance.now() - drag.down_at);

    if (dist < 0.015 && dt < 320) {
      on_dispatch_input({
        master_device_id: master_device._id,
        slave_device_ids: slave_ids,
        action_type: 'tap',
        x_ratio: pt.x_ratio,
        y_ratio: pt.y_ratio,
      });
    } else {
      on_dispatch_input({
        master_device_id: master_device._id,
        slave_device_ids: slave_ids,
        action_type: 'swipe',
        x_ratio: drag.start_x,
        y_ratio: drag.start_y,
        end_x_ratio: pt.x_ratio,
        end_y_ratio: pt.y_ratio,
        duration_ms: Math.min(1500, Math.max(120, dt)),
      });
    }
  };

  const send_nav_key = (key_code: number) => {
    on_dispatch_input({
      master_device_id: master_device._id,
      slave_device_ids: slave_ids,
      action_type: 'key_event',
      key_code,
    });
  };

  return (
    <div className="flex flex-col items-center justify-between rounded-xl border border-surface-border bg-slate-950 p-3">
      <div className="mb-2 flex w-full items-center justify-between text-[11px] text-secondary">
        <span>
          Luồng Master: <strong className="text-white">{frame_dims.w}x{frame_dims.h}</strong>
        </span>
        <span>
          Màn gốc: {master_device.screen_width}x{master_device.screen_height}
        </span>
      </div>

      {/* Khung cảm ứng tỷ lệ chuẩn từng máy */}
      <div
        className="relative flex max-h-[66vh] w-full max-w-[330px] items-center justify-center overflow-hidden rounded-xl border border-surface-border bg-black shadow-inner"
        style={{
          aspectRatio: `${master_device.screen_width || 1080} / ${master_device.screen_height || 2220}`,
        }}
      >
        <canvas
          ref={canvas_ref}
          onPointerDown={handle_pointer_down}
          onPointerMove={handle_pointer_move}
          onPointerUp={handle_pointer_up}
          onPointerCancel={() => {
            drag_ref.current = null;
            set_touch_ripple(null);
          }}
          className={cn(
            'h-full w-full cursor-crosshair touch-none select-none object-contain',
            has_frame ? 'opacity-100' : 'opacity-20',
          )}
        />

        {touch_ripple && (
          <span
            className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-indigo-400 bg-primary/35"
            style={{
              left: `${touch_ripple.x_pct}%`,
              top: `${touch_ripple.y_pct}%`,
            }}
          />
        )}

        {!has_frame && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-center">
            <Loader2 className="h-6 w-6 shrink-0 animate-spin text-primary" />
            <span className="text-xs text-secondary">
              Đang nâng luồng Focus 1080p...
            </span>
          </div>
        )}
      </div>

      {/* Cụm 3 phím điều hướng vật lý chuẩn Samsung Android */}
      <div className="mt-3 grid w-full max-w-[330px] grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => send_nav_key(187)}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-surface-border bg-surface py-2 text-xs font-medium text-slate-200 transition hover:border-primary hover:text-white"
        >
          <Layers className="h-3.5 w-3.5 shrink-0" />
          <span>Đa nhiệm</span>
        </button>
        <button
          type="button"
          onClick={() => send_nav_key(3)}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-surface-border bg-surface py-2 text-xs font-semibold text-white transition hover:border-primary hover:bg-primary/20"
        >
          <CircleDot className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span>Home</span>
        </button>
        <button
          type="button"
          onClick={() => send_nav_key(4)}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-surface-border bg-surface py-2 text-xs font-medium text-slate-200 transition hover:border-primary hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          <span>Quay lại</span>
        </button>
      </div>
    </div>
  );
}
