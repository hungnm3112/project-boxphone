'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { History, ShieldCheck, X } from 'lucide-react';
import { ListFilterBar } from '@/components/common/list_filter_bar';
import { PaginationBar } from '@/components/common/pagination_bar';
import { cn } from '@/lib/cn';
import type { PaginatedData } from '@/types/api';
import type { DeviceLookupItem } from '@/types/devices';
import {
  type ExecutionLogItem,
  format_vn_datetime,
  get_log_status_badge,
  type ScriptLookupOption,
} from '@/types/execution';

export function ExecutionLogsClient({
  paginated_logs,
  device_lookup,
  script_lookup,
}: {
  paginated_logs: PaginatedData<ExecutionLogItem>;
  device_lookup: DeviceLookupItem[];
  script_lookup: ScriptLookupOption[];
}) {
  const router = useRouter();
  const search_params = useSearchParams();

  const [filter_status, set_filter_status] = useState(
    search_params.get('log_status') ?? '',
  );
  const [filter_device, set_filter_device] = useState(
    search_params.get('device_id') ?? '',
  );
  const [filter_script, set_filter_script] = useState(
    search_params.get('script_id') ?? '',
  );
  const active_job_id = search_params.get('job_id') ?? '';

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <History className="h-6 w-6 shrink-0 text-primary" />
            <h1 className="text-xl font-bold text-white sm:text-2xl">
              Sổ Nhật ký Thực thi Bất biến (Execution Logs)
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>SoD Chỉ Đọc (Bất biến)</span>
            </span>
          </div>
          <p className="mt-1 text-sm text-secondary">
            Ghi nhận độc lập từng bước lệnh, thời lượng `duration_ms` và chi tiết lỗi ADB / `UIAutomator` của từng thiết bị.
          </p>
        </div>

        {active_job_id && (
          <button
            type="button"
            onClick={() => router.push('/execution-logs')}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-indigo-400/40 bg-indigo-500/15 px-3 py-2 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25"
          >
            <X className="h-3.5 w-3.5 shrink-0" />
            <span>Bỏ lọc riêng theo Phiên chạy</span>
          </button>
        )}
      </div>

      <ListFilterBar
        placeholder="Tìm theo nội dung thông báo bước chạy..."
        extra_params={{
          job_id: active_job_id,
          log_status: filter_status,
          device_id: filter_device,
          script_id: filter_script,
        }}
        on_reset_extra={() => {
          set_filter_status('');
          set_filter_device('');
          set_filter_script('');
        }}
        extra_filters={
          <>
            <div>
              <label className="block text-xs font-medium text-secondary">Kết quả bước</label>
              <select value={filter_status} onChange={(e) => set_filter_status(e.target.value)} className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary">
                <option value="">Tất cả kết quả</option>
                <option value="success">Thành công (Success)</option>
                <option value="failed">Thất bại (Failed)</option>
                <option value="skipped">Bỏ qua lỗi (Skipped)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary">Thiết bị BoxPhone</label>
              <select value={filter_device} onChange={(e) => set_filter_device(e.target.value)} className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary">
                <option value="">Tất cả thiết bị</option>
                {device_lookup.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.slot_number !== null ? `#${String(d.slot_number).padStart(2, '0')} ` : ''}
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary">Kịch bản</label>
              <select value={filter_script} onChange={(e) => set_filter_script(e.target.value)} className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary">
                <option value="">Tất cả kịch bản</option>
                {script_lookup.map((s) => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
            </div>
          </>
        }
      />

      <div className="overflow-hidden rounded-xl border border-surface-border bg-surface-card">
        {paginated_logs.items.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <History className="h-10 w-10 shrink-0 text-secondary-muted" />
            <h3 className="mt-3 text-sm font-semibold text-white">Chưa có bản ghi nhật ký thực thi nào khớp bộ lọc</h3>
            <p className="mt-1 max-w-md text-xs text-secondary">
              Khi Queue Worker `JOB-02` thực thi bước lệnh trên thiết bị, từng dòng đối soát sẽ xuất hiện tại đây.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-200">
              <thead className="border-b border-surface-border bg-surface text-[11px] uppercase text-secondary">
                <tr>
                  <th className="px-3.5 py-3">Thời gian</th>
                  <th className="px-3.5 py-3">Phiên</th>
                  <th className="px-3.5 py-3">Thiết bị</th>
                  <th className="px-3.5 py-3">Vòng / Bước</th>
                  <th className="px-3.5 py-3">Kết quả</th>
                  <th className="px-3.5 py-3">Thời lượng</th>
                  <th className="px-3.5 py-3">Nội dung chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {paginated_logs.items.map((log) => {
                  const badge = get_log_status_badge(log.log_status);
                  const slot = log.device?.slot_number !== null && log.device?.slot_number !== undefined
                    ? `#${String(log.device.slot_number).padStart(2, '0')} `
                    : '';

                  return (
                    <tr key={log._id} className="transition hover:bg-surface/60">
                      <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-[11px] text-secondary">
                        {format_vn_datetime(log.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 font-mono font-bold text-indigo-300">
                        <Link href={`/execution-jobs/${log.job_id}`} className="hover:underline">
                          {log.job_code ?? 'Phiên'}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 font-medium text-white">
                        {slot}{log.device?.name ?? '—'}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-[11px] text-slate-300">
                        Lặp {log.loop_index} • B{log.step_order} ({log.action_type})
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5">
                        <span className={cn('inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold', badge.cls)}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-[11px] text-emerald-300">
                        {log.duration_ms}ms
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="text-slate-100">{log.message}</div>
                        {log.error_detail && (
                          <div className="mt-0.5 text-[11px] text-red-300">{log.error_detail}</div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <PaginationBar pagination={paginated_logs.pagination} />
    </div>
  );
}
