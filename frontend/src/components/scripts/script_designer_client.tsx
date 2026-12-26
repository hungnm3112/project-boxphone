'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Copy,
  FileCode2,
  Loader2,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { use_toast } from '@/components/common/toast_provider';
import { ScriptScreenRatioPicker } from '@/components/scripts/script_screen_ratio_picker';
import { ScriptStepFields } from '@/components/scripts/script_step_fields';
import {
  create_script_action,
  update_script_action,
} from '@/lib/actions/scripts_actions';
import { cn } from '@/lib/cn';
import {
  type ApkPackageLookup,
  create_default_script_step,
  SCRIPT_ACTION_OPTIONS,
  type ScriptDetailItem,
  type ScriptStepFormItem,
  type ScriptStepPayload,
} from '@/types/automation';
import type { DeviceLookupItem } from '@/types/devices';

function reindex_steps(list: ScriptStepFormItem[]): ScriptStepFormItem[] {
  return list.map((item, idx) => ({ ...item, step_order: idx + 1 }));
}

function hydrate_initial_steps(script: ScriptDetailItem | null): ScriptStepFormItem[] {
  if (!script || script.steps.length === 0) {
    return [create_default_script_step(1, 'open_app')];
  }
  return script.steps.map((s, idx) => ({
    ...s,
    step_order: idx + 1,
    local_key: `init-${idx}-${s.action_type}`,
  }));
}

