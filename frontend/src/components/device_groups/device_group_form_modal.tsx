'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { FolderPlus, Loader2, Save, X } from 'lucide-react';
import { use_toast } from '@/components/common/toast_provider';
import {
  create_device_group_action,
  update_device_group_action,
} from '@/lib/actions/device_groups_actions';
import { cn } from '@/lib/cn';
import { GROUP_COLOR_PRESETS } from '@/lib/group_colors';
import type { DeviceGroupItem } from '@/types/devices';

export interface DeviceGroupFormModalProps {
  is_open: boolean;
  editing_group: DeviceGroupItem | null;
  on_close: () => void;
}

export function DeviceGroupFormModal({
  is_open,
  editing_group,
  on_close,
}: DeviceGroupFormModalProps) {
  const { show_success, show_error } = use_toast();

  const [name, set_name] = useState('');
  const [color, set_color] = useState('#10b981');
  const [description, set_description] = useState('');
  const [is_saving, set_is_saving] = useState(false);

  useEffect(() => {
    if (editing_group) {
      set_name(editing_group.name);
      set_color(editing_group.color || '#10b981');
      set_description(editing_group.description ?? '');
    } else {
      set_name('');
      set_color('#10b981');
      set_description('');
    }
  }, [editing_group, is_open]);

  if (!is_open) {
    return null;
  }

  const handle_submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (is_saving) {
      return;
    }

    const clean_name = name.trim();
    if (clean_name.length < 2) {
      show_error('Tên nhóm thiết bị cần tối thiểu 2 ký tự');
      return;
    }

    set_is_saving(true);
    try {
      const payload = {
        name: clean_name,
        color,
        description: description.trim() || null,
      };
      const result = editing_group
        ? await update_device_group_action(editing_group._id, payload)
        : await create_device_group_action(payload);

      if (!result.success) {
        show_error(result.details?.[0]?.message ?? result.message);
        return;
      }

      show_success(
        editing_group
          ? 'Đã cập nhật nhóm thiết bị thành công'
          : 'Đã tạo nhóm thiết bị mới thành công',
      );
      on_close();
    } catch {
      show_error('Lỗi kết nối khi lưu nhóm thiết bị');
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
      <div className="w-full max-w-md rounded-xl border border-surface-border bg-surface-card p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FolderPlus className="h-5 w-5 shrink-0 text-primary" />
            <h3 className="text-base font-semibold text-white">
              {editing_group ? 'Cập nhật nhóm thiết bị' : 'Tạo nhóm thiết bị mới'}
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

        <form onSubmit={handle_submit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-secondary">
              Tên nhóm thiết bị *
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={100}
              disabled={is_saving}
              value={name}
              onChange={(e) => set_name(e.target.value)}
              placeholder="Ví dụ: Box 01 - Note 10 Lite"
              className="mt-1.5 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-secondary">
              Màu nhãn phân biệt trên Tường màn hình
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {GROUP_COLOR_PRESETS.map((preset) => {
                const is_selected = color.toLowerCase() === preset.hex;
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    disabled={is_saving}
                    onClick={() => set_color(preset.hex)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
                      is_selected
                        ? 'border-primary bg-primary/20 text-white'
                        : 'border-surface-border bg-surface text-secondary hover:text-white',
                    )}
                  >
                    <span className={cn('h-3 w-3 shrink-0 rounded-full', preset.dot_class)} />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-secondary">
              Mô tả mục đích vận hành
            </label>
            <textarea
              rows={3}
              maxLength={300}
              disabled={is_saving}
              value={description}
              onChange={(e) => set_description(e.target.value)}
              placeholder="Ghi chú kịch bản hoặc tài khoản chạy trên nhóm này..."
              className="mt-1.5 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={is_saving}
              onClick={on_close}
              className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface px-4 py-2 text-sm font-medium text-secondary hover:text-white disabled:opacity-50"
            >
              <X className="h-4 w-4 shrink-0" />
              <span>Hủy</span>
            </button>
            <button
              type="submit"
              disabled={is_saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {is_saving ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <Save className="h-4 w-4 shrink-0" />
              )}
              <span>{is_saving ? 'Đang lưu...' : 'Lưu nhóm'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
