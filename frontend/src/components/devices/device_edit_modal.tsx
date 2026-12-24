'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, Save, Smartphone, X } from 'lucide-react';
import { use_toast } from '@/components/common/toast_provider';
import { update_device_action } from '@/lib/actions/devices_actions';
import type { DeviceGroupLookup, DeviceItem } from '@/types/devices';

export interface DeviceEditModalProps {
  device: DeviceItem | null;
  groups: DeviceGroupLookup[];
  on_close: () => void;
}

export function DeviceEditModal({
  device,
  groups,
  on_close,
}: DeviceEditModalProps) {
  const { show_success, show_error } = use_toast();

  const [slot_input, set_slot_input] = useState('');
  const [name, set_name] = useState('');
  const [group_id, set_group_id] = useState('');
  const [note, set_note] = useState('');
  const [is_saving, set_is_saving] = useState(false);

  useEffect(() => {
    if (device) {
      set_slot_input(
        device.slot_number !== null ? String(device.slot_number) : '',
      );
      set_name(device.name);
      set_group_id(device.group_id ?? '');
      set_note(device.note ?? '');
    }
  }, [device]);

  if (!device) {
    return null;
  }

  const handle_submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (is_saving) return;

    const clean_name = name.trim();
    if (clean_name.length < 2) {
      show_error('Tên thiết bị cần tối thiểu 2 ký tự');
      return;
    }

    const parsed_slot =
      slot_input.trim() === '' ? null : Number(slot_input.trim());
    if (
      parsed_slot !== null &&
      (!Number.isInteger(parsed_slot) || parsed_slot < 1 || parsed_slot > 500)
    ) {
      show_error('Số thứ tự ô máy phải là số nguyên từ 1 đến 500');
      return;
    }

    set_is_saving(true);
    try {
      const result = await update_device_action(device._id, {
        slot_number: parsed_slot,
        name: clean_name,
        group_id: group_id || null,
        note: note.trim() || null,
      });

      if (!result.success) {
        show_error(result.details?.[0]?.message ?? result.message);
        return;
      }

      show_success(`Đã lưu cấu hình cho thiết bị '${clean_name}'`);
      on_close();
    } catch {
      show_error('Không thể cập nhật thiết bị lúc này');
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
      <div className="w-full max-w-lg rounded-xl border border-surface-border bg-surface-card p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-5 w-5 shrink-0 text-primary" />
            <h3 className="text-base font-semibold text-white">
              Cấu hình vị trí &amp; thông tin thiết bị
            </h3>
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

        <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg border border-surface-border bg-surface p-3 text-xs text-secondary">
          <div>
            Serial: <strong className="text-white">{device.serial}</strong>
          </div>
          <div>
            MAC OTG:{' '}
            <strong className="text-white">{device.mac_address ?? '—'}</strong>
          </div>
          <div>
            IP LAN:{' '}
            <strong className="text-white">
              {device.ip_address}:{device.adb_port}
            </strong>
          </div>
          <div>
            Màn hình:{' '}
            <strong className="text-white">
              {device.model ?? 'Android'} ({device.screen_width}x
              {device.screen_height})
            </strong>
          </div>
        </div>

        <form onSubmit={handle_submit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-secondary">
                Số ô BoxPhone (1..500)
              </label>
              <input
                type="number"
                min={1}
                max={500}
                disabled={is_saving}
                value={slot_input}
                onChange={(e) => set_slot_input(e.target.value)}
                placeholder="VD: 17"
                className="mt-1.5 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-secondary">
                Tên hiển thị *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                disabled={is_saving}
                value={name}
                onChange={(e) => set_name(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-secondary">
              Nhóm thiết bị
            </label>
            <select
              disabled={is_saving}
              value={group_id}
              onChange={(e) => set_group_id(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary"
            >
              <option value="">— Chưa gán nhóm —</option>
              {groups.map((g) => (
                <option key={g._id} value={g._id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-secondary">
              Ghi chú vận hành
            </label>
            <textarea
              rows={2}
              maxLength={300}
              disabled={is_saving}
              value={note}
              onChange={(e) => set_note(e.target.value)}
              placeholder="Ghi chú riêng cho máy này..."
              className="mt-1.5 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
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
              type="submit"
              disabled={is_saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
            >
              {is_saving ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <Save className="h-4 w-4 shrink-0" />
              )}
              <span>Lưu thiết bị</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