export function ScriptDesignerClient({
  initial_script,
  apk_lookup,
  online_devices,
}: {
  initial_script: ScriptDetailItem | null;
  apk_lookup: ApkPackageLookup[];
  online_devices: DeviceLookupItem[];
}) {
  const router = useRouter();
  const { show_success, show_error } = use_toast();

  const [name, set_name] = useState(initial_script?.name ?? '');
  const [description, set_description] = useState(initial_script?.description ?? '');
  const [loop_count, set_loop_count] = useState(initial_script?.loop_count ?? 1);
  const [steps, set_steps] = useState<ScriptStepFormItem[]>(() =>
    hydrate_initial_steps(initial_script),
  );
  const [active_key, set_active_key] = useState<string>(
    () => steps[0]?.local_key ?? '',
  );
  const [is_saving, set_is_saving] = useState(false);

  const active_step =
    steps.find((s) => s.local_key === active_key) ?? steps[0] ?? null;

  const patch_active_step = (patch: Partial<ScriptStepFormItem>) => {
    if (!active_step) return;
    set_steps((prev) =>
      prev.map((item) =>
        item.local_key === active_step.local_key ? { ...item, ...patch } : item,
      ),
    );
  };

  const handle_add_step = () => {
    if (steps.length >= 200) {
      show_error('Kịch bản tối đa 200 bước lệnh');
      return;
    }
    const created = create_default_script_step(steps.length + 1, 'tap_ratio');
    set_steps((prev) => [...prev, created]);
    set_active_key(created.local_key);
  };

  const handle_duplicate_step = (idx: number) => {
    if (steps.length >= 200) return;
    const src = steps[idx];
    const cloned: ScriptStepFormItem = {
      ...src,
      local_key: `dup-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: `${src.name} (Bản sao)`,
    };
    const next = [...steps];
    next.splice(idx + 1, 0, cloned);
    set_steps(reindex_steps(next));
    set_active_key(cloned.local_key);
  };

  const handle_move_step = (idx: number, dir: -1 | 1) => {
    const target_idx = idx + dir;
    if (target_idx < 0 || target_idx >= steps.length) return;
    const next = [...steps];
    const [moved] = next.splice(idx, 1);
    next.splice(target_idx, 0, moved);
    set_steps(reindex_steps(next));
  };

  const handle_remove_step = (idx: number) => {
    if (steps.length <= 1) {
      show_error('Kịch bản phải có ít nhất 1 bước lệnh');
      return;
    }
    const removed = steps[idx];
    const next = reindex_steps(steps.filter((_, i) => i !== idx));
    set_steps(next);
    if (active_step?.local_key === removed.local_key) {
      set_active_key(next[Math.max(0, idx - 1)]?.local_key ?? '');
    }
  };

  const handle_submit = async (evt: FormEvent) => {
    evt.preventDefault();
    if (is_saving) return;

    const clean_steps: ScriptStepPayload[] = reindex_steps(steps).map(
      ({ local_key: _unused, ...rest }) => {
        void _unused;
        return rest;
      },
    );

    set_is_saving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        loop_count: Math.max(1, Math.min(1000, Math.round(loop_count))),
        steps: clean_steps,
      };

      const res = initial_script
        ? await update_script_action(initial_script._id, payload)
        : await create_script_action(payload);

      if (!res.success) {
        show_error(res.message);
        return;
      }

      show_success(
        initial_script
          ? `Đã lưu kịch bản '${res.data.name}'`
          : `Đã tạo kịch bản '${res.data.name}' (${res.data.total_steps} bước)`,
      );
      router.push('/scripts');
      router.refresh();
    } finally {
      set_is_saving(false);
    }
  };

  return (
    <form onSubmit={handle_submit} className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <FileCode2 className="h-6 w-6 shrink-0 text-primary" />
            <h1 className="text-xl font-bold text-white sm:text-2xl">
              {initial_script ? `Thiết kế: ${initial_script.name}` : 'Tạo Kịch bản Tự động Mới'}
            </h1>
          </div>
          <p className="mt-0.5 text-xs text-secondary">
            Sắp xếp trình tự bước lệnh và click trực tiếp lên màn hình điện thoại mẫu bên phải để chấm tọa độ tỷ lệ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <Link
            href="/scripts"
            className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface-card px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-primary hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
            <span>Quay lại</span>
          </Link>
          <button
            type="submit"
            disabled={is_saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {is_saving ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{initial_script ? 'Lưu cập nhật kịch bản' : 'Lưu kịch bản mới'}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col items-start gap-4 xl:flex-row">
        <div className="min-w-0 w-full grow space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-surface-border bg-surface-card p-4 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-200">Tên kịch bản tự động *</label>
              <input type="text" required minLength={2} maxLength={150} value={name} onChange={(e) => set_name(e.target.value)} placeholder="Ví dụ: Kịch bản Mở TikTok & Tương tác Tiếng Việt" className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs text-white outline-none focus:border-primary" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-200">Số vòng lặp *</label>
              <input type="number" required min={1} max={1000} value={loop_count} onChange={(e) => set_loop_count(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs font-bold text-emerald-300 outline-none focus:border-primary" />
            </div>
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-200">Mô tả kịch bản</label>
              <input type="text" maxLength={500} value={description} onChange={(e) => set_description(e.target.value)} placeholder="Ghi chú phạm vi dòng máy hoặc tài khoản..." className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs text-white outline-none focus:border-primary" />
            </div>
          </div>

          <div className="rounded-xl border border-surface-border bg-surface-card p-3.5">
            <div className="flex items-center justify-between pb-2.5">
              <span className="text-xs font-bold text-white">Chuỗi bước lệnh tuần tự ({steps.length} bước)</span>
              <button type="button" onClick={handle_add_step} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500">
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span>Thêm bước lệnh</span>
              </button>
            </div>

            <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
              {steps.map((st, idx) => {
                const meta = SCRIPT_ACTION_OPTIONS.find((o) => o.value === st.action_type);
                const selected = active_step?.local_key === st.local_key;
                return (
                  <div
                    key={st.local_key}
                    onClick={() => set_active_key(st.local_key)}
                    className={cn(
                      'flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition',
                      selected ? 'border-primary bg-primary/15 text-white' : 'border-surface-border bg-surface text-slate-300 hover:border-slate-600',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="inline-flex h-5 w-6 shrink-0 items-center justify-center rounded bg-slate-800 text-[11px] font-bold text-indigo-300">
                        {st.step_order}
                      </span>
                      <span className={cn('shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold', meta?.badge_cls)}>
                        {st.action_type}
                      </span>
                      <span className="truncate text-ellipsis font-medium">{st.name}</span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button type="button" disabled={idx === 0} onClick={() => handle_move_step(idx, -1)} className="inline-flex items-center gap-0.5 rounded border border-surface-border bg-surface-card px-1.5 py-0.5 text-[10px] hover:text-white disabled:opacity-30"><ArrowUp className="h-3 w-3 shrink-0" /><span>Lên</span></button>
                      <button type="button" disabled={idx === steps.length - 1} onClick={() => handle_move_step(idx, 1)} className="inline-flex items-center gap-0.5 rounded border border-surface-border bg-surface-card px-1.5 py-0.5 text-[10px] hover:text-white disabled:opacity-30"><ArrowDown className="h-3 w-3 shrink-0" /><span>Xuống</span></button>
                      <button type="button" onClick={() => handle_duplicate_step(idx)} className="inline-flex items-center gap-0.5 rounded border border-surface-border bg-surface-card px-1.5 py-0.5 text-[10px] text-emerald-300 hover:border-emerald-400"><Copy className="h-3 w-3 shrink-0" /><span>Nhân</span></button>
                      <button type="button" onClick={() => handle_remove_step(idx)} className="inline-flex items-center gap-0.5 rounded bg-danger-muted px-1.5 py-0.5 text-[10px] text-red-200 hover:bg-danger hover:text-white"><Trash2 className="h-3 w-3 shrink-0" /><span>Xóa</span></button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {active_step && (
            <ScriptStepFields
              step={active_step}
              apk_lookup={apk_lookup}
              on_patch_step={patch_active_step}
            />
          )}
        </div>

        <ScriptScreenRatioPicker
          online_devices={online_devices}
          active_step={active_step}
          on_pick_coordinates={patch_active_step}
        />
      </div>
    </form>
  );
}
