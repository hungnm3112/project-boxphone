import { BadRequestException } from '@nestjs/common';
import { ERROR_CODES } from '../../common/constants/error_codes';
import { ControlInputPayload } from '../../types/streams_types';
import { is_printable_ascii_text } from '../adb/scrcpy_control_encoder';
import { ScrcpyFocusSessionManager } from '../adb/scrcpy_focus_session_manager';
import { ExecuteDeviceCommandDto } from './dto/execute-device-command.dto';

export interface PixelCoordinate {
  x_px: number;
  y_px: number;
}

/**
 * Validates that a normalized ratio strictly belongs to `[0.0, 1.0]`.
 */
export function assert_valid_ratio(
  value: unknown,
  field_name = 'ratio',
): number {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 1
  ) {
    throw new BadRequestException({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: `Tọa độ chuẩn hóa '${field_name}' phải nằm trong đoạn [0.0, 1.0]`,
      details: [
        {
          field: field_name,
          message: `Giá trị '${String(value)}' vượt ngoài phạm vi [0.0, 1.0]`,
        },
      ],
    });
  }
  return value;
}

/**
 * Converts normalized `(x_ratio, y_ratio)` in `[0.0, 1.0]` to exact physical pixel
 * coordinates on a target Android screen (e.g. `1080x2220` SM-G950F vs `1080x2400` SM-N770F).
 */
export function map_ratio_to_device_pixel(
  x_ratio: number,
  y_ratio: number,
  screen_width: number,
  screen_height: number,
): PixelCoordinate {
  const valid_x = assert_valid_ratio(x_ratio, 'x_ratio');
  const valid_y = assert_valid_ratio(y_ratio, 'y_ratio');

  const safe_w =
    Number.isFinite(screen_width) && screen_width > 0
      ? Math.round(screen_width)
      : 1080;
  const safe_h =
    Number.isFinite(screen_height) && screen_height > 0
      ? Math.round(screen_height)
      : 2220;

  const raw_x = Math.round(valid_x * safe_w);
  const raw_y = Math.round(valid_y * safe_h);

  return {
    x_px: Math.min(safe_w - 1, Math.max(0, raw_x)),
    y_px: Math.min(safe_h - 1, Math.max(0, raw_y)),
  };
}

/**
 * Builds an injection-safe shell command to commit full UTF-8 Vietnamese Unicode text
 * via Base64 broadcast to the active `XwIME` (`XW_INPUT_B64`) or `AdbKeyboard` (`ADB_INPUT_B64`).
 */
export function build_unicode_paste_shell_command(
  unicode_text: string,
): string {
  const base64_payload = Buffer.from(unicode_text, 'utf8').toString('base64');
  return [
    'cur_ime=$(settings get secure default_input_method 2>/dev/null);',
    'case "$cur_ime" in',
    `  *xwkeyboard*) am broadcast -a XW_INPUT_B64 --es msg '${base64_payload}' >/dev/null 2>&1 ;;`,
    `  *genfarmer*|*adbkeyboard*) am broadcast -a ADB_INPUT_B64 --es msg '${base64_payload}' >/dev/null 2>&1 ;;`,
    `  *) ime set com.android.xwkeyboard/.XwIME >/dev/null 2>&1; am broadcast -a XW_INPUT_B64 --es msg '${base64_payload}' >/dev/null 2>&1 ;;`,
    'esac',
  ].join(' ');
}

