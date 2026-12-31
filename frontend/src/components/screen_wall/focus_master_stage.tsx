'use client';

import {
  memo, useEffect, useRef, useState,
  type ClipboardEvent as ReactClipboardEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { ArrowLeft, Circle, Loader2, Menu, Smartphone, Sparkles, Zap } from 'lucide-react';
import {
  attach_canvas_wheel_scroll, compute_contained_canvas_ratio,
  map_pc_keyboard_to_android, seed_master_canvas_from_grid,
} from '@/lib/canvas_pointer_ratio';
import { cn } from '@/lib/cn';
import { create_dual_codec_frame_handler } from '@/lib/h264_webcodecs_player';
import type { DeviceItem } from '@/types/devices';
import type { DeviceCanvasFrameHandler, WsControlInputPayload } from '@/types/streams';

export const FocusMasterStage = memo(function FocusMasterStage({
  master_device, slave_ids, quality_mode = 'live_smooth', on_toggle_quality,
  register_canvas_sink, on_request_resync, on_dispatch_input,
}: {
  master_device: DeviceItem;
  slave_ids: string[];
  quality_mode?: 'live_smooth' | 'hd_sharp';
  on_toggle_quality?: () => void;
  register_canvas_sink: (device_id: string, handler: DeviceCanvasFrameHandler | null, sink_key?: string) => void;
  on_request_resync?: () => void;
  on_dispatch_input: (payload: WsControlInputPayload) => void;
}) {
  const canvas_ref = useRef<HTMLCanvasElement | null>(null);
  const has_frame_ref = useRef(false);
  const is_pressing_ref = useRef(false);
  const is_dragging_ref = useRef(false);
  const last_move_sent_ref = useRef(0);
  const down_pos_ref = useRef({ x_ratio: 0.5, y_ratio: 0.5 });
  const last_pos_ref = useRef({ x_ratio: 0.5, y_ratio: 0.5 });
  const sync_ctx_ref = useRef({ slave_ids, on_dispatch_input, on_request_resync });
  sync_ctx_ref.current = { slave_ids, on_dispatch_input, on_request_resync };

  const [has_frame, set_has_frame] = useState(false);
  const [touch_ripple, set_touch_ripple] = useState<{ x_pct: number; y_pct: number } | null>(null);

  useEffect(() => {
    const canvas_el = canvas_ref.current;
    const seeded = seed_master_canvas_from_grid(master_device._id, canvas_el);
    has_frame_ref.current = seeded;
    set_has_frame(seeded);
    const detach_wheel = attach_canvas_wheel_scroll(canvas_el, (swipe) => {
      sync_ctx_ref.current.on_dispatch_input({
        master_device_id: master_device._id,
        slave_device_ids: sync_ctx_ref.current.slave_ids,
        action_type: 'swipe',
        ...swipe,
      });
    });

    const renderer = create_dual_codec_frame_handler({
      get_canvas: () => canvas_ref.current,
      on_first_frame: () => {
        if (!has_frame_ref.current) {
          has_frame_ref.current = true;
          set_has_frame(true);
        }
      },
      on_request_resync: () => sync_ctx_ref.current.on_request_resync?.(),
    });

    register_canvas_sink(master_device._id, renderer.handle_frame, 'focus');

    return () => {
      detach_wheel();
      renderer.dispose();
      register_canvas_sink(master_device._id, null, 'focus');
      if (canvas_el) { canvas_el.width = 0; canvas_el.height = 0; }
    };
  }, [master_device._id, register_canvas_sink]);

  const handle_pointer_down = (evt: ReactPointerEvent<HTMLCanvasElement>) => {
    if (evt.button !== 0 || !canvas_ref.current) return;
    evt.currentTarget.focus();
    evt.currentTarget.setPointerCapture(evt.pointerId);
    const pt = compute_contained_canvas_ratio(evt.clientX, evt.clientY, canvas_ref.current);
    if (!pt) return;

    is_pressing_ref.current = true;
    is_dragging_ref.current = false;
    down_pos_ref.current = pt;
    last_pos_ref.current = pt;
    last_move_sent_ref.current = performance.now();
    set_touch_ripple({ x_pct: pt.x_ratio * 100, y_pct: pt.y_ratio * 100 });
    on_dispatch_input({ master_device_id: master_device._id, slave_device_ids: slave_ids, action_type: 'touch_down', x_ratio: pt.x_ratio, y_ratio: pt.y_ratio });
  };

  const handle_pointer_move = (evt: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!is_pressing_ref.current || !canvas_ref.current) return;
    const pt = compute_contained_canvas_ratio(evt.clientX, evt.clientY, canvas_ref.current);
    if (!pt) return;

    if (!is_dragging_ref.current) {
      if (Math.hypot(pt.x_ratio - down_pos_ref.current.x_ratio, pt.y_ratio - down_pos_ref.current.y_ratio) < 0.012) return;
      is_dragging_ref.current = true;
    }
    last_pos_ref.current = pt;
    set_touch_ripple({ x_pct: pt.x_ratio * 100, y_pct: pt.y_ratio * 100 });

    const now = performance.now();
    if (now - last_move_sent_ref.current >= 16) {
      last_move_sent_ref.current = now;
      on_dispatch_input({ master_device_id: master_device._id, slave_device_ids: slave_ids, action_type: 'touch_move', x_ratio: pt.x_ratio, y_ratio: pt.y_ratio });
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

  const send_nav_key = (key_code: number, meta_state = 0) => {
    on_dispatch_input({
      master_device_id: master_device._id,
      slave_device_ids: slave_ids,
      action_type: 'key_event',
      key_code,
      meta_state,
    });
  };

  const handle_canvas_keydown = (evt: ReactKeyboardEvent<HTMLCanvasElement>) => {
    const mapped = map_pc_keyboard_to_android(evt);
    if (!mapped) return;
    if (mapped.kind === 'paste') {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
        evt.preventDefault();
        void navigator.clipboard
          .readText()
          .then((txt) => {
            if (!txt) return;
            on_dispatch_input({
              master_device_id: master_device._id,
              slave_device_ids: slave_ids,
              action_type: 'paste_text',
              unicode_text: txt.slice(0, 2000),
            });
          })
          .catch(() => undefined);
      }
      return;
    }
    evt.preventDefault();
    if (mapped.kind === 'key') {
      send_nav_key(mapped.key_code, mapped.meta_state ?? 0);
    } else if (mapped.kind === 'copy' || mapped.kind === 'cut') {
      on_dispatch_input({
        master_device_id: master_device._id,
        slave_device_ids: slave_ids,
        action_type: mapped.kind === 'cut' ? 'cut_clipboard' : 'copy_clipboard',
      });
    } else if (mapped.kind === 'text') {
      on_dispatch_input({
        master_device_id: master_device._id,
        slave_device_ids: slave_ids,
        action_type: 'paste_text',
        unicode_text: mapped.text,
      });
    }
  };

  const handle_canvas_paste = (evt: ReactClipboardEvent<HTMLCanvasElement>) => {
    const pasted = evt.clipboardData?.getData('text');
    if (!pasted) return;
    evt.preventDefault();
    on_dispatch_input({
      master_device_id: master_device._id,
      slave_device_ids: slave_ids,
      action_type: 'paste_text',
      unicode_text: pasted.slice(0, 2000),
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
          tabIndex={0}
          onKeyDown={handle_canvas_keydown}
          onPaste={handle_canvas_paste}
          onPointerDown={handle_pointer_down}
          onPointerMove={handle_pointer_move}
          onPointerUp={finish_pointer_gesture}
          onPointerCancel={finish_pointer_gesture}
          className={cn(
            'h-full w-full cursor-pointer touch-none select-none object-contain outline-none active:cursor-grabbing',
            has_frame ? 'opacity-100' : 'opacity-20',
          )}
        />

        {on_toggle_quality && (
          <button
            type="button"
            onClick={on_toggle_quality}
            title={quality_mode === 'live_smooth' ? 'Đang ở chế độ Live Mượt (504p • 30fps • 2.8Mbps). Bấm để sang HD+ Siêu Nét' : 'Đang ở chế độ HD+ Siêu Nét (720p • 60fps • 5Mbps). Bấm để về Live Mượt 30fps'}
            className={cn(
              'absolute right-2 top-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold shadow-lg backdrop-blur transition',
              quality_mode === 'live_smooth'
                ? 'bg-emerald-600/90 text-white hover:bg-emerald-500'
                : 'bg-indigo-600/90 text-white hover:bg-indigo-500',
            )}
          >
            {quality_mode === 'live_smooth' ? <Zap className="h-3 w-3 shrink-0" /> : <Sparkles className="h-3 w-3 shrink-0" />}
            <span>{quality_mode === 'live_smooth' ? 'Live 30fps' : 'HD+ Nét'}</span>
          </button>
        )}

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
        <button type="button" onClick={() => send_nav_key(187)} className="inline-flex cursor-pointer items-center justify-center gap-1 py-1 text-[11px] font-medium text-slate-300 transition hover:text-white">
          <Menu className="h-3.5 w-3.5 shrink-0 rotate-90" />
          <span>Đa nhiệm</span>
        </button>
        <button type="button" onClick={() => send_nav_key(3)} className="inline-flex cursor-pointer items-center justify-center gap-1 py-1 text-[11px] font-medium text-slate-300 transition hover:text-white">
          <Circle className="h-3.5 w-3.5 shrink-0" />
          <span>Home</span>
        </button>
        <button type="button" onClick={() => send_nav_key(4)} className="inline-flex cursor-pointer items-center justify-center gap-1 py-1 text-[11px] font-medium text-slate-300 transition hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          <span>Back</span>
        </button>
      </div>
    </div>
  );
});
