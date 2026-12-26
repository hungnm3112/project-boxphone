'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Copy, Edit3, FileCode2, Loader2, Lock, Play, Plus, Repeat, Trash2, Unlock,
} from 'lucide-react';
import { ConfirmModal } from '@/components/common/confirm_modal';
import { ListFilterBar } from '@/components/common/list_filter_bar';
import { PaginationBar } from '@/components/common/pagination_bar';
import { use_toast } from '@/components/common/toast_provider';
import { LaunchJobModal } from '@/components/execution_jobs/launch_job_modal';
import {
  clone_script_action,
  delete_script_action,
  toggle_script_status_action,
} from '@/lib/actions/scripts_actions';
import { cn } from '@/lib/cn';
import type { PaginatedData } from '@/types/api';
import type { ScriptSummaryItem } from '@/types/automation';

export function ScriptsListClient({
  paginated_scripts,
}: {
  paginated_scripts: PaginatedData<ScriptSummaryItem>;
}) {
  const router = useRouter();
  const search_params = useSearchParams();
  const { show_success, show_error } = use_toast();

  const [filter_status, set_filter_status] = useState(
    search_params.get('status') ?? '',
  );
  const [cloning_id, set_cloning_id] = useState<string | null>(null);
  const [launch_script_id, set_launch_script_id] = useState<string | null>(null);
  const [confirm_target, set_confirm_target] = useState<{
    mode: 'delete' | 'toggle_status';
    script: ScriptSummaryItem;
  } | null>(null);
  const [is_processing, set_is_processing] = useState(false);

  const handle_clone = async (script: ScriptSummaryItem) => {
    if (cloning_id) return;
    set_cloning_id(script._id);
    try {
      const res = await clone_script_action(script._id);
      if (!res.success) {
        show_error(res.message);
        return;
      }
      show_success(`Đã nhân bản thành '${res.data.name}'`);
      router.refresh();
    } finally {
      set_cloning_id(null);
    }
  };

  const handle_confirm = async () => {
    if (!confirm_target || is_processing) return;
    set_is_processing(true);
    try {
      const { mode, script } = confirm_target;
      if (mode === 'delete') {
        const res = await delete_script_action(script._id);
        if (!res.success) {
          show_error(res.message);
          return;
        }
        show_success(res.data.message);
      } else {
        const next_status: 0 | 1 = script.status === 1 ? 0 : 1;
        const res = await toggle_script_status_action(script._id, next_status);
        if (!res.success) {
          show_error(res.message);
          return;
        }
        show_success(
          next_status === 1
            ? `Đã mở khóa kịch bản '${script.name}'`
            : `Đã khóa mềm kịch bản '${script.name}'`,
        );
      }
      set_confirm_target(null);
      router.refresh();
    } finally {
      set_is_processing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <FileCode2 className="h-6 w-6 shrink-0 text-primary" />
            <h1 className="text-xl font-bold text-white sm:text-2xl">
              Kịch bản Tự động Lai (Hybrid Scripts)
            </h1>
          </div>
          <p className="mt-1 text-sm text-secondary">
            Kết hợp dò phần tử `UIAutomator` XML, chạm/vuốt theo tỷ lệ màn hình
            chuẩn hóa `[0..1]` và nhập Tiếng Việt Unicode tương thích cả S8 lẫn
            Note 10 Lite.
          </p>
        </div>

        <Link
          href="/scripts/new"
          className="inline-flex items-center gap-2 self-start rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-hover"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>Tạo kịch bản mới</span>
        </Link>
      </div>

      <ListFilterBar
        placeholder="Tìm theo tên kịch bản hoặc mô tả..."
        extra_params={{ status: filter_status }}
        on_reset_extra={() => set_filter_status('')}
        extra_filters={
          <div>
            <label className="block text-xs font-medium text-secondary">
              Trạng thái kịch bản
            </label>
            <select
              value={filter_status}
              onChange={(e) => set_filter_status(e.target.value)}
              className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="1">Sẵn sàng chạy</option>
              <option value="0">Đã khóa mềm</option>
            </select>
          </div>
        }
      />

      <div className="overflow-hidden rounded-xl border border-surface-border bg-surface-card">
        {paginated_scripts.items.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <FileCode2 className="h-10 w-10 shrink-0 text-secondary-muted" />
            <h3 className="mt-3 text-sm font-semibold text-white">
              Chưa có kịch bản tự động nào
            </h3>
            <p className="mt-1 max-w-md text-xs text-secondary">
              Hãy bấm &quot;Tạo kịch bản mới&quot; để thiết kế chuỗi bước thao
              tác tự động cho dàn 38 máy BoxPhone.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-200">
              <thead className="border-b border-surface-border bg-surface text-[11px] uppercase text-secondary">
                <tr>
                  <th className="px-4 py-3">Tên kịch bản</th>
                  <th className="px-4 py-3">Số bước lệnh</th>
                  <th className="px-4 py-3">Vòng lặp</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {paginated_scripts.items.map((sc) => (
                  <tr key={sc._id} className="transition hover:bg-surface/60">
                    <td className="px-4 py-3">
                      <Link
                        href={`/scripts/${sc._id}`}
                        className="font-semibold text-white hover:text-indigo-300"
                      >
                        {sc.name}
                      </Link>
                      {sc.description && (
                        <div className="mt-0.5 max-w-md truncate text-ellipsis text-[11px] text-secondary">
                          {sc.description}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-md bg-primary/15 px-2.5 py-0.5 font-semibold text-indigo-300">
                        {sc.total_steps} bước
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 text-emerald-300">
                        <Repeat className="h-3.5 w-3.5 shrink-0" />
                        <span>x{sc.loop_count} lần</span>
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                          sc.status === 1
                            ? 'bg-success-muted text-emerald-300'
                            : 'bg-surface text-secondary',
                        )}
                      >
                        {sc.status === 1 ? 'Sẵn sàng' : 'Đã khóa'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {sc.status === 1 && (
                          <button
                            type="button"
                            onClick={() => set_launch_script_id(sc._id)}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                          >
                            <Play className="h-3 w-3 shrink-0" />
                            <span>Chạy</span>
                          </button>
                        )}
                        <Link
                          href={`/scripts/${sc._id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-indigo-200 hover:bg-primary/25"
                        >
                          <Edit3 className="h-3 w-3 shrink-0" />
                          <span>Thiết kế</span>
                        </Link>
                        <button
                          type="button"
                          disabled={cloning_id === sc._id}
                          onClick={() => void handle_clone(sc)}
                          className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-emerald-400 hover:text-white disabled:opacity-50"
                        >
                          {cloning_id === sc._id ? (
                            <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                          ) : (
                            <Copy className="h-3 w-3 shrink-0" />
                          )}
                          <span>Nhân bản</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            set_confirm_target({ mode: 'toggle_status', script: sc })
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:border-warning"
                        >
                          {sc.status === 1 ? (
                            <>
                              <Lock className="h-3 w-3 shrink-0" />
                              <span>Khóa</span>
                            </>
                          ) : (
                            <>
                              <Unlock className="h-3 w-3 shrink-0" />
                              <span>Mở</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => set_confirm_target({ mode: 'delete', script: sc })}
                          className="inline-flex items-center gap-1 rounded-md bg-danger-muted px-2.5 py-1 text-[11px] font-medium text-red-200 hover:bg-danger hover:text-white"
                        >
                          <Trash2 className="h-3 w-3 shrink-0" />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <PaginationBar pagination={paginated_scripts.pagination} />

      <LaunchJobModal
        is_open={launch_script_id !== null}
        default_job_type="run_script"
        default_script_id={launch_script_id ?? ''}
        on_close={() => set_launch_script_id(null)}
      />

      <ConfirmModal
        is_open={confirm_target !== null}
        title={
          confirm_target?.mode === 'delete'
            ? 'Xóa cứng Kịch bản tự động'
            : confirm_target?.script.status === 1
              ? 'Khóa mềm Kịch bản'
              : 'Mở khóa Kịch bản'
        }
        description={
          confirm_target?.mode === 'delete'
            ? `Xác nhận xóa kịch bản '${confirm_target.script.name}'? Nếu kịch bản đã phát sinh lịch sử chạy tác vụ, hệ thống sẽ chặn xóa (409).`
            : `Thay đổi trạng thái hoạt động của kịch bản '${confirm_target?.script.name ?? ''}'?`
        }
        confirm_label={confirm_target?.mode === 'delete' ? 'Xóa kịch bản' : 'Xác nhận'}
        is_danger={confirm_target?.mode === 'delete' || confirm_target?.script.status === 1}
        is_loading={is_processing}
        on_confirm={handle_confirm}
        on_cancel={() => set_confirm_target(null)}
      />
    </div>
  );
}
