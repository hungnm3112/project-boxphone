'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  History,
  OctagonX,
  PlaySquare,
  Smartphone,
  Wifi,
} from 'lucide-react';
import { ConfirmModal } from '@/components/common/confirm_modal';
import { use_toast } from '@/components/common/toast_provider';
import { use_job_progress_socket } from '@/hooks/use_job_progress_socket';
import { stop_execution_job_action } from '@/lib/actions/execution_jobs_actions';
import { cn } from '@/lib/cn';
import {
  type ExecutionJobDetailItem,
  format_vn_datetime,
  get_job_status_badge,
  type RealtimeJobProgressPatch,
} from '@/types/execution';

export function ExecutionJobDetailClient({
  initial_job,
}: {
  initial_job: ExecutionJobDetailItem;
}) {
  const router = useRouter();
  const { show_success, show_error } = use_toast();

  const [job, set_job] = useState<ExecutionJobDetailItem>(initial_job);
  const [is_stop_open, set_is_stop_open] = useState(false);
  const [is_stopping, set_is_stopping] = useState(false);

  useEffect(() => set_job(initial_job), [initial_job]);

  const handle_progress = useCallback((patch: RealtimeJobProgressPatch) => {
    set_job((prev) => {
      if (prev._id !== patch.job_id) return prev;
      const next_results = patch.updated_device
        ? prev.device_results.map((dr) => {
            const dev_id =
              typeof dr.device_id === 'string' ? dr.device_id : dr.device_id._id;
            if (dev_id !== patch.updated_device?.device_id) return dr;
            return {
              ...dr,
              device_status: patch.updated_device.device_status,
              current_loop: patch.updated_device.current_loop,
              current_step: patch.updated_device.current_step,
              error_message: patch.updated_device.error_message,
            };
          })
        : prev.device_results;

      return {
        ...prev,
        job_status: patch.job_status,
        success_count: patch.success_count,
        failed_count: patch.failed_count,
        device_results: next_results,
      };
    });
  }, []);

  const { is_ws_connected } = use_job_progress_socket(handle_progress);

  const handle_confirm_stop = async () => {
    if (is_stopping) return;
    set_is_stopping(true);
    try {
      const res = await stop_execution_job_action(job._id);
      if (!res.success) {
        show_error(res.message);
        return;
      }
      show_success(`Đã dừng khẩn cấp phiên ${job.ID}`);
      set_is_stop_open(false);
      router.refresh();
    } finally {
      set_is_stopping(false);
    }
  };

  const status_badge = get_job_status_badge(job.job_status);
  const is_active = job.job_status === 'pending' || job.job_status === 'running';
  const target_label =
    job.job_type === 'run_script'
      ? `Kịch bản: ${job.script_id?.name ?? '—'}`
      : `Cài APK: ${job.apk_id?.name ?? '—'} (v${job.apk_id?.version_name ?? ''})`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <PlaySquare className="h-6 w-6 shrink-0 text-primary" />
            <h1 className="text-xl font-bold text-white sm:text-2xl">
              Chi tiết Phiên {job.ID}
            </h1>
            <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', status_badge.cls)}>
              {status_badge.label}
            </span>
            <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold', is_ws_connected ? 'bg-success-muted text-emerald-300' : 'bg-surface text-secondary')}>
              <Wifi className="h-3 w-3 shrink-0" />
              <span>{is_ws_connected ? 'Live WS' : 'Đang đồng bộ'}</span>
            </span>
          </div>
          <p className="mt-1 text-xs text-secondary sm:text-sm">
            {target_label} • Bắt đầu: {format_vn_datetime(job.started_at ?? job.createdAt)} • Kết thúc: {format_vn_datetime(job.finished_at)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <Link href="/execution-jobs" className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface-card px-3 py-2 text-xs font-medium text-slate-200 hover:border-primary hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
            <span>Danh sách phiên</span>
          </Link>
          <Link href={`/execution-logs?job_id=${job._id}`} className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/15 px-3 py-2 text-xs font-semibold text-indigo-200 hover:bg-primary/25">
            <History className="h-3.5 w-3.5 shrink-0" />
            <span>Xem Sổ Nhật ký Phiên</span>
          </Link>
          {is_active && (
            <button type="button" onClick={() => set_is_stop_open(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-danger px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90">
              <OctagonX className="h-4 w-4 shrink-0" />
              <span>Dừng khẩn cấp</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-surface-border bg-surface-card p-4">
          <span className="text-xs text-secondary">Tổng thiết bị thực thi</span>
          <div className="mt-1 text-2xl font-bold text-white">{job.total_devices} máy</div>
        </div>
        <div className="rounded-xl border border-emerald-500/30 bg-surface-card p-4">
          <span className="text-xs text-emerald-300">Hoàn thành thành công</span>
          <div className="mt-1 text-2xl font-bold text-emerald-400">{job.success_count} máy</div>
        </div>
        <div className="rounded-xl border border-red-500/30 bg-surface-card p-4">
          <span className="text-xs text-red-300">Cô lập lỗi độc lập</span>
          <div className="mt-1 text-2xl font-bold text-red-400">{job.failed_count} máy</div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {job.device_results.map((dr, idx) => {
          const dev_obj = typeof dr.device_id === 'string' ? null : dr.device_id;
          const dev_id = dev_obj?._id ?? String(dr.device_id);
          const badge = get_job_status_badge(dr.device_status);
          const slot = dev_obj?.slot_number !== null && dev_obj?.slot_number !== undefined
            ? `#${String(dev_obj.slot_number).padStart(2, '0')}`
            : `#${idx + 1}`;

          return (
            <div key={dev_id} className="flex flex-col justify-between gap-2.5 rounded-xl border border-surface-border bg-surface-card p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Smartphone className="h-4 w-4 shrink-0 text-primary" />
                  <div className="min-w-0">
                    <div className="truncate text-ellipsis text-xs font-bold text-white">
                      {slot} • {dev_obj?.name ?? dev_id}
                    </div>
                    <div className="text-[11px] text-secondary">
                      {dev_obj?.model ?? 'Android'} • {dev_obj?.ip_address ?? '—'}
                    </div>
                  </div>
                </div>
                <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold', badge.cls)}>
                  {badge.label}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-surface px-2.5 py-1.5 text-[11px]">
                <span className="text-slate-300">
                  Vòng lặp: <strong className="text-emerald-300">{dr.current_loop}</strong>
                  {job.script_id?.loop_count ? `/${job.script_id.loop_count}` : ''} • Bước:{' '}
                  <strong className="text-indigo-300">{dr.current_step}</strong>
                  {job.script_id?.total_steps ? `/${job.script_id.total_steps}` : ''}
                </span>
                <Link href={`/execution-logs?job_id=${job._id}&device_id=${dev_id}`} className="inline-flex items-center gap-1 font-semibold text-indigo-300 hover:underline">
                  <History className="h-3 w-3 shrink-0" />
                  <span>Log máy</span>
                </Link>
              </div>

              {dr.error_message && (
                <div className="rounded-lg border border-red-500/30 bg-danger-muted/50 px-2.5 py-1.5 text-[11px] text-red-200">
                  {dr.error_message}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <ConfirmModal
        is_open={is_stop_open}
        title="Xác nhận Dừng khẩn cấp"
        description={`Phát tín hiệu ngắt tức thì phiên '${job.ID}' và trả toàn bộ máy đang chạy về trạng thái Online?`}
        confirm_label="Dừng khẩn cấp"
        is_danger={true}
        is_loading={is_stopping}
        on_confirm={handle_confirm_stop}
        on_cancel={() => set_is_stop_open(false)}
      />
    </div>
  );
}