export function build_facebook_deeplink_shell_command(raw_url: string): string {
  let clean = raw_url.trim().replace(/['"\\`$;&|<>()\r\n]/g, '');
  if (!/^https?:\/\//i.test(clean) && !/^fb:\/\//i.test(clean)) {
    clean = `https://${clean}`;
  }
  if (/^fb:\/\//i.test(clean)) {
    return `am start -a android.intent.action.VIEW -d '${clean}' com.facebook.katana >/dev/null 2>&1`;
  }
  const encoded = encodeURIComponent(clean);
  return `am start -a android.intent.action.VIEW -d 'fb://facewebmodal/f?href=${encoded}' com.facebook.katana >/dev/null 2>&1 || am start -a android.intent.action.VIEW -d '${clean}' >/dev/null 2>&1`;
}

export function build_batch_shell_command(dto: ExecuteDeviceCommandDto): string {
  switch (dto.command_type) {
    case 'reboot':
      return 'svc power reboot || reboot';
    case 'wake':
      return 'svc power stayon true; settings put system screen_off_timeout 2147483647; input keyevent 224';
    case 'mock_battery_full':
      return 'dumpsys battery set ac 1; dumpsys battery set usb 1; dumpsys battery set status 2; dumpsys battery set level 100; svc power stayon true; settings put system screen_off_timeout 2147483647; input keyevent 224';
    case 'open_facebook':
      return 'monkey -p com.facebook.katana -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || monkey -p com.facebook.lite -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1';
    case 'open_facebook_url':
      return build_facebook_deeplink_shell_command(dto.target_url ?? '');
    case 'rotate_portrait':
      return 'settings put system accelerometer_rotation 0; settings put system user_rotation 0';
    case 'rotate_landscape':
      return 'settings put system accelerometer_rotation 0; settings put system user_rotation 1';
    case 'key_event':
      return `input keyevent ${Number(dto.key_code)}`;
    case 'paste_text':
      return build_unicode_paste_shell_command(dto.unicode_text ?? '');
  }
}

export function build_per_device_control_cmd(
  screen_width: number,
  screen_height: number,
  payload: ControlInputPayload,
): string {
  switch (payload.action_type) {
    case 'tap': {
      const pt = map_ratio_to_device_pixel(
        payload.x_ratio as number,
        payload.y_ratio as number,
        screen_width,
        screen_height,
      );
      return `input tap ${pt.x_px} ${pt.y_px}`;
    }
    case 'swipe': {
      const start = map_ratio_to_device_pixel(
        payload.x_ratio as number,
        payload.y_ratio as number,
        screen_width,
        screen_height,
      );
      const end = map_ratio_to_device_pixel(
        payload.end_x_ratio as number,
        payload.end_y_ratio as number,
        screen_width,
        screen_height,
      );
      const dur = Math.min(
        3000,
        Math.max(80, Math.round(payload.duration_ms ?? 260)),
      );
      return `input swipe ${start.x_px} ${start.y_px} ${end.x_px} ${end.y_px} ${dur}`;
    }
    case 'key_event': {
      const kc = Number(payload.key_code ?? 0);
      if (!Number.isInteger(kc) || kc < 1 || kc > 350) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Mã phím key_code không hợp lệ (1..350)',
        });
      }
      return `input keyevent ${kc}`;
    }
    case 'paste_text': {
      const txt = payload.unicode_text ?? '';
      if (typeof txt !== 'string' || txt.length === 0 || txt.length > 2000) {
        throw new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Chuỗi unicode_text phải từ 1..2000 ký tự',
        });
      }
      return build_unicode_paste_shell_command(txt);
    }
    case 'copy_clipboard':
      return 'input keyevent 278';
    case 'cut_clipboard':
      return 'input keyevent 277';
    default:
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: `Loại thao tác '${String(payload.action_type)}' không được hỗ trợ`,
      });
  }
}

export function try_inject_fast_scrcpy_discrete(
  focus_manager: ScrcpyFocusSessionManager | undefined,
  dev_id: string,
  payload: ControlInputPayload,
): boolean {
  if (!focus_manager?.has_fast_control_socket(dev_id)) {
    return false;
  }
  if (payload.action_type === 'key_event') {
    const kc = Number(payload.key_code ?? 0);
    if (!Number.isInteger(kc) || kc < 1 || kc > 350) return false;
    return focus_manager.inject_keycode(dev_id, kc, Number(payload.meta_state ?? 0));
  }
  if (payload.action_type === 'copy_clipboard' || payload.action_type === 'cut_clipboard') {
    return focus_manager.inject_get_clipboard(
      dev_id,
      payload.action_type === 'cut_clipboard' ? 'cut' : 'copy',
    );
  }
  if (payload.action_type === 'tap') {
    const xr = assert_valid_ratio(payload.x_ratio, 'x_ratio');
    const yr = assert_valid_ratio(payload.y_ratio, 'y_ratio');
    return focus_manager.inject_smooth_swipe(dev_id, {
      x0: xr,
      y0: yr,
      x1: xr,
      y1: yr,
      duration_ms: 28,
    });
  }
  if (payload.action_type === 'swipe') {
    const x0 = assert_valid_ratio(payload.x_ratio, 'x_ratio');
    const y0 = assert_valid_ratio(payload.y_ratio, 'y_ratio');
    const x1 = assert_valid_ratio(payload.end_x_ratio, 'end_x_ratio');
    const y1 = assert_valid_ratio(payload.end_y_ratio, 'end_y_ratio');
    return focus_manager.inject_smooth_swipe(dev_id, {
      x0,
      y0,
      x1,
      y1,
      duration_ms: payload.duration_ms ?? 120,
    });
  }
  if (payload.action_type === 'paste_text' && payload.unicode_text) {
    if (payload.unicode_text.length === 1 && is_printable_ascii_text(payload.unicode_text)) {
      return focus_manager.inject_ascii_text(dev_id, payload.unicode_text);
    }
    return focus_manager.inject_clipboard_paste(dev_id, payload.unicode_text);
  }
  return false;
}
