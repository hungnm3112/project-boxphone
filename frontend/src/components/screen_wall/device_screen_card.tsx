'use client';

import { memo, useEffect, useRef, useState } from 'react';
import {
  Battery, CheckSquare, Loader2, MousePointerClick, PauseCircle, ShieldAlert, Square, WifiOff,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { get_group_dot_class } from '@/lib/group_colors';
import { create_dual_codec_frame_handler } from '@/lib/h264_webcodecs_player';
import type { DeviceItem } from '@/types/devices';
import type { DeviceCanvasFrameHandler } from '@/types/streams';

export const DeviceScreenCard = memo(function DeviceScreenCard({
  device, is_paused, is_isolated_fb = false, is_master = false, is_slave = false,
  is_marquee_preview = false, compact_mode, register_canvas_sink, should_ignore_click,
  on_open_focus, on_toggle_slave, on_hover_predict,
}: {
  device: DeviceItem;
  is_paused: boolean;
  is_isolated_fb?: boolean;
  is_master?: boolean;
  is_slave?: boolean;
  is_marquee_preview?: boolean;
  compact_mode: boolean;
  register_canvas_sink: (device_id: string, handler: DeviceCanvasFrameHandler | null, sink_key?: string) => void;
  should_ignore_click?: () => boolean;
  on_open_focus?: (device: DeviceItem) => void;
  on_toggle_slave?: (device: DeviceItem) => void;
  on_hover_predict?: (device_id: string) => void;
}) {
  const card_ref = useRef<HTMLDivElement | null>(null);
  const canvas_ref = useRef<HTMLCanvasElement | null>(null);
  const in_view_ref = useRef(true);
  const has_frame_ref = useRef(false);
  const single_click_timer_ref = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hover_timer_ref = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [has_frame, set_has_frame] = useState(false);

  // [Thuật toán 3]: IntersectionObserver tạm ngưng giải mã GPU cho các thẻ nằm ngoài tầm cuộn
  useEffect(() => {
    const el = card_ref.current;
    const canvas_el = canvas_ref.current;
    const obs =
      el && typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              if (entries[0]) in_view_ref.current = entries[0].isIntersecting;
            },
            { rootMargin: '260px' },
          )
        : null;
    if (el && obs) obs.observe(el);
    return () => {
      obs?.disconnect();
      if (single_click_timer_ref.current) clearTimeout(single_click_timer_ref.current);
      if (hover_timer_ref.current) clearTimeout(hover_timer_ref.current);
      if (canvas_el) { canvas_el.width = 0; canvas_el.height = 0; }
    };
  }, []);

  useEffect(() => {
    if (is_master) {
      register_canvas_sink(device._id, null, 'grid');
      return;
    }
    const renderer = create_dual_codec_frame_handler({
      role: 'grid',
      get_canvas: () => canvas_ref.current,
      is_visible: () => in_view_ref.current,
      on_first_frame: () => {
        if (!has_frame_ref.current) {
          has_frame_ref.current = true;
          set_has_frame(true);
        }
      },
    });
    register_canvas_sink(device._id, renderer.handle_frame, 'grid');
    return () => {
      renderer.dispose();
      register_canvas_sink(device._id, null, 'grid');
    };
  }, [device._id, is_master, register_canvas_sink]);

  const is_offline = device.connection_status === 'offline';
  const can_control = !is_offline && !is_isolated_fb && Boolean(on_open_focus);
  const can_slave = !is_offline && !is_isolated_fb && !is_master && Boolean(on_toggle_slave);
  const slot_label = device.slot_number !== null ? String(device.slot_number).padStart(2, '0') : '—';

  return (
    <div
      ref={card_ref}
      data-device-card-id={device._id}
      data-slave-eligible={can_slave ? '1' : '0'}
      onPointerEnter={() => {
        if (!can_control || is_master || !on_hover_predict) return;
        if (hover_timer_ref.current) clearTimeout(hover_timer_ref.current);
        hover_timer_ref.current = setTimeout(() => {
          hover_timer_ref.current = null;
          on_hover_predict(device._id);
        }, 120);
      }}
      onPointerLeave={() => {
        if (hover_timer_ref.current) {
          clearTimeout(hover_timer_ref.current);
          hover_timer_ref.current = null;
        }
      }}
      className={cn(
        'group flex select-none flex-col overflow-hidden rounded-xl bg-surface-card transition',
        is_master
          ? 'border-2 border-primary shadow-lg shadow-primary/25'
          : is_marquee_preview
            ? 'border-2 border-emerald-300 ring-2 ring-emerald-400/60 shadow-lg shadow-emerald-500/30'
            : is_slave
              ? 'border-2 border-emerald-400 shadow-md shadow-emerald-500/20'
              : device.connection_status === 'online'
                ? 'border border-surface-border hover:border-primary'
                : device.connection_status === 'busy'
                  ? 'border border-amber-500/50'
                  : 'border border-surface-border/60 opacity-80',
      )}
    >
      {/* Header thẻ máy + nút chọn Slave đồng bộ trực tiếp trên lưới */}
      <div
        className={cn(
          'flex items-center justify-between gap-1 border-b border-surface-border px-2 py-1.5',
          is_master
            ? 'bg-primary/20'
            : is_slave
              ? 'bg-emerald-500/15'
              : 'bg-surface',
        )}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className={cn(
              'inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded px-1 text-[11px] font-bold',
              is_slave
                ? 'bg-emerald-500/25 text-emerald-300'
                : 'bg-primary/20 text-indigo-300',
            )}
          >
            {slot_label}
          </span>
          {device.group && (
            <span
              title={device.group.name}
              className={cn(
                'h-2 w-2 shrink-0 rounded-full',
                get_group_dot_class(device.group.color),
              )}
            />
          )}
          <span
            className={cn(
              'truncate text-ellipsis text-xs font-medium',
              is_slave || is_master ? 'text-emerald-300' : 'text-white',
            )}
          >
            {device.name}
          </span>
        </div>

        {can_slave ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              on_toggle_slave?.(device);
            }}
            title="Chọn/Bỏ chọn máy này làm máy phụ nhận đồng bộ (Slave)"
            className={cn(
              'inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold transition',
              is_slave
                ? 'bg-emerald-500/25 text-emerald-200'
                : 'text-secondary hover:bg-surface-card hover:text-white',
            )}
          >
            {is_slave ? (
              <CheckSquare className="h-3 w-3 shrink-0 text-emerald-400" />
            ) : (
              <Square className="h-3 w-3 shrink-0" />
            )}
            <span>Sync</span>
          </button>
        ) : (
          <span
            className={cn(
              'h-2 w-2 shrink-0 rounded-full',
              device.connection_status === 'online'
                ? 'bg-success'
                : device.connection_status === 'busy'
                  ? 'bg-warning'
                  : 'bg-secondary-muted',
            )}
          />
        )}
      </div>

      {/* Khung màn hình điện thoại: Nhấp đúp (Double-click) mở Master • Click đơn chọn/bỏ chọn Slave đồng bộ */}
      <div
        title={can_control ? 'Nhấp đúp để điều khiển chính (Master) • Click đơn để chọn đồng bộ (Sync)' : undefined}
        onClick={(evt) => {
          if (should_ignore_click?.() || evt.detail > 1 || !can_slave) return;
          if (single_click_timer_ref.current) clearTimeout(single_click_timer_ref.current);
          single_click_timer_ref.current = setTimeout(() => {
            single_click_timer_ref.current = null;
            on_toggle_slave?.(device);
          }, 175);
        }}
        onDoubleClick={() => {
          if (single_click_timer_ref.current) {
            clearTimeout(single_click_timer_ref.current);
            single_click_timer_ref.current = null;
          }
          if (can_control) on_open_focus?.(device);
        }}
        className={cn(
          'relative aspect-[9/19] w-full bg-slate-950',
          can_control && 'cursor-pointer',
        )}
      >
        <canvas
          ref={canvas_ref}
          data-grid-canvas-id={device._id}
          className={cn(
            'h-full w-full object-contain transition-opacity',
            has_frame && !is_offline && !is_master ? 'opacity-100' : 'opacity-20',
          )}
        />

        {is_master ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/95 p-3 text-center">
            <span className="text-xs font-bold text-emerald-400">
              {slot_label} • {device.model ?? 'Android'}
            </span>
            <MousePointerClick className="h-9 w-9 shrink-0 text-emerald-400" />
            <span className="text-xs font-semibold text-emerald-400">
              Đang điều khiển
            </span>
          </div>
        ) : is_isolated_fb ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-slate-950/90 p-2.5 text-center">
            <ShieldAlert className="h-5 w-5 shrink-0 text-warning" />
            <span className="text-[11px] font-semibold text-amber-200">
              Đang cách ly Livestream FB
            </span>
          </div>
        ) : is_offline ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-slate-950/85 p-2 text-center">
            <WifiOff className="h-5 w-5 shrink-0 text-secondary-muted" />
            <span className="text-[11px] font-medium text-secondary">
              Mất kết nối
            </span>
          </div>
        ) : is_paused ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-slate-950/65 p-2 text-center">
            <PauseCircle className="h-5 w-5 shrink-0 text-amber-300" />
            <span className="text-[11px] font-medium text-amber-200">
              Đang tạm dừng
            </span>
          </div>
        ) : !has_frame ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-2 text-center">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
            <span className="text-[10px] text-secondary">Đang tải luồng...</span>
          </div>
        ) : null}
      </div>

      {!compact_mode && (
        <div className="flex items-center justify-between border-t border-surface-border bg-surface/70 px-2.5 py-1 text-[10px] text-secondary">
          <span className="truncate text-ellipsis">
            {device.model ?? 'Android'} • {device.ip_address.split('.').slice(-2).join('.')}
          </span>
          <span className="inline-flex shrink-0 items-center gap-0.5">
            <Battery className="h-3 w-3 shrink-0" />
            <span>{device.battery_level}%</span>
          </span>
        </div>
      )}
    </div>
  );
});
