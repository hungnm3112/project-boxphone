'use client';

import { memo, useEffect, useRef, useState } from 'react';
import {
  Battery,
  Loader2,
  Maximize2,
  PauseCircle,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { get_group_dot_class } from '@/lib/group_colors';
import type { DeviceItem } from '@/types/devices';
import type {
  DecodedBinaryStreamFrame,
  DeviceCanvasFrameHandler,
} from '@/types/streams';

export const DeviceScreenCard = memo(function DeviceScreenCard({
  device,
  is_paused,
  is_isolated_fb = false,
  compact_mode,
  register_canvas_sink,
  on_open_focus,
}: {
  device: DeviceItem;
  is_paused: boolean;
  is_isolated_fb?: boolean;
  compact_mode: boolean;
  register_canvas_sink: (
    device_id: string,
    handler: DeviceCanvasFrameHandler | null,
    sink_key?: string,
  ) => void;
  on_open_focus?: (device: DeviceItem) => void;
}) {
  const canvas_ref = useRef<HTMLCanvasElement | null>(null);
  const decoding_ref = useRef(false);
  const mounted_ref = useRef(true);
  const has_frame_ref = useRef(false);
  const [has_frame, set_has_frame] = useState(false);

  useEffect(() => {
    mounted_ref.current = true;
    const canvas_el = canvas_ref.current;

    const handle_binary_frame: DeviceCanvasFrameHandler = (
      frame: DecodedBinaryStreamFrame,
    ) => {
      if (decoding_ref.current || !mounted_ref.current) {
        return;
      }
      const target_canvas = canvas_ref.current;
      if (!target_canvas) {
        return;
      }

      decoding_ref.current = true;
      const clean_copy = frame.frame_bytes.slice();
      const blob = new Blob([clean_copy.buffer], { type: frame.mime_type });

      void createImageBitmap(blob)
        .then((bitmap) => {
          try {
            if (!mounted_ref.current || !canvas_ref.current) {
              return;
            }
            const cvs = canvas_ref.current;
            if (cvs.width !== bitmap.width || cvs.height !== bitmap.height) {
              cvs.width = bitmap.width;
              cvs.height = bitmap.height;
            }
            const ctx = cvs.getContext('2d', { alpha: false });
            if (ctx) {
              ctx.drawImage(bitmap, 0, 0);
            }
            if (!has_frame_ref.current) {
              has_frame_ref.current = true;
              set_has_frame(true);
            }
          } finally {
            // Giải phóng ngay bộ nhớ GPU/RAM của ImageBitmap sau mỗi lần vẽ
            bitmap.close();
          }
        })
        .catch(() => {
          // Bỏ qua khung hình hỏng đơn lẻ
        })
        .finally(() => {
          decoding_ref.current = false;
        });
    };

    register_canvas_sink(device._id, handle_binary_frame);

    return () => {
      mounted_ref.current = false;
      has_frame_ref.current = false;
      register_canvas_sink(device._id, null);
      if (canvas_el) {
        canvas_el.width = 0;
        canvas_el.height = 0;
      }
    };
  }, [device._id, register_canvas_sink]);

  const is_offline = device.connection_status === 'offline';
  const can_control = !is_offline && !is_isolated_fb && Boolean(on_open_focus);
  const slot_label =
    device.slot_number !== null
      ? String(device.slot_number).padStart(2, '0')
      : '—';

  return (
    <div
      className={cn(
        'group flex flex-col overflow-hidden rounded-xl border bg-surface-card transition',
        device.connection_status === 'online'
          ? 'border-surface-border hover:border-primary'
          : device.connection_status === 'busy'
            ? 'border-amber-500/50'
            : 'border-surface-border/60 opacity-80',
      )}
    >
      {/* Header thẻ máy */}
      <div className="flex items-center justify-between gap-1.5 border-b border-surface-border bg-surface px-2.5 py-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded bg-primary/20 px-1 text-[11px] font-bold text-indigo-300">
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
          <span className="truncate text-ellipsis text-xs font-medium text-white">
            {device.name}
          </span>
        </div>

        <span
          className={cn(
            'h-2 w-2 shrink-0 rounded-full',
            device.connection_status === 'online'
              ? 'bg-success'
              : device.connection_status === 'busy'
                ? 'bg-warning'
                : 'bg-secondary-muted',
          )}
          title={`Trạng thái: ${device.connection_status}`}
        />
      </div>

      {/* Khung màn hình tỷ lệ điện thoại thực (bấm để phóng to 1080p & điều khiển đồng bộ) */}
      <div
        onClick={() => {
          if (can_control && on_open_focus) on_open_focus(device);
        }}
        className={cn(
          'relative aspect-[9/19] w-full bg-slate-950',
          can_control && 'cursor-pointer',
        )}
      >
        <canvas
          ref={canvas_ref}
          className={cn(
            'h-full w-full object-contain transition-opacity',
            has_frame && !is_offline ? 'opacity-100' : 'opacity-20',
          )}
        />

        {can_control && (
          <div className="pointer-events-none absolute inset-x-1.5 bottom-1.5 flex justify-center opacity-0 transition-opacity group-hover:opacity-100">
            <span className="inline-flex items-center gap-1 rounded-md bg-primary/90 px-2 py-1 text-[10px] font-semibold text-white shadow">
              <Maximize2 className="h-3 w-3 shrink-0" />
              <span>Điều khiển</span>
            </span>
          </div>
        )}

        {is_isolated_fb ? (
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

      {/* Footer thông số rút gọn (ẩn bớt ở chế độ 10 cột siêu đặc để thoáng mắt) */}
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
