'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  BatteryCharging,
  CheckSquare,
  Loader2,
  MousePointerClick,
  Pause,
  Play,
  Radar,
  RefreshCw,
  ShieldAlert,
  ShieldOff,
  Square,
  Wifi,
} from 'lucide-react';
import { LaunchJobModal } from '@/components/execution_jobs/launch_job_modal';
import { ScreenWallSidebarFilters } from '@/components/screen_wall/screen_wall_sidebar_filters';
import { cn } from '@/lib/cn';
import type { DeviceGroupLookup } from '@/types/devices';
import type {
  GridColumnDensity,
  GridFpsOption,
  StreamBandwidthStats,
  WsStreamConnectionState,
} from '@/types/streams';

export interface ScreenWallSidebarPanelProps {
  groups: DeviceGroupLookup[];
  selected_group_id: string;
  on_change_group: (group_id: string) => void;
  online_only: boolean;
  on_toggle_online_only: () => void;
  keyword: string;
  on_change_keyword: (kw: string) => void;
  columns: GridColumnDensity;
  on_change_columns: (cols: GridColumnDensity) => void;
  fps: GridFpsOption;
  on_change_fps: (next_fps: GridFpsOption) => void;
  is_paused: boolean;
  on_toggle_pause: () => void;
  is_scanning: boolean;
  on_quick_scan_lan: () => void;
  guard_enabled: boolean;
  is_toggling_guard: boolean;
  on_toggle_guard: () => void;
  is_refreshing: boolean;
  on_refresh_devices: () => void;
  conn_state: WsStreamConnectionState;
  stats: StreamBandwidthStats;
  visible_count: number;
  total_count: number;
  has_master: boolean;
  selected_slave_count: number;
  selectable_count: number;
  battery_boost_target_count: number;
  launch_target_device_ids: string[];
  is_boosting_battery: boolean;
  on_boost_battery_full: () => void;
  on_select_all_visible: () => void;
  on_clear_slaves: () => void;
}

