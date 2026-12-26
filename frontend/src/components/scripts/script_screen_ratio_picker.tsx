'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Crosshair, Smartphone } from 'lucide-react';
import { use_grid_stream_socket } from '@/hooks/use_grid_stream_socket';
import { compute_contained_canvas_ratio } from '@/lib/canvas_pointer_ratio';
import { cn } from '@/lib/cn';
import type { ScriptStepFormItem } from '@/types/automation';
import type { DeviceLookupItem } from '@/types/devices';
import type { DecodedBinaryStreamFrame } from '@/types/streams';

function round_ratio(val: number): number {
  return Math.min(1, Math.max(0, Math.round(val * 10000) / 10000));
}

export function ScriptScreenRatioPicker({
  online_devices,
  active_step,
  on_pick_coordinates,
}: {
  online_devices: DeviceLookupItem[];
  active_step: ScriptStepFormItem | null;
  on_pick_coordinates: (patch: Partial<ScriptStepFormItem>) => void;
}) {
  const [sample_device_id, set_sample_device_id] = useState<string>(
    online_devices[0]?._id ?? '',
  );
  const [has_live_frame, set_has_live_frame] = useState(false);

  const canvas_ref = useRef<HTMLCanvasElement | null>(null);
  const box_ref = useRef<HTMLDivElement | null>(null);
  const drag_start_ref = useRef<{ x_ratio: number; y_ratio: number } | null>(null);

  const noop_status = useCallback(() => undefined, []);
  const { register_canvas_sink } = use_grid_stream_socket({
    visible_device_ids: sample_device_id ? [sample_device_id] : [],
    fps: 3,
    max_size: 420,
    is_paused: !sample_device_id,
    on_device_status_changed: noop_status,
  });

  useEffect(() => {
    set_has_live_frame(false);
    if (!sample_device_id) return;
    let mounted = true;
    let busy = false;

    const on_frame = (frame: DecodedBinaryStreamFrame) => {
      if (!mounted || busy || !canvas_ref.current) return;
      busy = true;
      const copy = frame.frame_bytes.slice();
      const blob = new Blob([copy.buffer], { type: frame.mime_type });
      void createImageBitmap(blob)
        .then((bmp) => {
          try {
            const cvs = canvas_ref.current;
            if (!mounted || !cvs) return;
            if (cvs.width !== bmp.width || cvs.height !== bmp.height) {
              cvs.width = bmp.width;
              cvs.height = bmp.height;
            }
            const ctx = cvs.getContext('2d', { alpha: false });
            if (ctx) ctx.drawImage(bmp, 0, 0);
            set_has_live_frame(true);
          } finally {
            bmp.close();
          }
        })
        .catch(() => undefined)
        .finally(() => {
          busy = false;
        });
    };

    register_canvas_sink(sample_device_id, on_frame, 'script_picker');
    return () => {
      mounted = false;
      register_canvas_sink(sample_device_id, null, 'script_picker');
    };
  }, [sample_device_id, register_canvas_sink]);

  const selected_dev = online_devices.find((d) => d._id === sample_device_id);
  const w_px = selected_dev?.screen_width || 1080;
  const h_px = selected_dev?.screen_height || 2220;

  const is_tap = active_step?.action_type === 'tap_ratio';
  const is_swipe = active_step?.action_type === 'swipe_ratio';
  const can_pick = is_tap || is_swipe;

  const resolve_point = (client_x: number, client_y: number) => {
    if (has_live_frame && canvas_ref.current && canvas_ref.current.width > 0) {
      return compute_contained_canvas_ratio(client_x, client_y, canvas_ref.current);
    }
    const box = box_ref.current;
    if (!box) return null;
    const rect = box.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x_ratio: round_ratio((client_x - rect.left) / rect.width),
      y_ratio: round_ratio((client_y - rect.top) / rect.height),
    };
  };

  const handle_pointer_down = (evt: ReactPointerEvent<HTMLDivElement>) => {
    if (!can_pick || evt.button !== 0) return;
    evt.currentTarget.setPointerCapture(evt.pointerId);
    const pt = resolve_point(evt.clientX, evt.clientY);
    if (!pt) return;

    if (is_tap) {
      on_pick_coordinates({ x_ratio: pt.x_ratio, y_ratio: pt.y_ratio });
      return;
    }
    drag_start_ref.current = pt;
    on_pick_coordinates({
      x_ratio: pt.x_ratio,
      y_ratio: pt.y_ratio,
      end_x_ratio: pt.x_ratio,
      end_y_ratio: pt.y_ratio,
    });
  };

  const handle_pointer_move = (evt: ReactPointerEvent<HTMLDivElement>) => {
    if (!is_swipe || !drag_start_ref.current) return;
    const pt = resolve_point(evt.clientX, evt.clientY);
    if (!pt) return;
    on_pick_coordinates({ end_x_ratio: pt.x_ratio, end_y_ratio: pt.y_ratio });
  };

  const handle_pointer_up = (evt: ReactPointerEvent<HTMLDivElement>) => {
    if (!is_swipe || !drag_start_ref.current) return;
    const pt = resolve_point(evt.clientX, evt.clientY);
    drag_start_ref.current = null;
    if (pt) {
      on_pick_coordinates({ end_x_ratio: pt.x_ratio, end_y_ratio: pt.y_ratio });
    }
  };

  const sx = (active_step?.x_ratio ?? 0.5) * 100;
  const sy = (active_step?.y_ratio ?? 0.5) * 100;
  const ex = (active_step?.end_x_ratio ?? 0.5) * 100;
  const ey = (active_step?.end_y_ratio ?? 0.25) * 100;

  return (
    <div className="flex w-full shrink-0 flex-col gap-2.5 rounded-2xl border border-surface-border bg-surface-card p-3.5 xl:sticky xl:top-4 xl:w-[310px]">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
          <Crosshair className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>Màn hình Mẫu chấm Tọa độ</span>
        </span>
        <span className="text-[11px] font-mono text-secondary">
          {w_px}×{h_px}
        </span>
      </div>

      <select
        value={sample_device_id}
        onChange={(e) => set_sample_device_id(e.target.value)}
        className="w-full rounded-lg border border-surface-border bg-surface px-2.5 py-1.5 text-xs text-white outline-none focus:border-primary"
      >
        <option value="">Khung lưới tỷ lệ chuẩn (Offline Mock)</option>
        {online_devices.map((dev) => (
          <option key={dev._id} value={dev._id}>
            {dev.slot_number !== null ? `#${String(dev.slot_number).padStart(2, '0')} ` : ''}
            {dev.name} ({dev.screen_width}×{dev.screen_height})
          </option>
        ))}
      </select>

      <div
        ref={box_ref}
        onPointerDown={handle_pointer_down}
        onPointerMove={handle_pointer_move}
        onPointerUp={handle_pointer_up}
        style={{ aspectRatio: `${w_px} / ${h_px}` }}
        className={cn(
          'relative mx-auto w-full max-w-[260px] select-none overflow-hidden rounded-[20px] border-2 bg-slate-950',
          can_pick
            ? 'cursor-crosshair border-emerald-400 shadow-lg shadow-emerald-500/15'
            : 'border-surface-border',
        )}
      >
        <canvas
          ref={canvas_ref}
          className={cn(
            'h-full w-full object-contain',
            has_live_frame && sample_device_id ? 'opacity-100' : 'opacity-0',
          )}
        />

        {(!has_live_frame || !sample_device_id) && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:20px_20px] p-4 text-center">
            <Smartphone className="h-8 w-8 shrink-0 text-slate-600" />
            <span className="text-[11px] text-secondary">
              {can_pick
                ? 'Click hoặc kéo trực tiếp trên lưới tỷ lệ này để chấm tọa độ [0..1]'
                : 'Chọn bước Chạm tỷ lệ hoặc Vuốt tỷ lệ để chấm tọa độ'}
            </span>
          </div>
        )}

        {can_pick && (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            {is_swipe && (
              <line
                x1={sx}
                y1={sy}
                x2={ex}
                y2={ey}
                stroke="#34d399"
                strokeWidth="1.2"
                strokeDasharray="2.5 1.5"
              />
            )}
            <circle cx={sx} cy={sy} r="2.2" fill="#10b981" stroke="#ffffff" strokeWidth="0.6" />
            {is_swipe && (
              <circle cx={ex} cy={ey} r="2.2" fill="#22d3ee" stroke="#ffffff" strokeWidth="0.6" />
            )}
          </svg>
        )}
      </div>

      <p className="text-center text-[11px] text-secondary">
        {is_tap
          ? `Điểm chạm: (${active_step?.x_ratio ?? 0.5}, ${active_step?.y_ratio ?? 0.5})`
          : is_swipe
            ? `Vector vuốt: (${active_step?.x_ratio ?? 0.5}, ${active_step?.y_ratio ?? 0.78}) ➔ (${active_step?.end_x_ratio ?? 0.5}, ${active_step?.end_y_ratio ?? 0.25})`
            : 'Tọa độ tỷ lệ [0..1] tự co giãn chính xác cho cả S8 (2220p) & Note 10 Lite (2400p)'}
      </p>
    </div>
  );
}
