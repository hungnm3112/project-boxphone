'use client';

import Link from 'next/link';
import { Search, Smartphone, Wifi } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { DeviceGroupLookup } from '@/types/devices';
import type { GridColumnDensity, GridFpsOption } from '@/types/streams';

const DENSITY_OPTIONS: GridColumnDensity[] = [6, 8, 10];
const FPS_OPTIONS: GridFpsOption[] = [2, 3, 5];

export function ScreenWallSidebarFilters({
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
}) {
  return (
    <div className="space-y-2 rounded-lg border border-surface-border bg-surface p-2.5">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary" />
        <input
          type="text"
          value={keyword}
          onChange={(e) => on_change_keyword(e.target.value)}
          placeholder="Lọc số ô, tên, Serial, IP..."
          className="w-full rounded-md border border-surface-border bg-surface-card py-1.5 pl-8 pr-2.5 text-[11px] text-white placeholder-secondary-muted outline-none focus:border-primary"
        />
      </div>

      <select
        value={selected_group_id}
        onChange={(e) => on_change_group(e.target.value)}
        className="w-full rounded-md border border-surface-border bg-surface-card px-2 py-1.5 text-[11px] text-white outline-none focus:border-primary"
      >
        <option value="">Tất cả nhóm thiết bị</option>
        {groups.map((g) => (
          <option key={g._id} value={g._id}>
            {g.name}
          </option>
        ))}
      </select>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={on_toggle_online_only}
          className={cn(
            'inline-flex items-center justify-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition',
            online_only
              ? 'border-success bg-success-muted text-emerald-200'
              : 'border-surface-border bg-surface-card text-secondary hover:text-white',
          )}
        >
          <Wifi className="h-3 w-3" />
          <span>Chỉ Online</span>
        </button>
        <Link
          href="/devices"
          className="inline-flex items-center justify-center gap-1 rounded-md border border-surface-border bg-surface-card px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-primary hover:text-white"
        >
          <Smartphone className="h-3 w-3 text-primary" />
          <span>QL Thiết bị</span>
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-1 rounded-md border border-surface-border bg-surface-card p-0.5">
        {DENSITY_OPTIONS.map((col) => (
          <button
            key={col}
            type="button"
            onClick={() => on_change_columns(col)}
            className={cn(
              'rounded py-1 text-[11px] font-medium transition',
              columns === col
                ? 'bg-primary text-white'
                : 'text-secondary hover:text-white',
            )}
          >
            {col} cột
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-1 rounded-md border border-surface-border bg-surface-card p-0.5">
        {FPS_OPTIONS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => on_change_fps(f)}
            className={cn(
              'rounded py-1 text-[11px] font-medium transition',
              fps === f
                ? 'bg-primary text-white'
                : 'text-secondary hover:text-white',
            )}
          >
            {f}fps
          </button>
        ))}
      </div>
    </div>
  );
}
