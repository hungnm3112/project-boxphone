'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckSquare,
  FileCode2,
  Loader2,
  Package,
  Play,
  Square,
  X,
} from 'lucide-react';
import { use_toast } from '@/components/common/toast_provider';
import {
  create_execution_job_action,
  fetch_execution_lookups_action,
} from '@/lib/actions/execution_jobs_actions';
import { cn } from '@/lib/cn';
import type {
  ExecutionJobType,
  ExecutionLaunchLookups,
} from '@/types/execution';

export function LaunchJobModal({
  is_open,
  default_job_type = 'run_script',
  default_script_id = '',
  default_apk_id = '',
  default_device_ids = [],
  on_close,
}: {
  is_open: boolean;
  default_job_type?: ExecutionJobType;
  default_script_id?: string;
  default_apk_id?: string;
  default_device_ids?: string[];
  on_close: () => void;
}) {
  const router = useRouter();
  const { show_success, show_error } = use_toast();

  const [lookups, set_lookups] = useState<ExecutionLaunchLookups | null>(null);
  const [is_loading_lookups, set_is_loading_lookups] = useState(false);
  const [job_type, set_job_type] = useState<ExecutionJobType>(default_job_type);
  const [script_id, set_script_id] = useState(default_script_id);
  const [apk_id, set_apk_id] = useState(default_apk_id);
  const [target_mode, set_target_mode] = useState<'devices' | 'group'>('devices');
  const [group_id, set_group_id] = useState('');
  const [picked_device_ids, set_picked_device_ids] = useState<string[]>([]);
  const [is_submitting, set_is_submitting] = useState(false);

  useEffect(() => {
    if (!is_open) return;
    set_job_type(default_job_type);
    set_script_id(default_script_id);
    set_apk_id(default_apk_id);
    set_target_mode('devices');
    set_group_id('');
    set_picked_device_ids(default_device_ids);

    set_is_loading_lookups(true);
    void fetch_execution_lookups_action()
      .then((data) => {
        set_lookups(data);
        if (!default_script_id && data.scripts[0]) {
          set_script_id(data.scripts[0]._id);
        }
        if (!default_apk_id && data.apks[0]) {
          set_apk_id(data.apks[0]._id);
        }
        if (default_device_ids.length === 0) {
          const online = data.devices
            .filter((d) => d.connection_status === 'online')
            .map((d) => d._id);
          set_picked_device_ids(online);
        }
      })
      .finally(() => set_is_loading_lookups(false));
  }, [
    is_open,
    default_job_type,
    default_script_id,
    default_apk_id,
    default_device_ids,
  ]);

  const ready_devices = useMemo(
    () => (lookups?.devices ?? []).filter((d) => d.connection_status === 'online'),
    [lookups],
  );
  const picked_set = useMemo(() => new Set(picked_device_ids), [picked_device_ids]);

  if (!is_open) return null;

  const toggle_device = (id: string) => {
    set_picked_device_ids((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handle_submit = async (evt: FormEvent) => {
    evt.preventDefault();
    if (is_submitting) return;

    if (job_type === 'run_script' && !script_id) {
      show_error('Vui lòng chọn Kịch bản tự động cần chạy');
      return;
    }
    if (job_type === 'install_apk' && !apk_id) {
      show_error('Vui lòng chọn Gói ứng dụng APK cần cài đặt');
      return;
    }
    if (target_mode === 'group' && !group_id) {
      show_error('Vui lòng chọn Nhóm thiết bị đích');
      return;
    }
    if (target_mode === 'devices' && picked_device_ids.length === 0) {
      show_error('Vui lòng chọn ít nhất 1 thiết bị Online để thực thi');
      return;
    }

    set_is_submitting(true);
    try {
      const res = await create_execution_job_action({
        job_type,
        script_id: job_type === 'run_script' ? script_id : null,
        apk_id: job_type === 'install_apk' ? apk_id : null,
        group_id: target_mode === 'group' ? group_id : null,
        target_device_ids: target_mode === 'devices' ? picked_device_ids : undefined,
      });

      if (!res.success) {
        show_error(res.message);
        return;
      }

      show_success(
        `Đã khởi chạy phiên ${res.data.ID} trên ${res.data.total_devices} máy`,
      );
      on_close();
      router.push(`/execution-jobs/${res.data.job_id}`);
      router.refresh();
    } finally {
      set_is_submitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
      <div className="w-full max-w-xl rounded-2xl border border-surface-border bg-surface-card p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-surface-border pb-3">
          <h3 className="text-base font-bold text-white">
            Khởi chạy Phiên Tác vụ Hàng loạt (Queue Worker JOB-02)
          </h3>
          <button
            type="button"
            disabled={is_submitting}
            onClick={on_close}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-secondary hover:bg-surface hover:text-white"
          >
            <X className="h-4 w-4 shrink-0" />
            <span>Đóng</span>
          </button>
        </div>

        {is_loading_lookups ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-secondary">
            <Loader2 className="h-5 w-5 shrink-0 animate-spin text-primary" />
            <span>Đang nạp danh sách Kịch bản, Kho APK &amp; Thiết bị Online...</span>
          </div>
        ) : (
          <form onSubmit={handle_submit} className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => set_job_type('run_script')}
                className={cn(
                  'inline-flex items-center justify-center gap-2 rounded-lg border py-2.5 text-xs font-semibold transition',
                  job_type === 'run_script'
                    ? 'border-primary bg-primary/20 text-white'
                    : 'border-surface-border bg-surface text-secondary hover:text-white',
                )}
              >
                <FileCode2 className="h-4 w-4 shrink-0 text-indigo-300" />
                <span>Chạy Kịch bản tự động</span>
              </button>
              <button
                type="button"
                onClick={() => set_job_type('install_apk')}
                className={cn(
                  'inline-flex items-center justify-center gap-2 rounded-lg border py-2.5 text-xs font-semibold transition',
                  job_type === 'install_apk'
                    ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                    : 'border-surface-border bg-surface text-secondary hover:text-white',
                )}
              >
                <Package className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Cài đặt Gói APK hàng loạt</span>
              </button>
            </div>

            {job_type === 'run_script' ? (
              <div>
                <label className="block text-xs font-medium text-slate-200">Chọn Kịch bản thực thi *</label>
                <select value={script_id} onChange={(e) => set_script_id(e.target.value)} className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs text-white outline-none focus:border-primary">
                  <option value="">-- Chọn kịch bản --</option>
                  {(lookups?.scripts ?? []).map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name} ({s.total_steps} bước • lặp x{s.loop_count})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-200">Chọn Gói APK cài đặt (Tối đa 6 luồng đẩy LAN đồng thời) *</label>
                <select value={apk_id} onChange={(e) => set_apk_id(e.target.value)} className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs text-white outline-none focus:border-primary">
                  <option value="">-- Chọn gói .apk --</option>
                  {(lookups?.apks ?? []).map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.name} (v{a.version_name} • {a.package_name})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => set_target_mode('devices')} className={cn('rounded px-2.5 py-1 font-semibold', target_mode === 'devices' ? 'bg-primary text-white' : 'bg-surface text-secondary')}>
                    <span>Chọn máy lẻ ({picked_device_ids.length})</span>
                  </button>
                  <button type="button" onClick={() => set_target_mode('group')} className={cn('rounded px-2.5 py-1 font-semibold', target_mode === 'group' ? 'bg-primary text-white' : 'bg-surface text-secondary')}>
                    <span>Chạy theo Nhóm máy</span>
                  </button>
                </div>

                {target_mode === 'devices' && (
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => set_picked_device_ids(ready_devices.map((d) => d._id))} className="inline-flex items-center gap-1 rounded border border-surface-border bg-surface px-2 py-0.5 text-[11px] text-emerald-300 hover:border-emerald-400">
                      <CheckSquare className="h-3 w-3 shrink-0" />
                      <span>Tất cả rảnh ({ready_devices.length})</span>
                    </button>
                    <button type="button" onClick={() => set_picked_device_ids([])} className="inline-flex items-center gap-1 rounded border border-surface-border bg-surface px-2 py-0.5 text-[11px] text-secondary hover:text-white">
                      <Square className="h-3 w-3 shrink-0" />
                      <span>Bỏ</span>
                    </button>
                  </div>
                )}
              </div>

              {target_mode === 'group' ? (
                <select value={group_id} onChange={(e) => set_group_id(e.target.value)} className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs text-white outline-none focus:border-primary">
                  <option value="">-- Chọn nhóm thiết bị --</option>
                  {(lookups?.groups ?? []).map((g) => (
                    <option key={g._id} value={g._id}>{g.name}</option>
                  ))}
                </select>
              ) : (
                <div className="grid max-h-48 grid-cols-2 gap-1.5 overflow-y-auto rounded-lg border border-surface-border bg-surface p-2 sm:grid-cols-3">
                  {ready_devices.map((dev) => {
                    const checked = picked_set.has(dev._id);
                    return (
                      <button
                        key={dev._id}
                        type="button"
                        onClick={() => toggle_device(dev._id)}
                        className={cn(
                          'flex items-center gap-1.5 rounded border px-2 py-1.5 text-left text-[11px] transition',
                          checked ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200' : 'border-surface-border bg-surface-card text-slate-300 hover:text-white',
                        )}
                      >
                        {checked ? <CheckSquare className="h-3 w-3 shrink-0 text-emerald-400" /> : <Square className="h-3 w-3 shrink-0 text-secondary" />}
                        <span className="truncate text-ellipsis">
                          {dev.slot_number !== null ? `#${String(dev.slot_number).padStart(2, '0')} ` : ''}
                          {dev.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-surface-border pt-3.5">
              <button type="button" disabled={is_submitting} onClick={on_close} className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface px-3.5 py-2 text-xs font-medium text-slate-200 hover:text-white">
                <X className="h-3.5 w-3.5 shrink-0" />
                <span>Hủy</span>
              </button>
              <button type="submit" disabled={is_submitting} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60">
                {is_submitting ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" /> : <Play className="h-3.5 w-3.5 shrink-0" />}
                <span>Đưa vào Hàng đợi Chạy Ngay</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
