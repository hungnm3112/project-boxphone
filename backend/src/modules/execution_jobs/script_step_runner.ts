import { AdbInputExecutor } from '../adb/adb_input_executor';
import {
  build_unicode_paste_shell_command,
  map_ratio_to_device_pixel,
} from '../device_commands/coordinate_mapper';
import { FilesService } from '../files/files_service';
import { ScriptStep } from '../scripts/schemas/script_schema';
import { find_uiautomator_node_center } from './uiautomator_xml_parser';

export interface WorkerTargetDevice {
  _id: string;
  serial: string;
  mac_address: string | null;
  ip_address: string;
  adb_port: number;
  name: string;
  slot_number: number | null;
  screen_width: number;
  screen_height: number;
  battery_level: number;
}

export interface StepExecutionOutcome {
  ok: boolean;
  message: string;
  error_detail: string | null;
}

export async function cancellable_sleep(
  total_ms: number,
  is_stopped: () => boolean,
): Promise<boolean> {
  let remaining = Math.max(0, Math.round(total_ms));
  while (remaining > 0) {
    if (is_stopped()) return false;
    const slice = Math.min(120, remaining);
    await new Promise((r) => setTimeout(r, slice));
    remaining -= slice;
  }
  return !is_stopped();
}

export async function execute_single_script_step(params: {
  device: WorkerTargetDevice;
  step: ScriptStep;
  apk_file_map: Map<string, { name: string; file_path: string }>;
  adb_executor: AdbInputExecutor;
  files_service: FilesService;
  with_apk_install_slot: <T>(fn: () => Promise<T>) => Promise<T>;
  is_stopped: () => boolean;
}): Promise<StepExecutionOutcome> {
  const { device, step, adb_executor } = params;
  const act = step.action_type;

  switch (act) {
    case 'open_app': {
      const pkg = step.package_name ?? '';
      const ok = await adb_executor.execute_device_shell_command(
        device,
        `monkey -p ${pkg} -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1`,
        6000,
      );
      return ok
        ? { ok: true, message: `Đã mở ứng dụng '${pkg}'`, error_detail: null }
        : {
            ok: false,
            message: `Không thể mở ứng dụng '${pkg}'`,
            error_detail: 'Lệnh ADB monkey khởi chạy ứng dụng thất bại',
          };
    }

    case 'close_app': {
      const pkg = step.package_name ?? '';
      const ok = await adb_executor.execute_device_shell_command(
        device,
        `am force-stop ${pkg}`,
        4500,
      );
      return ok
        ? { ok: true, message: `Đã đóng ứng dụng '${pkg}'`, error_detail: null }
        : {
            ok: false,
            message: `Không thể đóng ứng dụng '${pkg}'`,
            error_detail: 'Lệnh am force-stop thất bại',
          };
    }

    case 'install_apk': {
      const apk_key = step.apk_id ? String(step.apk_id) : '';
      const apk_meta = params.apk_file_map.get(apk_key);
      if (!apk_meta) {
        return {
          ok: false,
          message: 'Không tìm thấy tệp gói APK trong kho lưu trữ',
          error_detail: `apk_id=${apk_key} không tồn tại`,
        };
      }
      const abs_apk = params.files_service.resolve_safe_apk_path(
        apk_meta.file_path,
      );
      const res = await params.with_apk_install_slot(() =>
        adb_executor.install_apk_on_device(device, abs_apk, 120_000),
      );
      return res.ok
        ? {
            ok: true,
            message: `Đã cài đặt gói APK '${apk_meta.name}' thành công`,
            error_detail: null,
          }
        : {
            ok: false,
            message: `Cài đặt gói APK '${apk_meta.name}' thất bại`,
            error_detail: res.detail,
          };
    }

    case 'tap_ratio': {
      const pt = map_ratio_to_device_pixel(
        step.x_ratio ?? 0.5,
        step.y_ratio ?? 0.5,
        device.screen_width,
        device.screen_height,
      );
      const ok = await adb_executor.execute_device_shell_command(
        device,
        `input tap ${pt.x_px} ${pt.y_px}`,
        3500,
      );
      return ok
        ? {
            ok: true,
            message: `Đã chạm tọa độ tỷ lệ (${step.x_ratio}, ${step.y_ratio}) -> (${pt.x_px}, ${pt.y_px})px`,
            error_detail: null,
          }
        : {
            ok: false,
            message: `Chạm tọa độ (${pt.x_px}, ${pt.y_px})px thất bại`,
            error_detail: 'Mất phản hồi ADB khi gửi lệnh input tap',
          };
    }

    case 'swipe_ratio': {
      const s = map_ratio_to_device_pixel(
        step.x_ratio ?? 0.5,
        step.y_ratio ?? 0.78,
        device.screen_width,
        device.screen_height,
      );
      const e = map_ratio_to_device_pixel(
        step.end_x_ratio ?? 0.5,
        step.end_y_ratio ?? 0.25,
        device.screen_width,
        device.screen_height,
      );
      const dur = Math.min(10000, Math.max(50, step.duration_ms || 320));
      const ok = await adb_executor.execute_device_shell_command(
        device,
        `input swipe ${s.x_px} ${s.y_px} ${e.x_px} ${e.y_px} ${dur}`,
        dur + 3500,
      );
      return ok
        ? {
            ok: true,
            message: `Đã vuốt từ (${s.x_px}, ${s.y_px}) tới (${e.x_px}, ${e.y_px})px trong ${dur}ms`,
            error_detail: null,
          }
        : {
            ok: false,
            message: 'Thực hiện thao tác vuốt màn hình thất bại',
            error_detail: 'Mất phản hồi ADB khi gửi lệnh input swipe',
          };
    }

    case 'tap_selector': {
      const sel_type = step.selector_type ?? 'text';
      const sel_val = step.selector_value ?? '';
      const deadline = Date.now() + Math.max(1000, step.timeout_ms || 10000);

      while (Date.now() < deadline && !params.is_stopped()) {
        const xml = await adb_executor.execute_device_shell_output(
          device,
          '/system/bin/uiautomator dump /sdcard/boxphone_ui.xml >/dev/null 2>&1 && cat /sdcard/boxphone_ui.xml',
          5500,
        );
        if (xml) {
          const found = find_uiautomator_node_center(xml, sel_type, sel_val);
          if (found) {
            const tapped = await adb_executor.execute_device_shell_command(
              device,
              `input tap ${found.cx} ${found.cy}`,
              3500,
            );
            if (tapped) {
              return {
                ok: true,
                message: `Đã chạm phần tử UIAutomator ${sel_type}='${sel_val}' tại tọa độ (${found.cx}, ${found.cy})`,
                error_detail: null,
              };
            }
          }
        }
        const alive = await cancellable_sleep(900, params.is_stopped);
        if (!alive) break;
      }

      return {
        ok: false,
        message: `Không tìm thấy phần tử UIAutomator ${sel_type}='${sel_val}'`,
        error_detail: `Hết thời gian chờ ${step.timeout_ms || 10000}ms dò cây giao diện XML`,
      };
    }

    case 'input_text': {
      const text = step.input_text ?? '';
      const ok = await adb_executor.execute_device_shell_command(
        device,
        build_unicode_paste_shell_command(text),
        4500,
      );
      return ok
        ? {
            ok: true,
            message: `Đã nhập chuỗi văn bản (${text.length} ký tự)`,
            error_detail: null,
          }
        : {
            ok: false,
            message: 'Nhập văn bản Tiếng Việt Unicode thất bại',
            error_detail: 'Không thể phát broadcast XwIME/AdbKeyboard',
          };
    }

    case 'key_event': {
      const kc = step.key_code ?? 3;
      const ok = await adb_executor.execute_device_shell_command(
        device,
        `input keyevent ${kc}`,
        3500,
      );
      return ok
        ? {
            ok: true,
            message: `Đã gửi phím cứng Android key_code=${kc}`,
            error_detail: null,
          }
        : {
            ok: false,
            message: `Gửi phím key_code=${kc} thất bại`,
            error_detail: 'Lệnh input keyevent không phản hồi',
          };
    }

    case 'wait': {
      const ms = Math.max(0, step.delay_ms || 1000);
      await cancellable_sleep(ms, params.is_stopped);
      return {
        ok: true,
        message: `Đã hoàn thành bước chờ nghỉ ${ms}ms`,
        error_detail: null,
      };
    }
  }
}
