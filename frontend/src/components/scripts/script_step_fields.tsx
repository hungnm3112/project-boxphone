'use client';

import Link from 'next/link';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Package } from 'lucide-react';
import {
  ANDROID_KEY_PRESETS,
  type ApkPackageLookup,
  create_default_script_step,
  format_bytes_mb,
  SCRIPT_ACTION_OPTIONS,
  type ScriptActionType,
  type ScriptStepFormItem,
  type StepOnErrorPolicy,
  type UiSelectorType,
} from '@/types/automation';

const PACKAGE_PRESETS: Array<{ label: string; pkg: string }> = [
  { label: 'Chrome', pkg: 'com.android.chrome' },
  { label: 'TikTok', pkg: 'com.ss.android.ugc.trill' },
  { label: 'TikTok US', pkg: 'com.zhiliaoapp.musically' },
  { label: 'Facebook', pkg: 'com.facebook.katana' },
  { label: 'YouTube', pkg: 'com.google.android.youtube' },
];

export function ScriptStepFields({
  step,
  apk_lookup,
  on_patch_step,
}: {
  step: ScriptStepFormItem;
  apk_lookup: ApkPackageLookup[];
  on_patch_step: (patch: Partial<ScriptStepFormItem>) => void;
}) {
  const handle_action_change = (next_action: ScriptActionType) => {
    const template = create_default_script_step(step.step_order, next_action);
    on_patch_step({
      ...template,
      local_key: step.local_key,
      step_order: step.step_order,
    });
  };

  const act = step.action_type;

  return (
    <div className="space-y-4 rounded-xl border border-primary/35 bg-surface-card p-4">
      <div className="flex items-center justify-between border-b border-surface-border pb-2.5">
        <span className="text-xs font-bold uppercase tracking-wide text-indigo-300">
          Cấu hình Bước #{step.step_order}
        </span>
        <span className="text-[11px] text-secondary">
          Tự động quy đổi tỷ lệ cho mọi độ phân giải
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium text-slate-200">Loại hành động *</label>
          <select
            value={act}
            onChange={(e) => handle_action_change(e.target.value as ScriptActionType)}
            className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs font-semibold text-white outline-none focus:border-primary"
          >
            {SCRIPT_ACTION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-200">Tên hiển thị trên Nhật ký *</label>
          <input
            type="text"
            required
            maxLength={150}
            value={step.name}
            onChange={(e) => on_patch_step({ name: e.target.value })}
            placeholder="Ví dụ: Mở ứng dụng TikTok"
            className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs text-white outline-none focus:border-primary"
          />
        </div>
      </div>

      {(act === 'open_app' || act === 'close_app') && (
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-200">Android Package Name *</label>
          <input
            type="text"
            required
            value={step.package_name ?? ''}
            onChange={(e) => on_patch_step({ package_name: e.target.value })}
            placeholder="com.ss.android.ugc.trill"
            className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 font-mono text-xs text-emerald-300 outline-none focus:border-primary"
          />
          <div className="flex flex-wrap gap-1.5">
            {PACKAGE_PRESETS.map((p) => (
              <button
                key={p.pkg}
                type="button"
                onClick={() => on_patch_step({ package_name: p.pkg, name: `${act === 'open_app' ? 'Mở' : 'Đóng'} ${p.label}` })}
                className="inline-flex items-center gap-1 rounded border border-surface-border bg-surface px-2 py-1 text-[11px] text-slate-300 hover:border-emerald-400 hover:text-white"
              >
                <Package className="h-3 w-3 shrink-0 text-emerald-400" />
                <span>{p.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {act === 'install_apk' && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-medium text-slate-200">Chọn Gói cài đặt từ Kho APK *</label>
            <Link href="/apk-packages" className="text-[11px] font-semibold text-indigo-300 hover:underline">
              Quản lý Kho APK
            </Link>
          </div>
          <select
            value={step.apk_id ?? ''}
            onChange={(e) => on_patch_step({ apk_id: e.target.value || null })}
            className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs text-white outline-none focus:border-primary"
          >
            <option value="">-- Chọn gói .apk đã tải lên --</option>
            {apk_lookup.map((apk) => (
              <option key={apk._id} value={apk._id}>
                {apk.name} (v{apk.version_name} • {apk.package_name} • {format_bytes_mb(apk.file_size)})
              </option>
            ))}
          </select>
        </div>
      )}

      {(act === 'tap_ratio' || act === 'swipe_ratio') && (
        <div className="space-y-2.5 rounded-lg border border-indigo-500/30 bg-surface/70 p-3">
          <p className="text-[11px] text-indigo-200">
            Mẹo: {act === 'tap_ratio' ? 'Click chuột trái' : 'Nhấn giữ & kéo chuột'} trực tiếp trên khung điện thoại mẫu bên phải để lấy tọa độ tỷ lệ chuẩn xác!
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div>
              <label className="block text-[11px] text-secondary">x_ratio (0..1)</label>
              <input type="number" step="0.0001" min={0} max={1} value={step.x_ratio ?? 0.5} onChange={(e) => on_patch_step({ x_ratio: Number(e.target.value) })} className="mt-1 w-full rounded border border-surface-border bg-surface-card px-2 py-1.5 font-mono text-xs text-emerald-300 outline-none focus:border-primary" />
            </div>
            <div>
              <label className="block text-[11px] text-secondary">y_ratio (0..1)</label>
              <input type="number" step="0.0001" min={0} max={1} value={step.y_ratio ?? 0.5} onChange={(e) => on_patch_step({ y_ratio: Number(e.target.value) })} className="mt-1 w-full rounded border border-surface-border bg-surface-card px-2 py-1.5 font-mono text-xs text-emerald-300 outline-none focus:border-primary" />
            </div>
            {act === 'swipe_ratio' && (
              <>
                <div>
                  <label className="block text-[11px] text-secondary">end_x_ratio (0..1)</label>
                  <input type="number" step="0.0001" min={0} max={1} value={step.end_x_ratio ?? 0.5} onChange={(e) => on_patch_step({ end_x_ratio: Number(e.target.value) })} className="mt-1 w-full rounded border border-surface-border bg-surface-card px-2 py-1.5 font-mono text-xs text-cyan-300 outline-none focus:border-primary" />
                </div>
                <div>
                  <label className="block text-[11px] text-secondary">end_y_ratio (0..1)</label>
                  <input type="number" step="0.0001" min={0} max={1} value={step.end_y_ratio ?? 0.25} onChange={(e) => on_patch_step({ end_y_ratio: Number(e.target.value) })} className="mt-1 w-full rounded border border-surface-border bg-surface-card px-2 py-1.5 font-mono text-xs text-cyan-300 outline-none focus:border-primary" />
                </div>
              </>
            )}
          </div>
          {act === 'swipe_ratio' && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <button type="button" onClick={() => on_patch_step({ x_ratio: 0.5, y_ratio: 0.78, end_x_ratio: 0.5, end_y_ratio: 0.24, name: 'Vuốt lướt lên' })} className="inline-flex items-center gap-1 rounded border border-surface-border bg-surface-card px-2 py-1 text-[11px] text-sky-300 hover:border-sky-400"><ArrowUp className="h-3 w-3 shrink-0" /><span>Lướt lên</span></button>
              <button type="button" onClick={() => on_patch_step({ x_ratio: 0.5, y_ratio: 0.25, end_x_ratio: 0.5, end_y_ratio: 0.78, name: 'Vuốt kéo xuống' })} className="inline-flex items-center gap-1 rounded border border-surface-border bg-surface-card px-2 py-1 text-[11px] text-sky-300 hover:border-sky-400"><ArrowDown className="h-3 w-3 shrink-0" /><span>Kéo xuống</span></button>
              <button type="button" onClick={() => on_patch_step({ x_ratio: 0.85, y_ratio: 0.5, end_x_ratio: 0.15, end_y_ratio: 0.5, name: 'Vuốt sang trái' })} className="inline-flex items-center gap-1 rounded border border-surface-border bg-surface-card px-2 py-1 text-[11px] text-sky-300 hover:border-sky-400"><ArrowLeft className="h-3 w-3 shrink-0" /><span>Sang trái</span></button>
              <button type="button" onClick={() => on_patch_step({ x_ratio: 0.15, y_ratio: 0.5, end_x_ratio: 0.85, end_y_ratio: 0.5, name: 'Vuốt sang phải' })} className="inline-flex items-center gap-1 rounded border border-surface-border bg-surface-card px-2 py-1 text-[11px] text-sky-300 hover:border-sky-400"><ArrowRight className="h-3 w-3 shrink-0" /><span>Sang phải</span></button>
              <div className="ml-auto flex items-center gap-1.5 text-[11px]">
                <span className="text-secondary">Thời lượng vuốt (ms):</span>
                <input type="number" min={50} max={10000} value={step.duration_ms} onChange={(e) => on_patch_step({ duration_ms: Number(e.target.value) })} className="w-20 rounded border border-surface-border bg-surface-card px-2 py-1 text-xs text-white" />
              </div>
            </div>
          )}
        </div>
      )}

      {act === 'tap_selector' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-200">Tiêu chí UIAutomator *</label>
            <select
              value={step.selector_type ?? 'text'}
              onChange={(e) => on_patch_step({ selector_type: e.target.value as UiSelectorType })}
              className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs text-white outline-none focus:border-primary"
            >
              <option value="text">Theo chữ hiển thị (text)</option>
              <option value="resource_id">Theo mã ID (resource-id)</option>
              <option value="content_desc">Theo mô tả (content-desc)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-200">Giá trị cần tìm *</label>
            <input
              type="text"
              required
              maxLength={300}
              value={step.selector_value ?? ''}
              onChange={(e) => on_patch_step({ selector_value: e.target.value })}
              placeholder="Ví dụ: Đăng nhập hoặc com.app:id/btn_ok"
              className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs text-amber-200 outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-200">Timeout dò tìm (ms)</label>
            <input
              type="number"
              min={500}
              max={120000}
              value={step.timeout_ms}
              onChange={(e) => on_patch_step({ timeout_ms: Number(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs text-white outline-none focus:border-primary"
            />
          </div>
        </div>
      )}

      {act === 'input_text' && (
        <div>
          <label className="block text-xs font-medium text-slate-200">Văn bản Tiếng Việt Unicode / URL cần nhập *</label>
          <textarea
            rows={2}
            required
            maxLength={2000}
            value={step.input_text ?? ''}
            onChange={(e) => on_patch_step({ input_text: e.target.value })}
            placeholder="Nhập chuỗi Tiếng Việt có dấu đầy đủ (ví dụ: Xin chào hệ thống BoxPhone Việt Nam)..."
            className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs text-white outline-none focus:border-primary"
          />
        </div>
      )}

      {act === 'key_event' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-200">Chọn nhanh phím Android</label>
            <select
              value={ANDROID_KEY_PRESETS.some((k) => k.code === step.key_code) ? String(step.key_code) : ''}
              onChange={(e) => {
                if (e.target.value) on_patch_step({ key_code: Number(e.target.value) });
              }}
              className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs text-white outline-none focus:border-primary"
            >
              <option value="">-- Phím tùy chỉnh --</option>
              {ANDROID_KEY_PRESETS.map((k) => (
                <option key={k.code} value={k.code}>{k.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-200">Mã key_code số nguyên (1..350) *</label>
            <input
              type="number"
              min={1}
              max={350}
              value={step.key_code ?? 3}
              onChange={(e) => on_patch_step({ key_code: Number(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs text-white outline-none focus:border-primary"
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 border-t border-surface-border pt-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium text-slate-200">
            {act === 'wait' ? 'Thời gian tạm chờ (delay_ms) *' : 'Nghỉ chờ sau khi xong bước (delay_ms)'}
          </label>
          <input
            type="number"
            min={0}
            max={600000}
            value={step.delay_ms}
            onChange={(e) => on_patch_step({ delay_ms: Number(e.target.value) })}
            className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs text-white outline-none focus:border-primary"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-200">Xử lý khi bước này gặp lỗi trên máy</label>
          <select
            value={step.on_error}
            onChange={(e) => on_patch_step({ on_error: e.target.value as StepOnErrorPolicy })}
            className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs text-white outline-none focus:border-primary"
          >
            <option value="stop_device">Dừng riêng máy bị lỗi (Các máy khác chạy tiếp)</option>
            <option value="continue">Ghi cảnh báo Log và bỏ qua sang bước kế tiếp</option>
          </select>
        </div>
      </div>
    </div>
  );
}
