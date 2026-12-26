import { NotFoundException } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error_codes';
import { ApkPackageDocument } from '../apk_packages/schemas/apk_package_schema';
import { ScriptStepDto } from './dto/script-step.dto';
import { ScriptStep } from './schemas/script_schema';

/**
 * Verifies that all `apk_id` foreign keys referenced inside `install_apk` steps
 * exist and are active (`status === 1`), then normalizes step order & null fields.
 */
export async function validate_and_normalize_script_steps(
  raw_steps: ScriptStepDto[],
  apk_model: Model<ApkPackageDocument>,
): Promise<ScriptStep[]> {
  const apk_id_strings = Array.from(
    new Set(
      raw_steps
        .filter((s) => s.action_type === 'install_apk' && Boolean(s.apk_id))
        .map((s) => String(s.apk_id)),
    ),
  );

  if (apk_id_strings.length > 0) {
    const apk_obj_ids = apk_id_strings.map((id) => new Types.ObjectId(id));
    const active_count = await apk_model.countDocuments({
      _id: { $in: apk_obj_ids },
      status: 1,
    });
    if (active_count !== apk_obj_ids.length) {
      throw new NotFoundException({
        code: ERROR_CODES.FOREIGN_KEY_NOT_FOUND,
        message:
          'Một hoặc nhiều gói ứng dụng APK trong bước install_apk không tồn tại hoặc đang bị khóa',
      });
    }
  }

  const sorted = [...raw_steps].sort((a, b) => a.step_order - b.step_order);

  return sorted.map((step, index): ScriptStep => {
    const act = step.action_type;
    const is_point = act === 'tap_ratio' || act === 'swipe_ratio';
    const is_swipe = act === 'swipe_ratio';
    const is_selector = act === 'tap_selector';
    const is_pkg = act === 'open_app' || act === 'close_app';

    return {
      step_order: index + 1,
      name: step.name.trim(),
      action_type: act,
      x_ratio: is_point ? Number(step.x_ratio) : null,
      y_ratio: is_point ? Number(step.y_ratio) : null,
      end_x_ratio: is_swipe ? Number(step.end_x_ratio) : null,
      end_y_ratio: is_swipe ? Number(step.end_y_ratio) : null,
      duration_ms: step.duration_ms ?? 300,
      selector_type: is_selector ? (step.selector_type ?? null) : null,
      selector_value: is_selector
        ? (step.selector_value?.trim() ?? null)
        : null,
      input_text: act === 'input_text' ? (step.input_text ?? null) : null,
      key_code: act === 'key_event' ? Number(step.key_code) : null,
      package_name: is_pkg ? (step.package_name?.trim() ?? null) : null,
      apk_id:
        act === 'install_apk' && step.apk_id
          ? new Types.ObjectId(step.apk_id)
          : null,
      delay_ms: step.delay_ms ?? 1000,
      timeout_ms: step.timeout_ms ?? 10000,
      on_error: step.on_error ?? 'stop_device',
    };
  });
}