export function ScreenWallSidebarPanel(props: ScreenWallSidebarPanelProps) {
  const [slot_el, set_slot_el] = useState<HTMLElement | null>(null);
  const [is_launch_open, set_is_launch_open] = useState(false);

  useEffect(() => {
    const sync_slot = () => {
      const is_desktop = window.matchMedia('(min-width: 1024px)').matches;
      set_slot_el(
        is_desktop ? document.getElementById('screen-wall-sidebar-slot') : null,
      );
    };
    sync_slot();
    window.addEventListener('resize', sync_slot);
    return () => window.removeEventListener('resize', sync_slot);
  }, []);

  const mbps = ((props.stats.kilobytes_per_sec * 8) / 1024).toFixed(2);
  const sync_total = props.has_master
    ? 1 + props.selected_slave_count
    : props.selected_slave_count;

  const panel_body = (
    <div className="space-y-2.5 border-t border-surface-border pt-2.5 text-xs">
      {/* 1. Kết nối WS & Băng thông */}
      <div className="space-y-2 rounded-lg border border-surface-border bg-surface p-2.5">
        <div className="flex items-center justify-between gap-1.5">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold',
              props.conn_state === 'connected'
                ? 'bg-success-muted text-emerald-300'
                : props.conn_state === 'paused'
                  ? 'bg-amber-900/50 text-amber-200'
                  : props.conn_state === 'error'
                    ? 'bg-danger-muted text-red-200'
                    : 'bg-surface-card text-secondary',
            )}
          >
            <Wifi className="h-3 w-3 shrink-0" />
            <span>
              {props.conn_state === 'connected'
                ? 'WS: Đã kết nối'
                : props.conn_state === 'paused'
                  ? 'Tạm dừng'
                  : props.conn_state === 'reconnecting'
                    ? 'Kết nối lại...'
                    : 'Đang mở...'}
            </span>
          </span>
          <span className="text-[11px] text-secondary">
            <strong className="text-white">{props.visible_count}</strong>/
            {props.total_count} máy
          </span>
        </div>

        <div className="flex items-center justify-between text-[11px] text-secondary">
          <span className="inline-flex items-center gap-1">
            <Activity className="h-3 w-3 shrink-0 text-primary" />
            <span>{props.stats.frames_per_sec} frame/s</span>
          </span>
          <strong className="text-emerald-300">{mbps} Mbps</strong>
        </div>

        <button
          type="button"
          disabled={props.is_scanning}
          onClick={props.on_quick_scan_lan}
          className="flex w-full items-center justify-center gap-1.5 rounded-md bg-success px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
        >
          {props.is_scanning ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Radar className="h-3.5 w-3.5" />
          )}
          <span>
            {props.is_scanning ? 'Đang quét LAN...' : 'Quét nhanh LAN (:5555)'}
          </span>
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={props.on_toggle_pause}
            className={cn(
              'inline-flex items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition',
              props.is_paused
                ? 'bg-primary text-white'
                : 'border border-surface-border bg-surface-card text-amber-300 hover:border-warning',
            )}
          >
            {props.is_paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            <span>{props.is_paused ? 'Phát tiếp' : 'Tạm dừng'}</span>
          </button>
          <button
            type="button"
            disabled={props.is_refreshing}
            onClick={props.on_refresh_devices}
            className="inline-flex items-center justify-center gap-1 rounded-md border border-surface-border bg-surface-card px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-primary disabled:opacity-60"
          >
            {props.is_refreshing ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <RefreshCw className="h-3 w-3" />
            )}
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* 2. Điều khiển đồng bộ & Chạy tác vụ */}
      <div className="space-y-1.5 rounded-lg border border-surface-border bg-surface p-2.5">
        <div className="flex items-center gap-1.5 text-[11px] text-slate-200">
          <MousePointerClick className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span>
            {props.has_master ? (
              <>
                Đồng bộ <strong className="text-emerald-300">{sync_total} máy</strong>{' '}
                (1 Master + {props.selected_slave_count})
              </>
            ) : props.selected_slave_count > 0 ? (
              <>
                Đã chọn <strong className="text-emerald-300">{props.selected_slave_count}</strong>{' '}
                — Double-click mở Master
              </>
            ) : (
              'Double-click mở Master • Kéo chọn Sync'
            )}
          </span>
        </div>

        {props.launch_target_device_ids.length > 0 && (
          <button
            type="button"
            onClick={() => set_is_launch_open(true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-md bg-primary px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-primary-hover"
          >
            <Play className="h-3 w-3 shrink-0" />
            <span>Chạy Kịch bản / APK ({props.launch_target_device_ids.length})</span>
          </button>
        )}

        {props.battery_boost_target_count > 0 && (
          <button
            type="button"
            disabled={props.is_boosting_battery}
            onClick={props.on_boost_battery_full}
            className="flex w-full items-center justify-center gap-1.5 rounded-md border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-60"
          >
            {props.is_boosting_battery ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <BatteryCharging className="h-3.5 w-3.5 text-cyan-300" />
            )}
            <span>Kích Pin 100% &amp; Sạc ({props.battery_boost_target_count})</span>
          </button>
        )}

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={props.selectable_count === 0}
            onClick={props.on_select_all_visible}
            className="inline-flex items-center justify-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40"
          >
            <CheckSquare className="h-3 w-3" />
            <span>Chọn ({props.selectable_count})</span>
          </button>
          <button
            type="button"
            disabled={props.selected_slave_count === 0}
            onClick={props.on_clear_slaves}
            className="inline-flex items-center justify-center gap-1 rounded-md border border-surface-border bg-surface-card px-2 py-1 text-[11px] text-slate-300 hover:border-danger hover:text-white disabled:opacity-40"
          >
            <Square className="h-3 w-3" />
            <span>Bỏ ({props.selected_slave_count})</span>
          </button>
        </div>
      </div>

      {/* 3. Công tắc Cách ly 8 máy FB */}
      <button
        type="button"
        disabled={props.is_toggling_guard}
        onClick={props.on_toggle_guard}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-[11px] font-semibold transition disabled:opacity-60',
          props.guard_enabled
            ? 'border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
            : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20',
        )}
      >
        <span className="flex items-center gap-1.5">
          {props.is_toggling_guard ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : props.guard_enabled ? (
            <ShieldAlert className="h-3.5 w-3.5 text-warning" />
          ) : (
            <ShieldOff className="h-3.5 w-3.5 text-emerald-300" />
          )}
          <span>
            {props.guard_enabled ? 'Cách ly 8 máy FB: BẬT' : 'Đang mở đủ 38/38 máy'}
          </span>
        </span>
      </button>

      <ScreenWallSidebarFilters
        groups={props.groups}
        selected_group_id={props.selected_group_id}
        on_change_group={props.on_change_group}
        online_only={props.online_only}
        on_toggle_online_only={props.on_toggle_online_only}
        keyword={props.keyword}
        on_change_keyword={props.on_change_keyword}
        columns={props.columns}
        on_change_columns={props.on_change_columns}
        fps={props.fps}
        on_change_fps={props.on_change_fps}
      />

      <LaunchJobModal
        is_open={is_launch_open}
        default_device_ids={props.launch_target_device_ids}
        on_close={() => set_is_launch_open(false)}
      />
    </div>
  );

  if (slot_el) {
    return createPortal(panel_body, slot_el);
  }
  return <div className="lg:hidden">{panel_body}</div>;
}
