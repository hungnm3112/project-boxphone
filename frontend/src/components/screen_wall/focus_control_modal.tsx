'use client';

import { useEffect, useMemo } from 'react';
import { MonitorPlay, Radio, X } from 'lucide-react';
import { FocusMasterStage } from '@/components/screen_wall/focus_master_stage';
import { FocusSyncSidebar } from '@/components/screen_wall/focus_sync_sidebar';
import { is_fb_livestream_device } from '@/lib/fb_livestream_devices';
import type { DeviceItem } from '@/types/devices';
import type {
  DeviceCanvasFrameHandler,
  WsControlInputPayload,
} from '@/types/streams';

export function FocusControlModal({
  master_device,
  all_devices,
  guard_enabled,
  selected_slave_ids,
  on_change_slave_ids,
  on_close,
  register_canvas_sink,
  subscribe_focus_stream,
  unsubscribe_focus_stream,
  send_control_input,
}: {
  master_device: DeviceItem | null;
  all_devices: DeviceItem[];
  guard_enabled: boolean;
  selected_slave_ids: string[];
  on_change_slave_ids: (ids: string[]) => void;
  on_close: () => void;
  register_canvas_sink: (
    device_id: string,
    handler: DeviceCanvasFrameHandler | null,
    sink_key?: string,
  ) => void;
  subscribe_focus_stream: (
    master_device_id: string,
    focus_fps?: number,
    focus_max_size?: number,
  ) => void;
  unsubscribe_focus_stream: (master_device_id?: string) => void;
  send_control_input: (payload: WsControlInputPayload) => boolean;
}) {
  const master_id = master_device?._id ?? null;

  useEffect(() => {
    if (!master_id) return;
    subscribe_focus_stream(master_id, 30, 1080);
    return () => {
      unsubscribe_focus_stream(master_id);
    };
  }, [master_id, subscribe_focus_stream, unsubscribe_focus_stream]);

  useEffect(() => {
    if (!master_id) return;
    const handle_key = (evt: KeyboardEvent) => {
      if (evt.key === 'Escape') on_close();
    };
    window.addEventListener('keydown', handle_key);
    return () => window.removeEventListener('keydown', handle_key);
  }, [master_id, on_close]);

  const candidate_slaves = useMemo(() => {
    if (!master_device) return [];
    return all_devices.filter(
      (d) =>
        d._id !== master_device._id &&
        d.connection_status !== 'offline' &&
        !(guard_enabled && is_fb_livestream_device(d)),
    );
  }, [all_devices, master_device, guard_enabled]);

  const valid_slave_ids = useMemo(() => {
    const allowed = new Set(candidate_slaves.map((d) => d._id));
    return selected_slave_ids.filter((id) => allowed.has(id));
  }, [candidate_slaves, selected_slave_ids]);

  if (!master_device) {
    return null;
  }

  const slot_label =
    master_device.slot_number !== null
      ? String(master_device.slot_number).padStart(2, '0')
      : '—';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm sm:p-5">
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-surface-border bg-surface-card shadow-2xl">
        {/* Header Modal */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-border bg-surface px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-7 min-w-8 shrink-0 items-center justify-center rounded-md bg-primary px-2 text-xs font-bold text-white">
              {slot_label}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <MonitorPlay className="h-4 w-4 shrink-0 text-primary" />
                <h2 className="truncate text-ellipsis text-sm font-bold text-white sm:text-base">
                  Điều khiển Trực tiếp: {master_device.name}
                </h2>
              </div>
              <p className="text-[11px] text-secondary">
                {master_device.model ?? 'Android'} • {master_device.ip_address}:
                {master_device.adb_port} • Pin {master_device.battery_level}%
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/20 px-3 py-1 text-xs font-semibold text-indigo-300">
              <Radio className="h-3.5 w-3.5 shrink-0" />
              <span>Đồng bộ: +{valid_slave_ids.length} máy phụ</span>
            </span>

            <button
              type="button"
              onClick={on_close}
              className="inline-flex items-center gap-1 rounded-lg border border-surface-border bg-surface-card px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-danger hover:text-white"
            >
              <X className="h-3.5 w-3.5 shrink-0" />
              <span>Đóng (ESC)</span>
            </button>
          </div>
        </div>

        {/* Body 2 cột: Cột trái Máy Chính 1080p | Cột phải Tiếng Việt & Đồng bộ Slaves */}
        <div className="grid grow grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <FocusMasterStage
              master_device={master_device}
              slave_ids={valid_slave_ids}
              register_canvas_sink={register_canvas_sink}
              on_dispatch_input={(payload) => {
                send_control_input(payload);
              }}
            />
          </div>

          <div className="lg:col-span-7">
            <FocusSyncSidebar
              master_device={master_device}
              candidate_slaves={candidate_slaves}
              selected_slave_ids={valid_slave_ids}
              on_toggle_slave={(id) => {
                if (valid_slave_ids.includes(id)) {
                  on_change_slave_ids(valid_slave_ids.filter((x) => x !== id));
                } else {
                  on_change_slave_ids([...valid_slave_ids, id]);
                }
              }}
              on_select_all_slaves={() =>
                on_change_slave_ids(candidate_slaves.map((d) => d._id))
              }
              on_select_same_group={() => {
                if (!master_device.group_id) return;
                on_change_slave_ids(
                  candidate_slaves
                    .filter((d) => d.group_id === master_device.group_id)
                    .map((d) => d._id),
                );
              }}
              on_clear_slaves={() => on_change_slave_ids([])}
              on_dispatch_input={(payload) => {
                send_control_input(payload);
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
