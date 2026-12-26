'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Edit3, FileArchive, Lock, Package, Play, Trash2, Unlock, Upload,
} from 'lucide-react';
import { ApkUploadModal } from '@/components/apk_packages/apk_upload_modal';
import { ConfirmModal } from '@/components/common/confirm_modal';
import { ListFilterBar } from '@/components/common/list_filter_bar';
import { PaginationBar } from '@/components/common/pagination_bar';
import { use_toast } from '@/components/common/toast_provider';
import { LaunchJobModal } from '@/components/execution_jobs/launch_job_modal';
import {
  delete_apk_package_action,
  toggle_apk_package_status_action,
} from '@/lib/actions/apk_packages_actions';
import { cn } from '@/lib/cn';
import type { PaginatedData } from '@/types/api';
import { type ApkPackageItem, format_bytes_mb } from '@/types/automation';

export function ApkPackagesClient({
  paginated_apks,
}: {
  paginated_apks: PaginatedData<ApkPackageItem>;
}) {
  const search_params = useSearchParams();
  const { show_success, show_error } = use_toast();

  const [filter_status, set_filter_status] = useState(
    search_params.get('status') ?? '',
  );
  const [is_upload_open, set_is_upload_open] = useState(false);
  const [editing_apk, set_editing_apk] = useState<ApkPackageItem | null>(null);
  const [launch_apk_id, set_launch_apk_id] = useState<string | null>(null);
  const [confirm_target, set_confirm_target] = useState<{
    mode: 'delete' | 'toggle_status';
    apk: ApkPackageItem;
  } | null>(null);
  const [is_processing, set_is_processing] = useState(false);

  const handle_confirm = async () => {
    if (!confirm_target || is_processing) return;
    set_is_processing(true);
    try {
      const { mode, apk } = confirm_target;
      if (mode === 'delete') {
        const res = await delete_apk_package_action(apk._id);
        if (!res.success) {
          show_error(res.message);
          return;
        }
        show_success(res.data.message);
      } else {
        const next_status: 0 | 1 = apk.status === 1 ? 0 : 1;
        const res = await toggle_apk_package_status_action(apk._id, next_status);
        if (!res.success) {
          show_error(res.message);
          return;
        }
        show_success(
          next_status === 1
            ? `Đã mở khóa gói APK '${apk.name}'`
            : `Đã khóa mềm gói APK '${apk.name}'`,
        );
      }
      set_confirm_target(null);
    } finally {
      set_is_processing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <Package className="h-6 w-6 shrink-0 text-primary" />
            <h1 className="text-xl font-bold text-white sm:text-2xl">
              Kho Tệp Ứng dụng APK
            </h1>
          </div>
          <p className="mt-1 text-sm text-secondary">
            Lưu trữ tập trung tệp cài đặt `.apk` (tối đa 300MB, kiểm tra chữ ký
            nhị phân ZIP/APK) để tái sử dụng cho kịch bản và cài đặt hàng loạt.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            set_editing_apk(null);
            set_is_upload_open(true);
          }}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-hover"
        >
          <Upload className="h-4 w-4 shrink-0" />
          <span>Tải lên gói APK</span>
        </button>
      </div>

      <ListFilterBar
        placeholder="Tìm theo tên ứng dụng, package name, phiên bản..."
        extra_params={{ status: filter_status }}
        on_reset_extra={() => set_filter_status('')}
        extra_filters={
          <div>
            <label className="block text-xs font-medium text-secondary">
              Trạng thái gói APK
            </label>
            <select
              value={filter_status}
              onChange={(e) => set_filter_status(e.target.value)}
              className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="1">Đang hoạt động (Cho phép cài)</option>
              <option value="0">Đã khóa mềm</option>
            </select>
          </div>
        }
      />

      <div className="overflow-hidden rounded-xl border border-surface-border bg-surface-card">
        {paginated_apks.items.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <FileArchive className="h-10 w-10 shrink-0 text-secondary-muted" />
            <h3 className="mt-3 text-sm font-semibold text-white">
              Chưa có gói ứng dụng `.apk` nào trong kho lưu trữ
            </h3>
            <p className="mt-1 max-w-md text-xs text-secondary">
              Hãy bấm &quot;Tải lên gói APK&quot; để thêm bộ cài ứng dụng phục vụ
              kịch bản tự động trên dàn BoxPhone.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-200">
              <thead className="border-b border-surface-border bg-surface text-[11px] uppercase text-secondary">
                <tr>
                  <th className="px-4 py-3">Ứng dụng</th>
                  <th className="px-4 py-3">Package Name</th>
                  <th className="px-4 py-3">Phiên bản</th>
                  <th className="px-4 py-3">Tệp vật lý &amp; Dung lượng</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {paginated_apks.items.map((apk) => (
                  <tr key={apk._id} className="transition hover:bg-surface/60">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-white">{apk.name}</div>
                      {apk.description && (
                        <div className="mt-0.5 max-w-xs truncate text-ellipsis text-[11px] text-secondary">
                          {apk.description}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-emerald-300">
                      {apk.package_name}
                    </td>
                    <td className="px-4 py-3 font-medium">{apk.version_name}</td>
                    <td className="px-4 py-3">
                      <div className="max-w-[210px] truncate text-ellipsis text-slate-300">
                        {apk.file_name}
                      </div>
                      <div className="text-[11px] font-semibold text-indigo-300">
                        {format_bytes_mb(apk.file_size)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                          apk.status === 1
                            ? 'bg-success-muted text-emerald-300'
                            : 'bg-surface text-secondary',
                        )}
                      >
                        {apk.status === 1 ? 'Sẵn sàng' : 'Đã khóa'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {apk.status === 1 && (
                          <button
                            type="button"
                            onClick={() => set_launch_apk_id(apk._id)}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                          >
                            <Play className="h-3 w-3 shrink-0" />
                            <span>Cài dàn máy</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            set_editing_apk(apk);
                            set_is_upload_open(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-primary hover:text-white"
                        >
                          <Edit3 className="h-3 w-3 shrink-0" />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            set_confirm_target({ mode: 'toggle_status', apk })
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:border-warning"
                        >
                          {apk.status === 1 ? (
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
                          onClick={() => set_confirm_target({ mode: 'delete', apk })}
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

      <PaginationBar pagination={paginated_apks.pagination} />

      <ApkUploadModal
        is_open={is_upload_open}
        editing_apk={editing_apk}
        on_close={() => set_is_upload_open(false)}
      />

      <LaunchJobModal
        is_open={launch_apk_id !== null}
        default_job_type="install_apk"
        default_apk_id={launch_apk_id ?? ''}
        on_close={() => set_launch_apk_id(null)}
      />

      <ConfirmModal
        is_open={confirm_target !== null}
        title={
          confirm_target?.mode === 'delete'
            ? 'Xóa cứng Gói ứng dụng APK'
            : confirm_target?.apk.status === 1
              ? 'Khóa mềm Gói APK'
              : 'Mở khóa Gói APK'
        }
        description={
          confirm_target?.mode === 'delete'
            ? `Xác nhận xóa gói '${confirm_target.apk.name}' (${confirm_target.apk.version_name}) cùng tệp vật lý trên máy chủ? Nếu gói đang được tham chiếu trong Kịch bản, hệ thống sẽ chặn xóa (409).`
            : `Thay đổi trạng thái sử dụng của gói APK '${confirm_target?.apk.name ?? ''}'?`
        }
        confirm_label={confirm_target?.mode === 'delete' ? 'Xóa gói APK' : 'Xác nhận'}
        is_danger={confirm_target?.mode === 'delete' || confirm_target?.apk.status === 1}
        is_loading={is_processing}
        on_confirm={handle_confirm}
        on_cancel={() => set_confirm_target(null)}
      />
    </div>
  );
}
