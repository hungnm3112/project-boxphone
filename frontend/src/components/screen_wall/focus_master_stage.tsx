'use client';

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowLeft, Circle, Loader2, Menu, Smartphone } from 'lucide-react';
import { compute_contained_canvas_ratio } from '@/lib/canvas_pointer_ratio';
import { cn } from '@/lib/cn';
import { H264WebCodecsCanvasPlayer } from '@/lib/h264_webcodecs_player';
import {
  type DecodedBinaryStreamFrame, type DeviceCanvasFrameHandler,
  STREAM_CODEC_FLAGS, type WsControlInputPayload,
} from '@/types/streams';
import type { DeviceItem } from '@/types/devices';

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
  const decoding_jpeg_ref = useRef(false);
  const mounted_ref = useRef(true);
  const has_frame_ref = useRef(false);
  const is_pressing_ref = useRef(false);
  const is_dragging_ref = useRef(false);
  const last_move_sent_ref = useRef(0);
  const down_pos_ref = useRef({ x_ratio: 0.5, y_ratio: 0.5 });
  const last_pos_ref = useRef({ x_ratio: 0.5, y_ratio: 0.5 });
  const [has_frame, set_has_frame] = useState(false);
  const [touch_ripple, set_touch_ripple] = useState<{ x_pct: number; y_pct: number } | null>(null);

  useEffect(() => {
    mounted_ref.current = true;
    has_frame_ref.current = false;
    set_has_frame(false);
    const canvas_el = canvas_ref.current;

    const mark_ready = () => {
      if (!has_frame_ref.current && mounted_ref.current) {
        has_frame_ref.current = true;
        set_has_frame(true);
      }
    };

    const h264_player = new H264WebCodecsCanvasPlayer(
      () => canvas_ref.current,
      mark_ready,
    );

    const handle_frame: DeviceCanvasFrameHandler = (
      frame: DecodedBinaryStreamFrame,
    ) => {
      if (!mounted_ref.current || !canvas_ref.current) return;

      // Luồng phần cứng H.264 30-60 FPS qua WebCodecs VideoDecoder
      if (frame.codec_flag === STREAM_CODEC_FLAGS.H264) {
        h264_player.feed_annexb_packet(frame.frame_bytes);
        return;
      }

      // Chế độ dự phòng JPEG/PNG
      if (decoding_jpeg_ref.current) return;
      decoding_jpeg_ref.current = true;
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
            }
            const ctx = cvs.getContext('2d', { alpha: false });
            if (ctx) ctx.drawImage(bitmap, 0, 0);
            mark_ready();
          } finally {
            bitmap.close();
          }
        })
        .catch(() => undefined)
        .finally(() => {
          decoding_jpeg_ref.current = false;
        });
    };

    register_canvas_sink(master_device._id, handle_frame, 'focus');

    return () => {
      mounted_ref.current = false;
      h264_player.dispose();
      register_canvas_sink(master_device._id, null, 'focus');
      if (canvas_el) {
        canvas_el.width = 0;
        canvas_el.height = 0;
      }
    };
  }, [master_device._id, register_canvas_sink]);

  // Phát trực tiếp chuỗi sự kiện cảm ứng thời gian thực: touch_down -> touch_move (60Hz) -> touch_up
  const handle_pointer_down = (evt: ReactPointerEvent<HTMLCanvasElement>) => {
    if (evt.button !== 0 || !canvas_ref.current) return;
    evt.currentTarget.setPointerCapture(evt.pointerId);
    const pt = compute_contained_canvas_ratio(
      evt.clientX,
      evt.clientY,
      canvas_ref.current,
    );
    if (!pt) return;

    is_pressing_ref.current = true;
    is_dragging_ref.current = false;
    down_pos_ref.current = pt;
    last_pos_ref.current = pt;
    last_move_sent_ref.current = performance.now();
    set_touch_ripple({ x_pct: pt.x_ratio * 100, y_pct: pt.y_ratio * 100 });

    on_dispatch_input({
      master_device_id: master_device._id,
      slave_device_ids: slave_ids,
      action_type: 'touch_down',
      x_ratio: pt.x_ratio,
      y_ratio: pt.y_ratio,
    });
  };

  const handle_pointer_move = (evt: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!is_pressing_ref.current || !canvas_ref.current) return;
    const pt = compute_contained_canvas_ratio(
      evt.clientX,
      evt.clientY,
      canvas_ref.current,
    );
    if (!pt) return;

    if (!is_dragging_ref.current) {
      const dist = Math.hypot(
        pt.x_ratio - down_pos_ref.current.x_ratio,
        pt.y_ratio - down_pos_ref.current.y_ratio,
      );
      // Bỏ qua rung tay nhỏ (< 1.2% màn hình) để cú click nhanh luôn trúng chuẩn điểm chạm
      if (dist < 0.012) return;
      is_dragging_ref.current = true;
    }

    last_pos_ref.current = pt;
    set_touch_ripple({ x_pct: pt.x_ratio * 100, y_pct: pt.y_ratio * 100 });

    const now = performance.now();
    if (now - last_move_sent_ref.current >= 16) {
      last_move_sent_ref.current = now;
      on_dispatch_input({
        master_device_id: master_device._id,
        slave_device_ids: slave_ids,
        action_type: 'touch_move',
        x_ratio: pt.x_ratio,
        y_ratio: pt.y_ratio,
      });
    }
  };

  const finish_pointer_gesture = (evt: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!is_pressing_ref.current) return;
    is_pressing_ref.current = false;
    const was_dragging = is_dragging_ref.current;
    is_dragging_ref.current = false;
    setTimeout(() => set_touch_ripple(null), 120);

    const pt = was_dragging
      ? ((canvas_ref.current
          ? compute_contained_canvas_ratio(
              evt.clientX,
              evt.clientY,
              canvas_ref.current,
            )
          : null) ?? last_pos_ref.current)
      : down_pos_ref.current;

    on_dispatch_input({
      master_device_id: master_device._id,
      slave_device_ids: slave_ids,
      action_type: 'touch_up',
      x_ratio: pt.x_ratio,
      y_ratio: pt.y_ratio,
    });
  };

  const send_nav_key = (key_code: number) => {
    on_dispatch_input({
      master_device_id: master_device._id,
      slave_device_ids: slave_ids,
      action_type: 'key_event',
      key_code,
    });
  };

  const total_synced = 1 + slave_ids.length;

  return (
    <div className="flex w-[285px] shrink-0 flex-col overflow-hidden rounded-[22px] border-[3px] border-indigo-500 bg-black shadow-2xl shadow-indigo-500/20 sm:w-[308px]">
      <div
        className="relative w-full bg-black"
        style={{
          aspectRatio: `${master_device.screen_width || 1080} / ${master_device.screen_height || 2220}`,
        }}
      >
        <canvas
          ref={canvas_ref}
          onPointerDown={handle_pointer_down}
          onPointerMove={handle_pointer_move}
          onPointerUp={finish_pointer_gesture}
          onPointerCancel={finish_pointer_gesture}
          className={cn(
            'h-full w-full cursor-pointer touch-none select-none object-contain active:cursor-grabbing',
            has_frame ? 'opacity-100' : 'opacity-20',
          )}
        />

        <div
          title={`Đang điều khiển đồng bộ ${total_synced} máy (1 Master + ${slave_ids.length} Slave)`}
          className="pointer-events-none absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1 rounded-full bg-emerald-600/95 px-2.5 py-1 text-xs font-bold text-white shadow-lg"
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0" />
          <span>{total_synced}</span>
        </div>

        {touch_ripple && (
          <span
            className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-emerald-400 bg-emerald-400/30"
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
              Đang mở kênh H.264 60FPS...
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 border-t border-slate-800 bg-slate-950 py-1.5">
        <button
          type="button"
          onClick={() => send_nav_key(187)}
          className="inline-flex cursor-pointer items-center justify-center gap-1 py-1 text-[11px] font-medium text-slate-300 transition hover:text-white"
        >
          <Menu className="h-3.5 w-3.5 shrink-0 rotate-90" />
          <span>Đa nhiệm</span>
        </button>
        <button
          type="button"
          onClick={() => send_nav_key(3)}
          className="inline-flex cursor-pointer items-center justify-center gap-1 py-1 text-[11px] font-medium text-slate-300 transition hover:text-white"
        >
          <Circle className="h-3.5 w-3.5 shrink-0" />
          <span>Home</span>
        </button>
        <button
          type="button"
          onClick={() => send_nav_key(4)}
          className="inline-flex cursor-pointer items-center justify-center gap-1 py-1 text-[11px] font-medium text-slate-300 transition hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          <span>Back</span>
        </button>
      </div>
    </div>
  );
}
