export const MAX_APK_UPLOAD_BYTES = 300 * 1024 * 1024; // 300 MB

export type ScriptActionType =
  | 'open_app'
  | 'close_app'
  | 'install_apk'
  | 'tap_ratio'
  | 'swipe_ratio'
  | 'tap_selector'
  | 'input_text'
  | 'key_event'
  | 'wait';

export type UiSelectorType = 'text' | 'resource_id' | 'content_desc';
export type StepOnErrorPolicy = 'stop_device' | 'continue';

export interface ApkPackageLookup {
  _id: string;
  name: string;
  package_name: string;
  version_name: string;
  file_name: string;
  file_size: number;
}

export interface ApkPackageItem extends ApkPackageLookup {
  file_path: string;
  description: string | null;
  status: number;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateApkMetadataPayload {
  name: string;
  package_name: string;
  version_name: string;
  description: string | null;
}

export interface ScriptStepFormItem {
  local_key: string;
  step_order: number;
  name: string;
  action_type: ScriptActionType;
  x_ratio: number | null;
  y_ratio: number | null;
  end_x_ratio: number | null;
  end_y_ratio: number | null;
  duration_ms: number;
  selector_type: UiSelectorType | null;
  selector_value: string | null;
  input_text: string | null;
  key_code: number | null;
  package_name: string | null;
  apk_id: string | null;
  delay_ms: number;
  timeout_ms: number;
  on_error: StepOnErrorPolicy;
}

export type ScriptStepPayload = Omit<ScriptStepFormItem, 'local_key'>;

export interface ScriptSummaryItem {
  _id: string;
  name: string;
  description: string | null;
  loop_count: number;
  total_steps: number;
  status: number;
  createdAt: string;
  updatedAt: string;
}

export interface ScriptDetailItem extends ScriptSummaryItem {
  steps: ScriptStepPayload[];
}

export interface SaveScriptPayload {
  name: string;
  description: string | null;
  loop_count: number;
  steps: ScriptStepPayload[];
}

export const SCRIPT_ACTION_OPTIONS: Array<{
  value: ScriptActionType;
  label: string;
  badge_cls: string;
}> = [
  { value: 'open_app', label: 'Mở ứng dụng (Package)', badge_cls: 'bg-emerald-500/20 text-emerald-300' },
  { value: 'close_app', label: 'Đóng ứng dụng (Force-stop)', badge_cls: 'bg-rose-500/20 text-rose-300' },
  { value: 'install_apk', label: 'Cài đặt gói APK từ kho', badge_cls: 'bg-cyan-500/20 text-cyan-300' },
  { value: 'tap_ratio', label: 'Chạm tọa độ tỷ lệ (x, y)', badge_cls: 'bg-indigo-500/20 text-indigo-300' },
  { value: 'swipe_ratio', label: 'Vuốt màn hình tỷ lệ', badge_cls: 'bg-sky-500/20 text-sky-300' },
  { value: 'tap_selector', label: 'Chạm phần tử UIAutomator XML', badge_cls: 'bg-amber-500/20 text-amber-300' },
  { value: 'input_text', label: 'Nhập văn bản Tiếng Việt Unicode', badge_cls: 'bg-purple-500/20 text-purple-300' },
  { value: 'key_event', label: 'Nhấn phím cứng Android', badge_cls: 'bg-slate-700 text-slate-200' },
  { value: 'wait', label: 'Tạm chờ nghỉ (Wait)', badge_cls: 'bg-slate-800 text-secondary' },
];

export const ANDROID_KEY_PRESETS: Array<{ code: number; label: string }> = [
  { code: 3, label: '3 — Phím Home (Màn hình chính)' },
  { code: 4, label: '4 — Phím Back (Quay lại)' },
  { code: 187, label: '187 — Phím Đa nhiệm (Recent Apps)' },
  { code: 66, label: '66 — Phím Enter (Xác nhận / Tìm kiếm)' },
  { code: 67, label: '67 — Phím Backspace (Xóa ký tự)' },
  { code: 224, label: '224 — Đánh thức sáng màn hình (Wake)' },
  { code: 26, label: '26 — Phím Nguồn (Power)' },
  { code: 24, label: '24 — Tăng âm lượng (+)' },
  { code: 25, label: '25 — Giảm âm lượng (-)' },
];

export function format_bytes_mb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(2)} MB` : `${(bytes / 1024).toFixed(1)} KB`;
}

export function create_default_script_step(
  step_order: number,
  action_type: ScriptActionType = 'open_app',
): ScriptStepFormItem {
  return {
    local_key: `step-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    step_order,
    name:
      SCRIPT_ACTION_OPTIONS.find((o) => o.value === action_type)?.label ??
      `Bước ${step_order}`,
    action_type,
    x_ratio: action_type === 'tap_ratio' || action_type === 'swipe_ratio' ? 0.5 : null,
    y_ratio:
      action_type === 'tap_ratio'
        ? 0.5
        : action_type === 'swipe_ratio'
          ? 0.78
          : null,
    end_x_ratio: action_type === 'swipe_ratio' ? 0.5 : null,
    end_y_ratio: action_type === 'swipe_ratio' ? 0.25 : null,
    duration_ms: 320,
    selector_type: action_type === 'tap_selector' ? 'text' : null,
    selector_value: action_type === 'tap_selector' ? '' : null,
    input_text: action_type === 'input_text' ? '' : null,
    key_code: action_type === 'key_event' ? 3 : null,
    package_name:
      action_type === 'open_app' || action_type === 'close_app'
        ? 'com.android.chrome'
        : null,
    apk_id: null,
    delay_ms: 1500,
    timeout_ms: 10000,
    on_error: 'stop_device',
  };
}
