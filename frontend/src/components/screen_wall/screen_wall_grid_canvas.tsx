'use client';

import { useRef } from 'react';
import { Smartphone } from 'lucide-react';
import { DeviceScreenCard } from '@/components/screen_wall/device_screen_card';
import { use_grid_marquee_selection } from '@/hooks/use_grid_marquee_selection';
import { cn } from '@/lib/cn';
import {
  get_wall_grid_columns_class,
  is_fb_livestream_device,
} from '@/lib/fb_livestream_devices';
import type { DeviceItem } from '@/types/devices';
import type {
  DeviceCanvasFrameHandler,
  GridColumnDensity,
} from '@/types/streams';

export function ScreenWallGridCanvas({
  total_devices_count,
  filtered_devices,
  columns,
  has_active_master,
  focus_master_id,
  slave_set,
  is_paused,
  guard_enabled,
  register_canvas_sink,
  on_open_focus,
  on_toggle_slave,
  on_commit_marquee_ids,
  on_hover_predict,
}: {
  total_devices_count: number;
  filtered_devices: DeviceItem[];
  columns: GridColumnDensity;
  has_active_master: boolean;
  focus_master_id: string | null;
  slave_set: Set<string>;
  is_paused: boolean;
  guard_enabled: boolean;
  register_canvas_sink: (
    device_id: string,
    handler: DeviceCanvasFrameHandler | null,
    sink_key?: string,
  ) => void;
  on_open_focus: (device: DeviceItem) => void;
  on_toggle_slave: (device: DeviceItem) => void;
  on_commit_marquee_ids: (hit_ids: string[]) => void;
  on_hover_predict?: (device_id: string) => void;
}) {
  const grid_box_ref = useRef<HTMLDivElement | null>(null);

  const {
    marquee_rect,
    preview_hit_ids,
    handle_grid_pointer_down,
    handle_grid_pointer_move,
    finish_grid_marquee,
    should_ignore_card_click,
  } = use_grid_marquee_selection({
    container_ref: grid_box_ref,
    on_commit_marquee_ids,
  });

  if (filtered_devices.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-surface-border bg-surface-card px-6 py-16 text-center">
        <Smartphone className="h-10 w-10 shrink-0 text-secondary-muted" />
        <h3 className="mt-3 text-sm font-semibold text-white">
          {total_devices_count === 0
            ? 'Chưa có thiết bị BoxPhone nào trong danh sách'
            : 'Không có thiết bị nào khớp bộ lọc hiện tại'}
        </h3>
        <p className="mt-1 max-w-md text-xs text-secondary">
          Hãy bấm nút xanh &quot;Quét nhanh LAN (:5555)&quot; trên thanh công cụ
          để nạp toàn bộ dàn máy lên Tường màn hình.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={grid_box_ref}
      onPointerDown={handle_grid_pointer_down}
      onPointerMove={handle_grid_pointer_move}
      onPointerUp={finish_grid_marquee}
      onPointerCancel={finish_grid_marquee}
      className={cn(
        'relative grid gap-2.5',
        get_wall_grid_columns_class(columns, has_active_master),
      )}
    >
      {filtered_devices.map((dev) => (
        <DeviceScreenCard
          key={dev._id}
          device={dev}
          is_paused={is_paused}
          is_isolated_fb={guard_enabled && is_fb_livestream_device(dev)}
          is_master={focus_master_id === dev._id}
          is_slave={focus_master_id !== dev._id && slave_set.has(dev._id)}
          is_marquee_preview={preview_hit_ids.has(dev._id)}
          compact_mode={columns === 10}
          register_canvas_sink={register_canvas_sink}
          should_ignore_click={should_ignore_card_click}
          on_open_focus={on_open_focus}
          on_toggle_slave={on_toggle_slave}
          on_hover_predict={on_hover_predict}
        />
      ))}

      {marquee_rect && (
        <div
          style={{
            left: `${marquee_rect.left}px`,
            top: `${marquee_rect.top}px`,
            width: `${marquee_rect.width}px`,
            height: `${marquee_rect.height}px`,
          }}
          className="pointer-events-none absolute z-30 rounded-md border-2 border-emerald-400 bg-emerald-500/15 shadow-lg shadow-emerald-500/20"
        >
          <span className="inline-block rounded-br bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
            {marquee_rect.hit_count} máy
          </span>
        </div>
      )}
    </div>
  );
}
