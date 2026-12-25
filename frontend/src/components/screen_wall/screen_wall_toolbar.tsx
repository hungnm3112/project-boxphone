'use client';

import {
  Activity,
  Grid,
  Loader2,
  Pause,
  Play,
  Radar,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldOff,
  Wifi,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { DeviceGroupLookup } from '@/types/devices';
import type {
  GridColumnDensity,
  GridFpsOption,
  StreamBandwidthStats,
  WsStreamConnectionState,
} from '@/types/streams';

const DENSITY_OPTIONS: GridColumnDensity[] = [6, 8, 10];
const FPS_OPTIONS: GridFpsOption[] = [2, 3, 5];

export function ScreenWallToolbar({
  groups,
  selected_group_id,
  on_change_group,
  online_only,
  on_toggle_online_only,
  keyword,
  on_change_keyword,
  columns,
  on_change_columns,
  fps,
  on_change_fps,
  is_paused,
  on_toggle_pause,
  is_scanning,
  on_quick_scan_lan,
  guard_enabled,
  is_toggling_guard,
  on_toggle_guard,
  is_refreshing,
  on_refresh_devices,
  conn_state,
  stats,
  visible_count,
  total_count,
}: {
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
}) {
  const mbps = ((stats.kilobytes_per_sec * 8) / 1024).toFixed(2);

  return (
    <div className="space-y-3 rounded-xl border border-surface-border bg-surface-card p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Trạng thái WS Binary & Băng thông LAN */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold',
              conn_state === 'connected'
                ? 'bg-success-muted text-emerald-300'
                : conn_state === 'paused'
                  ? 'bg-amber-900/50 text-amber-200'
                  : conn_state === 'error'
                    ? 'bg-danger-muted text-red-200'
                    : 'bg-surface text-secondary',
            )}
          >
            <Wifi className="h-3.5 w-3.5 shrink-0" />
            <span>
              {conn_state === 'connected'
                ? 'WS Binary: Đã kết nối'
                : conn_state === 'paused'
                  ? 'Đã tạm dừng phát'
                  : conn_state === 'reconnecting'
                    ? 'Đang tự kết nối lại...'
                    : conn_state === 'error'
                      ? 'Lỗi kết nối WS'
                      : 'Đang mở luồng...'}
            </span>
          </span>

          <span className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface px-2.5 py-1 text-secondary">
            <Activity className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span>
              Đang xem <strong className="text-white">{visible_count}</strong>/
              {total_count} máy •{' '}
              <strong className="text-white">{stats.frames_per_sec}</strong>{' '}
              frame/s • <strong className="text-emerald-300">{mbps} Mbps</strong>
            </span>
          </span>
        </div>

        {/* Cụm điều khiển nhanh: Công tắc Cách ly 8 máy FB + Quét nhanh LAN + Tạm dừng + Làm mới */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={is_toggling_guard}
            onClick={on_toggle_guard}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60',
              guard_enabled
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                : 'border-surface-border bg-surface text-slate-300 hover:border-primary hover:text-white',
            )}
            title="Bật khi đang Livestream Xiaowei để cách ly 8 máy nhóm FB; Tắt ngoài giờ Livestream để xem đủ 38/38 máy"
          >
            {is_toggling_guard ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            ) : guard_enabled ? (
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-warning" />
            ) : (
              <ShieldOff className="h-3.5 w-3.5 shrink-0 text-secondary" />
            )}
            <span>
              {guard_enabled
                ? 'Cách ly 8 máy FB: BẬT'
                : 'Cách ly 8 máy FB: TẮT (38/38)'}
            </span>
          </button>

          <button
            type="button"
            disabled={is_scanning}
            onClick={on_quick_scan_lan}
            className="inline-flex items-center gap-1.5 rounded-lg bg-success px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {is_scanning ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            ) : (
              <Radar className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>
              {is_scanning ? 'Đang quét LAN...' : 'Quét nhanh LAN (:5555)'}
            </span>
          </button>

          <button
            type="button"
            onClick={on_toggle_pause}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
              is_paused
                ? 'bg-primary text-white hover:bg-primary-hover'
                : 'border border-surface-border bg-surface text-amber-300 hover:border-warning',
            )}
          >
            {is_paused ? (
              <>
                <Play className="h-3.5 w-3.5 shrink-0" />
                <span>Tiếp tục phát</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5 shrink-0" />
                <span>Tạm dừng</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={is_refreshing}
            onClick={on_refresh_devices}
            className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-primary hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {is_refreshing ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* Hàng bộ lọc Nhóm, Từ khóa, Mật độ cột (6 / 8 / 10) & FPS */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
        <div className="relative lg:col-span-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary" />
          <input
            type="text"
            value={keyword}
            onChange={(e) => on_change_keyword(e.target.value)}
            placeholder="Lọc nhanh số ô, tên máy, Serial, IP..."
            className="w-full rounded-lg border border-surface-border bg-surface py-1.5 pl-8 pr-3 text-xs text-white placeholder-secondary-muted outline-none focus:border-primary"
          />
        </div>

        <div className="lg:col-span-3">
          <select
            value={selected_group_id}
            onChange={(e) => on_change_group(e.target.value)}
            className="w-full rounded-lg border border-surface-border bg-surface px-2.5 py-1.5 text-xs text-white outline-none focus:border-primary"
          >
            <option value="">Tất cả nhóm thiết bị</option>
            {groups.map((g) => (
              <option key={g._id} value={g._id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 lg:col-span-5 lg:justify-end">
          <button
            type="button"
            onClick={on_toggle_online_only}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
              online_only
                ? 'border-success bg-success-muted text-emerald-200'
                : 'border-surface-border bg-surface text-secondary hover:text-white',
            )}
          >
            <Wifi className="h-3.5 w-3.5 shrink-0" />
            <span>Chỉ Online</span>
          </button>

          <div className="inline-flex items-center rounded-lg border border-surface-border bg-surface p-0.5">
            {DENSITY_OPTIONS.map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => on_change_columns(col)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition',
                  columns === col
                    ? 'bg-primary text-white'
                    : 'text-secondary hover:text-white',
                )}
              >
                <Grid className="h-3 w-3 shrink-0" />
                <span>{col} cột</span>
              </button>
            ))}
          </div>

          <div className="inline-flex items-center rounded-lg border border-surface-border bg-surface p-0.5">
            {FPS_OPTIONS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => on_change_fps(f)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition',
                  fps === f
                    ? 'bg-primary text-white'
                    : 'text-secondary hover:text-white',
                )}
              >
                <Activity className="h-3 w-3 shrink-0" />
                <span>{f}fps</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
