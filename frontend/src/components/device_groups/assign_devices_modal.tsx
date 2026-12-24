'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckSquare, Loader2, Save, Smartphone, Square, X } from 'lucide-react';
import { use_toast } from '@/components/common/toast_provider';
import { assign_group_devices_action } from '@/lib/actions/device_groups_actions';
import { cn } from '@/lib/cn';
import type { DeviceGroupItem, DeviceLookupItem } from '@/types/devices';

export interface AssignDevicesModalProps {
  group: DeviceGroupItem | null;
  all_devices: DeviceLookupItem[];
  on_close: () => void;
}

export function AssignDevicesModal({
  group,
  all_devices,
  on_close,
}: AssignDevicesModalProps) {
  const { show_success, show_error } = use_toast();
  const [selected_ids, set_selected_ids] = useState<Set<string>>(new Set());
  const [filter_text, set_filter_text] = useState('');
  const [is_saving, set_is_saving] = useState(false);

  useEffect(() => {
    if (group) {
      const initial = all_devices
        .filter((d) => d.group_id === group._id)
        .map((d) => d._id);
      set_selected_ids(new Set(initial));
      set_filter_text('');
    }
  }, [group, all_devices]);

  const filtered_devices = useMemo(() => {
    const q = filter_text.trim().toLowerCase();
    if (!q) {
      return all_devices;
    }
    return all_devices.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.serial.toLowerCase().includes(q) ||
        d.ip_address.toLowerCase().includes(q) ||
        String(d.slot_number ?? '').includes(q),
    );
  }, [all_devices, filter_text]);

  if (!group) {
    return null;
  }

  const toggle_device = (device_id: string) => {
    set_selected_ids((prev) => {
      const next = new Set(prev);
      if (next.has(device_id)) next.delete(device_id);
      else next.add(device_id);
      return next;
    });
  };

  const handle_save = async () => {
    if (is_saving) return;
    set_is_saving(true);
    try {
      const result = await assign_group_devices_action(
        group._id,
        Array.from(selected_ids),
      );
      if (!result.success) {
        show_error(result.message);
        return;
      }
      show_success(
        `Đã cập nhật ${result.data.assigned_count} thiết bị cho nhóm '${group.name}'`,
      );
      on_close();
    } catch {
      show_error('Lỗi kết nối khi gán thiết bị vào nhóm');
    } finally {
      set_is_saving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="flex max-h-[85vh] w-full max-w-xl flex-col rounded-xl border border-surface-border bg-surface-card p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-5 w-5 shrink-0 text-primary" />
            <div>
              <h3 className="text-base font-semibold text-white">
                Gán thiết bị vào nhóm: {group.name}
              </h3>
              <p className="text-xs text-secondary">
                Đã chọn {selected_ids.size} / {all_devices.length} thiết bị hoạt động
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={is_saving}
            onClick={on_close}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-secondary hover:bg-surface hover:text-white"
          >
            <X className="h-4 w-4 shrink-0" />
            <span>Đóng</span>
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={filter_text}
            onChange={(e) => set_filter_text(e.target.value)}
            placeholder="Lọc nhanh theo số ô, tên máy, Serial, IP..."
            className="grow rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs text-white outline-none focus:border-primary"
          />
          <button
            type="button"
            onClick={() =>
              set_selected_ids(new Set(filtered_devices.map((d) => d._id)))
            }
            className="inline-flex items-center gap-1 rounded-lg border border-surface-border bg-surface px-2.5 py-2 text-xs font-medium text-slate-200 hover:text-white"
          >
            <CheckSquare className="h-3.5 w-3.5 shrink-0 text-success" />
            <span>Chọn hết</span>
          </button>
          <button
            type="button"
            onClick={() => set_selected_ids(new Set())}
            className="inline-flex items-center gap-1 rounded-lg border border-surface-border bg-surface px-2.5 py-2 text-xs font-medium text-secondary hover:text-white"
          >
            <Square className="h-3.5 w-3.5 shrink-0" />
            <span>Bỏ chọn</span>
          </button>
        </div>

        <div className="mt-3 grow space-y-1.5 overflow-y-auto pr-1">
          {filtered_devices.length === 0 ? (
            <p className="py-8 text-center text-xs text-secondary">
              Chưa có thiết bị nào khớp bộ lọc. Hãy quét mạng LAN ở trang Thiết bị trước.
            </p>
          ) : (
            filtered_devices.map((dev) => {
              const checked = selected_ids.has(dev._id);
              return (
                <button
                  key={dev._id}
                  type="button"
                  onClick={() => toggle_device(dev._id)}
                  className={cn(
                    'flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition',
                    checked
                      ? 'border-primary bg-primary/15 text-white'
                      : 'border-surface-border bg-surface text-slate-200 hover:border-slate-500',
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    {checked ? (
                      <CheckSquare className="h-4 w-4 shrink-0 text-primary" />
                    ) : (
                      <Square className="h-4 w-4 shrink-0 text-secondary" />
                    )}
                    <div>
                      <span className="font-semibold">
                        {dev.slot_number !== null
                          ? `#${String(dev.slot_number).padStart(2, '0')} `
                          : ''}
                        {dev.name}
                      </span>
                      <span className="ml-2 text-secondary">
                        ({dev.serial} • {dev.ip_address})
                      </span>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase',
                      dev.connection_status === 'online'
                        ? 'bg-success-muted text-emerald-300'
                        : 'bg-surface-card text-secondary',
                    )}
                  >
                    {dev.connection_status}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="mt-4 flex items-center justify-end gap-3 border-t border-surface-border pt-4">
          <button
            type="button"
            disabled={is_saving}
            onClick={on_close}
            className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface px-4 py-2 text-sm font-medium text-secondary hover:text-white"
          >
            <X className="h-4 w-4 shrink-0" />
            <span>Hủy</span>
          </button>
          <button
            type="button"
            disabled={is_saving}
            onClick={handle_save}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {is_saving ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <Save className="h-4 w-4 shrink-0" />
            )}
            <span>Lưu danh sách máy</span>
          </button>
        </div>
      </div>
    </div>
  );
}
