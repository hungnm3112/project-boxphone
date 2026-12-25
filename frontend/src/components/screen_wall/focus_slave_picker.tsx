'use client';

import { CheckSquare, FolderSync, Square } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { DeviceItem } from '@/types/devices';

export function FocusSlavePicker({
  has_master_group,
  candidate_slaves,
  selected_slave_ids,
  on_toggle_slave,
  on_select_all_slaves,
  on_select_same_group,
  on_clear_slaves,
}: {
  has_master_group: boolean;
  candidate_slaves: DeviceItem[];
  selected_slave_ids: string[];
  on_toggle_slave: (id: string) => void;
  on_select_all_slaves: () => void;
  on_select_same_group: () => void;
  on_clear_slaves: () => void;
}) {
  const selected_set = new Set(selected_slave_ids);

  return (
    <div className="flex grow flex-col rounded-xl border border-surface-border bg-surface p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-semibold text-white">
            Máy phụ nhận đồng bộ (Slaves:{' '}
            <strong className="text-indigo-300">
              {selected_slave_ids.length}
            </strong>
            /{candidate_slaves.length})
          </span>
          <p className="text-[11px] text-secondary">
            Tự nhân tỷ lệ tọa độ riêng cho cả 1080x2220 (S8) và 1080x2400 (Note10L).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={on_select_all_slaves}
            className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface-card px-2 py-1 text-[11px] font-medium text-emerald-300 hover:border-success"
          >
            <CheckSquare className="h-3 w-3 shrink-0" />
            <span>Tất cả Online</span>
          </button>
          {has_master_group && (
            <button
              type="button"
              onClick={on_select_same_group}
              className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface-card px-2 py-1 text-[11px] font-medium text-indigo-300 hover:border-primary"
            >
              <FolderSync className="h-3 w-3 shrink-0" />
              <span>Cùng nhóm</span>
            </button>
          )}
          <button
            type="button"
            onClick={on_clear_slaves}
            className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface-card px-2 py-1 text-[11px] font-medium text-secondary hover:text-white"
          >
            <Square className="h-3 w-3 shrink-0" />
            <span>Bỏ chọn</span>
          </button>
        </div>
      </div>

      <div className="mt-2.5 grid max-h-56 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
        {candidate_slaves.length === 0 ? (
          <p className="col-span-2 py-6 text-center text-xs text-secondary">
            Chưa có máy Online khả dụng khác để làm máy Slave đồng bộ.
          </p>
        ) : (
          candidate_slaves.map((dev) => {
            const checked = selected_set.has(dev._id);
            const slot_txt =
              dev.slot_number !== null
                ? String(dev.slot_number).padStart(2, '0')
                : '—';
            return (
              <button
                key={dev._id}
                type="button"
                onClick={() => on_toggle_slave(dev._id)}
                className={cn(
                  'flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs transition',
                  checked
                    ? 'border-primary bg-primary/15 text-white'
                    : 'border-surface-border bg-surface-card text-secondary hover:text-white',
                )}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  {checked ? (
                    <CheckSquare className="h-3.5 w-3.5 shrink-0 text-primary" />
                  ) : (
                    <Square className="h-3.5 w-3.5 shrink-0 text-secondary-muted" />
                  )}
                  <span className="font-bold text-indigo-300">{slot_txt}</span>
                  <span className="truncate text-ellipsis">{dev.name}</span>
                </span>
                <span className="ml-1 shrink-0 text-[10px] text-secondary">
                  {dev.screen_height}p
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
