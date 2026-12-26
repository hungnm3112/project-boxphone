'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Eye,
  History,
  OctagonX,
  Play,
  PlaySquare,
  Wifi,
} from 'lucide-react';
import { ConfirmModal } from '@/components/common/confirm_modal';
import { ListFilterBar } from '@/components/common/list_filter_bar';
import { PaginationBar } from '@/components/common/pagination_bar';
import { use_toast } from '@/components/common/toast_provider';
import { LaunchJobModal } from '@/components/execution_jobs/launch_job_modal';
import { use_job_progress_socket } from '@/hooks/use_job_progress_socket';
import { stop_execution_job_action } from '@/lib/actions/execution_jobs_actions';
import { cn } from '@/lib/cn';
import type { PaginatedData } from '@/types/api';
import {
  type ExecutionJobSummaryItem,
  format_vn_datetime,
  get_job_status_badge,
  type RealtimeJobProgressPatch,
} from '@/types/execution';

export function ExecutionJobsClient({
  paginated_jobs,
}: {
  paginated_jobs: PaginatedData<ExecutionJobSummaryItem>;
}) {
  const router = useRouter();
  const search_params = useSearchParams();
  const { show_success, show_error } = use_toast();

  const [jobs, set_jobs] = useState<ExecutionJobSummaryItem[]>(paginated_jobs.items);
  const [filter_type, set_filter_type] = useState(search_params.get('job_type') ?? '');
  const [filter_status, set_filter_status] = useState(search_params.get('job_status') ?? '');
  const [is_launch_open, set_is_launch_open] = useState(false);
  const [stopping_job, set_stopping_job] = useState<ExecutionJobSummaryItem | null>(null);
  const [is_stopping, set_is_stopping] = useState(false);

  useEffect(() => set_jobs(paginated_jobs.items), [paginated_jobs.items]);

  const handle_progress = useCallback((patch: RealtimeJobProgressPatch) => {
    set_jobs((prev) =>
      prev.map((j) =>
        j._id === patch.job_id
          ? {
              ...j,
              job_status: patch.job_status,
              success_count: patch.success_count,
              failed_count: patch.failed_count,
            }
          : j,
      ),
    );
  }, []);

  const { is_ws_connected } = use_job_progress_socket(handle_progress);

  const handle_confirm_stop = async () => {
    if (!stopping_job || is_stopping) return;
    set_is_stopping(true);
    try {
      const res = await stop_execution_job_action(stopping_job._id);
      if (!res.success) {
        show_error(res.message);
        return;
      }
      show_success(`Đã phát lệnh Dừng khẩn cấp phiên ${stopping_job.ID}`);
      set_stopping_job(null);
      router.refresh();
    } finally {
      set_is_stopping(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <PlaySquare className="h-6 w-6 shrink-0 text-primary" />
            <h1 className="text-xl font-bold text-white sm:text-2xl">
              Phiên Chạy Tác vụ Hàng loạt (Execution Jobs)
            </h1>
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold',
                is_ws_connected ? 'bg-success-muted text-emerald-300' : 'bg-surface text-secondary',
              )}
            >
              <Wifi className="h-3 w-3 shrink-0" />
              <span>{is_ws_connected ? 'Realtime' : 'Đang kết nối'}</span>
            </span>
          </div>
          <p className="mt-1 text-sm text-secondary">
            Theo dõi tiến độ thực thi Kịch bản &amp; Cài đặt APK thời gian thực, cô lập lỗi độc lập từng máy và dừng khẩn cấp tức thì.
          </p>
        </div>

        <button
          type="button"
          onClick={() => set_is_launch_open(true)}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500"
        >
          <Play className="h-4 w-4 shrink-0" />
          <span>Khởi chạy tác vụ mới</span>
        </button>
      </div>

      <ListFilterBar
        placeholder="Tìm theo mã phiên (JOB0001), tên kịch bản hoặc gói APK..."
        extra_params={{ job_type: filter_type, job_status: filter_status }}
        on_reset_extra={() => {
          set_filter_type('');
          set_filter_status('');
        }}
        extra_filters={
          <>
            <div>
              <label className="block text-xs font-medium text-secondary">Loại tác vụ</label>
              <select value={filter_type} onChange={(e) => set_filter_type(e.target.value)} className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary">
                <option value="">Tất cả loại phiên</option>
                <option value="run_script">Chạy kịch bản tự động</option>
                <option value="install_apk">Cài đặt APK hàng loạt</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary">Trạng thái phiên</label>
              <select value={filter_status} onChange={(e) => set_filter_status(e.target.value)} className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary">
                <option value="">Tất cả trạng thái</option>
                <option value="running">Đang thực thi</option>
                <option value="pending">Chờ hàng đợi</option>
                <option value="completed">Đã hoàn thành</option>
                <option value="stopped">Đã dừng khẩn cấp</option>
                <option value="failed">Thất bại</option>
              </select>
            </div>
          </>
        }
      />

      <div className="overflow-hidden rounded-xl border border-surface-border bg-surface-card">
        {jobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <PlaySquare className="h-10 w-10 shrink-0 text-secondary-muted" />
            <h3 className="mt-3 text-sm font-semibold text-white">Chưa có phiên chạy tác vụ nào</h3>
            <p className="mt-1 max-w-md text-xs text-secondary">
              Hãy bấm &quot;Khởi chạy tác vụ mới&quot; để điều phối kịch bản tự động hoặc cài đặt gói `.apk` xuống dàn máy.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-200">
              <thead className="border-b border-surface-border bg-surface text-[11px] uppercase text-secondary">
                <tr>
                  <th className="px-4 py-3">Mã phiên</th>
                  <th className="px-4 py-3">Nội dung thực thi</th>
                  <th className="px-4 py-3">Tiến độ thiết bị</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3">Khởi tạo</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {jobs.map((job) => {
                  const badge = get_job_status_badge(job.job_status);
                  const done_count = job.success_count + job.failed_count;
                  const pct = job.total_devices > 0 ? Math.min(100, Math.round((done_count / job.total_devices) * 100)) : 0;
                  const is_active = job.job_status === 'pending' || job.job_status === 'running';

                  return (
                    <tr key={job._id} className="transition hover:bg-surface/60">
                      <td className="px-4 py-3 font-mono font-bold text-indigo-300">
                        <Link href={`/execution-jobs/${job._id}`} className="hover:underline">
                          {job.ID}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-white">
                          {job.job_type === 'run_script'
                            ? (job.script_id?.name ?? 'Kịch bản tự động')
                            : `APK: ${job.apk_id?.name ?? ''} (${job.apk_id?.version_name ?? ''})`}
                        </div>
                        <div className="text-[11px] text-secondary">
                          {job.job_type === 'run_script' ? 'Chạy kịch bản lai' : 'Cài đặt gói .apk'}
                          {job.group_id ? ` • Nhóm: ${job.group_id.name}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-between text-[11px]">
                          <span>
                            <strong className="text-emerald-300">{job.success_count} OK</strong>
                            {job.failed_count > 0 && <strong className="ml-1.5 text-red-300">{job.failed_count} lỗi</strong>}
                          </span>
                          <span className="text-secondary">{done_count}/{job.total_devices} máy</span>
                        </div>
                        <div className="mt-1 h-1.5 w-36 overflow-hidden rounded-full bg-surface">
                          <div className="h-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold', badge.cls)}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-secondary">{format_vn_datetime(job.createdAt)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link href={`/execution-jobs/${job._id}`} className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-primary hover:text-white">
                            <Eye className="h-3 w-3 shrink-0" />
                            <span>Tiến độ</span>
                          </Link>
                          <Link href={`/execution-logs?job_id=${job._id}`} className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface px-2.5 py-1 text-[11px] font-medium text-indigo-200 hover:border-primary">
                            <History className="h-3 w-3 shrink-0" />
                            <span>Nhật ký</span>
                          </Link>
                          {is_active && (
                            <button type="button" onClick={() => set_stopping_job(job)} className="inline-flex items-center gap-1 rounded-md bg-danger px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90">
                              <OctagonX className="h-3 w-3 shrink-0" />
                              <span>Dừng khẩn</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <PaginationBar pagination={paginated_jobs.pagination} />

      <LaunchJobModal is_open={is_launch_open} on_close={() => set_is_launch_open(false)} />

      <ConfirmModal
        is_open={stopping_job !== null}
        title="Dừng khẩn cấp phiên chạy"
        description={`Ngắt ngay lập tức mọi bước lệnh đang thực thi của phiên '${stopping_job?.ID ?? ''}' và giải phóng toàn bộ thiết bị về trạng thái Online?`}
        confirm_label="Dừng ngay lập tức"
        is_danger={true}
        is_loading={is_stopping}
        on_confirm={handle_confirm_stop}
        on_cancel={() => set_stopping_job(null)}
      />
    </div>
  );
}
