import { Activity, Cpu, Smartphone, WifiOff } from 'lucide-react';
import type { DeviceStatistics } from '@/types/devices';

export function DeviceStatsCards({ stats }: { stats: DeviceStatistics }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="rounded-xl border border-surface-border bg-surface-card p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-secondary">
            Tổng máy hoạt động
          </span>
          <Smartphone className="h-4 w-4 shrink-0 text-indigo-400" />
        </div>
        <p className="mt-2 text-2xl font-bold text-white">{stats.total}</p>
      </div>

      <div className="rounded-xl border border-surface-border bg-surface-card p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-secondary">
            Đang Online (:5555)
          </span>
          <Activity className="h-4 w-4 shrink-0 text-success" />
        </div>
        <p className="mt-2 text-2xl font-bold text-emerald-400">
          {stats.online}
        </p>
      </div>

      <div className="rounded-xl border border-surface-border bg-surface-card p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-secondary">
            Mất kết nối (Offline)
          </span>
          <WifiOff className="h-4 w-4 shrink-0 text-danger" />
        </div>
        <p className="mt-2 text-2xl font-bold text-red-400">{stats.offline}</p>
      </div>

      <div className="rounded-xl border border-surface-border bg-surface-card p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-secondary">
            Đang chạy tác vụ
          </span>
          <Cpu className="h-4 w-4 shrink-0 text-warning" />
        </div>
        <p className="mt-2 text-2xl font-bold text-amber-400">{stats.busy}</p>
      </div>
    </div>
  );
}
