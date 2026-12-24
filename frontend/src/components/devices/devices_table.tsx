'use client';

import { Edit3, Lock, Smartphone, Trash2, Unlock } from 'lucide-react';
import { cn } from '@/lib/cn';
import { get_group_dot_class } from '@/lib/group_colors';
import type { DeviceItem } from '@/types/devices';

export function DevicesTable({
  items,
  on_edit,
  on_toggle_status,
  on_delete,
}: {
  items: DeviceItem[];
  on_edit: (device: DeviceItem) => void;
  on_toggle_status: (device: DeviceItem) => void;
  on_delete: (device: DeviceItem) => void;
}) {
  if (items.length === 0) {
    return (
      <div className="overflow-hidden rounded-xl border border-surface-border bg-surface-card">
        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
          <Smartphone className="h-10 w-10 shrink-0 text-secondary-muted" />
          <h3 className="mt-3 text-sm font-semibold text-white">
            Chưa có thiết bị nào khớp bộ lọc
          </h3>
          <p className="mt-1 max-w-md text-xs text-secondary">
            Hãy bấm nút &quot;Quét mạng LAN (:5555)&quot; phía trên để hệ thống
            tự động nhận diện các máy BoxPhone đang hoạt động.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-surface-border bg-surface-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] text-left text-sm">
          <thead className="border-b border-surface-border bg-surface text-xs uppercase text-secondary">
            <tr>
              <th className="px-4 py-3 font-semibold">Ô</th>
              <th className="px-4 py-3 font-semibold">Thiết bị &amp; Model</th>
              <th className="px-4 py-3 font-semibold">Serial &amp; MAC OTG</th>
              <th className="px-4 py-3 font-semibold">IP LAN &amp; Màn hình</th>
              <th className="px-4 py-3 font-semibold">Nhóm máy</th>
              <th className="px-4 py-3 font-semibold">Kết nối</th>
              <th className="px-4 py-3 text-right font-semibold">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-border">
            {items.map((dev) => (
              <tr key={dev._id} className="hover:bg-surface/60">
                <td className="px-4 py-3">
                  <span className="inline-flex h-7 min-w-8 items-center justify-center rounded-md bg-surface px-2 text-xs font-bold text-indigo-300">
                    {dev.slot_number !== null
                      ? String(dev.slot_number).padStart(2, '0')
                      : '—'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-white">{dev.name}</p>
                  <p className="text-xs text-secondary">
                    {dev.model ?? 'Android'} • Android{' '}
                    {dev.android_version ?? '?'} (SDK {dev.sdk_int})
                    {dev.is_rooted ? ' • Root' : ''}
                  </p>
                </td>
                <td className="px-4 py-3 font-mono text-xs">
                  <p className="text-slate-200">{dev.serial}</p>
                  <p className="text-secondary">{dev.mac_address ?? '—'}</p>
                </td>
                <td className="px-4 py-3 text-xs">
                  <p className="font-medium text-white">
                    {dev.ip_address}:{dev.adb_port}
                  </p>
                  <p className="text-secondary">
                    {dev.screen_width}x{dev.screen_height} • Pin{' '}
                    {dev.battery_level}%
                  </p>
                </td>
                <td className="px-4 py-3 text-xs">
                  {dev.group ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 font-medium text-slate-200">
                      <span
                        className={cn(
                          'h-2.5 w-2.5 shrink-0 rounded-full',
                          get_group_dot_class(dev.group.color),
                        )}
                      />
                      <span>{dev.group.name}</span>
                    </span>
                  ) : (
                    <span className="text-secondary-muted">Chưa gán</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-col items-start gap-1">
                    <span
                      className={cn(
                        'inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase',
                        dev.connection_status === 'online'
                          ? 'bg-success-muted text-emerald-300'
                          : dev.connection_status === 'busy'
                            ? 'bg-amber-900/60 text-amber-300'
                            : 'bg-surface text-secondary',
                      )}
                    >
                      {dev.connection_status}
                    </span>
                    {dev.status === 0 && (
                      <span className="rounded bg-danger-muted px-1.5 py-0.5 text-[10px] text-red-200">
                        Đã khóa mềm
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => on_edit(dev)}
                      className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-primary hover:text-white"
                    >
                      <Edit3 className="h-3.5 w-3.5 shrink-0" />
                      <span>Sửa</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => on_toggle_status(dev)}
                      className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface px-2.5 py-1 text-xs font-medium text-amber-300 hover:border-warning"
                    >
                      {dev.status === 1 ? (
                        <>
                          <Lock className="h-3.5 w-3.5 shrink-0" />
                          <span>Khóa</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="h-3.5 w-3.5 shrink-0" />
                          <span>Mở</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => on_delete(dev)}
                      className="inline-flex items-center gap-1 rounded-md bg-danger-muted px-2.5 py-1 text-xs font-medium text-red-200 hover:bg-danger hover:text-white"
                    >
                      <Trash2 className="h-3.5 w-3.5 shrink-0" />
                      <span>Xóa</span>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
