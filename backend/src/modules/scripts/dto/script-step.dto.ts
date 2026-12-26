import {
  IsIn,
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { NoHtml } from '../../../common/validators/no_html_validator';
import {
  SCRIPT_ACTION_TYPES,
  ScriptActionType,
  SELECTOR_TYPES,
  STEP_ON_ERROR_POLICIES,
  StepOnErrorPolicy,
  UiSelectorType,
} from '../../../types/automation_types';
import { ANDROID_PACKAGE_NAME_REGEX } from '../../apk_packages/dto/create-apk-package.dto';

export class ScriptStepDto {
  @IsInt({ message: 'Thứ tự bước (step_order) phải là số nguyên' })
  @Min(1, { message: 'step_order tối thiểu là 1' })
  @Max(200, { message: 'step_order tối đa là 200' })
  step_order!: number;

  @IsString({ message: 'Tên bước (name) phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Tên bước (name) không được để trống' })
  @MinLength(1, { message: 'Tên bước tối thiểu 1 ký tự' })
  @MaxLength(150, { message: 'Tên bước tối đa 150 ký tự' })
  @NoHtml()
  name!: string;

  @IsString({ message: 'Loại thao tác (action_type) phải là chuỗi ký tự' })
  @IsIn(SCRIPT_ACTION_TYPES, {
    message:
      'action_type chỉ nhận: open_app, close_app, install_apk, tap_ratio, swipe_ratio, tap_selector, input_text, key_event, wait',
  })
  action_type!: ScriptActionType;

  @ValidateIf(
    (o: ScriptStepDto) =>
      o.action_type === 'tap_ratio' || o.action_type === 'swipe_ratio',
  )
  @IsNumber({}, { message: 'Tọa độ ngang (x_ratio) phải là số thực' })
  @Min(0, { message: 'x_ratio không được nhỏ hơn 0.0' })
  @Max(1, { message: 'x_ratio không được lớn hơn 1.0' })
  x_ratio?: number | null;

  @ValidateIf(
    (o: ScriptStepDto) =>
      o.action_type === 'tap_ratio' || o.action_type === 'swipe_ratio',
  )
  @IsNumber({}, { message: 'Tọa độ dọc (y_ratio) phải là số thực' })
  @Min(0, { message: 'y_ratio không được nhỏ hơn 0.0' })
  @Max(1, { message: 'y_ratio không được lớn hơn 1.0' })
  y_ratio?: number | null;

  @ValidateIf((o: ScriptStepDto) => o.action_type === 'swipe_ratio')
  @IsNumber({}, { message: 'Tọa độ ngang đích (end_x_ratio) phải là số thực' })
  @Min(0, { message: 'end_x_ratio không được nhỏ hơn 0.0' })
  @Max(1, { message: 'end_x_ratio không được lớn hơn 1.0' })
  end_x_ratio?: number | null;

  @ValidateIf((o: ScriptStepDto) => o.action_type === 'swipe_ratio')
  @IsNumber({}, { message: 'Tọa độ dọc đích (end_y_ratio) phải là số thực' })
  @Min(0, { message: 'end_y_ratio không được nhỏ hơn 0.0' })
  @Max(1, { message: 'end_y_ratio không được lớn hơn 1.0' })
  end_y_ratio?: number | null;

  @IsOptional()
  @IsInt({ message: 'Thời lượng (duration_ms) phải là số nguyên' })
  @Min(10, { message: 'duration_ms tối thiểu 10ms' })
  @Max(30000, { message: 'duration_ms tối đa 30000ms' })
  duration_ms?: number;

  @ValidateIf((o: ScriptStepDto) => o.action_type === 'tap_selector')
  @IsString({ message: 'Loại bộ chọn (selector_type) phải là chuỗi' })
  @IsIn(SELECTOR_TYPES, {
    message: 'selector_type chỉ nhận: text, resource_id hoặc content_desc',
  })
  selector_type?: UiSelectorType | null;

  @ValidateIf((o: ScriptStepDto) => o.action_type === 'tap_selector')
  @IsString({ message: 'Giá trị bộ chọn (selector_value) phải là chuỗi' })
  @IsNotEmpty({ message: 'selector_value không được để trống khi dùng tap_selector' })
  @MaxLength(300, { message: 'selector_value tối đa 300 ký tự' })
  selector_value?: string | null;

  @ValidateIf((o: ScriptStepDto) => o.action_type === 'input_text')
  @IsString({ message: 'Nội dung nhập (input_text) phải là chuỗi' })
  @IsNotEmpty({ message: 'input_text không được để trống khi dùng input_text' })
  @MaxLength(2000, { message: 'input_text tối đa 2000 ký tự' })
  input_text?: string | null;

  @ValidateIf((o: ScriptStepDto) => o.action_type === 'key_event')
  @IsInt({ message: 'Mã phím Android (key_code) phải là số nguyên' })
  @Min(1, { message: 'key_code tối thiểu là 1' })
  @Max(350, { message: 'key_code tối đa là 350' })
  key_code?: number | null;

  @ValidateIf(
    (o: ScriptStepDto) =>
      o.action_type === 'open_app' || o.action_type === 'close_app',
  )
  @IsString({ message: 'Tên gói ứng dụng (package_name) phải là chuỗi' })
  @IsNotEmpty({ message: 'package_name bắt buộc khi mở hoặc đóng ứng dụng' })
  @Matches(ANDROID_PACKAGE_NAME_REGEX, {
    message: 'package_name không đúng chuẩn Android package',
  })
  package_name?: string | null;

  @ValidateIf((o: ScriptStepDto) => o.action_type === 'install_apk')
  @IsMongoId({ message: 'apk_id phải là ObjectId hợp lệ khi cài đặt APK' })
  apk_id?: string | null;

  @IsOptional()
  @IsInt({ message: 'Thời gian chờ (delay_ms) phải là số nguyên' })
  @Min(0, { message: 'delay_ms không được âm' })
  @Max(600000, { message: 'delay_ms tối đa 600000ms (10 phút)' })
  delay_ms?: number;

  @IsOptional()
  @IsInt({ message: 'Thời gian chờ dò tìm (timeout_ms) phải là số nguyên' })
  @Min(500, { message: 'timeout_ms tối thiểu 500ms' })
  @Max(120000, { message: 'timeout_ms tối đa 120000ms' })
  timeout_ms?: number;

  @IsOptional()
  @IsString({ message: 'Chính sách lỗi (on_error) phải là chuỗi' })
  @IsIn(STEP_ON_ERROR_POLICIES, {
    message: 'on_error chỉ nhận: stop_device hoặc continue',
  })
  on_error?: StepOnErrorPolicy;
}
