import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export const BATCH_DEVICE_COMMAND_TYPES = [
  'reboot',
  'wake',
  'mock_battery_full',
  'open_facebook',
  'open_facebook_url',
  'rotate_portrait',
  'rotate_landscape',
  'key_event',
  'paste_text',
] as const;

export type BatchDeviceCommandType =
  (typeof BATCH_DEVICE_COMMAND_TYPES)[number];

export class ExecuteDeviceCommandDto {
  @IsArray({ message: 'Danh sách thiết bị đích phải là một mảng' })
  @ArrayMinSize(1, { message: 'Phải chọn ít nhất 1 thiết bị đích' })
  @ArrayMaxSize(60, { message: 'Tối đa 60 thiết bị trong 1 lệnh đồng loạt' })
  @IsMongoId({
    each: true,
    message: 'Mỗi phần tử trong device_ids phải là ObjectId hợp lệ',
  })
  device_ids!: string[];

  @IsString({ message: 'Loại lệnh điều khiển phải là chuỗi ký tự' })
  @IsIn(BATCH_DEVICE_COMMAND_TYPES, {
    message:
      'command_type chỉ chấp nhận: reboot, wake, mock_battery_full, open_facebook, open_facebook_url, rotate_portrait, rotate_landscape, key_event hoặc paste_text',
  })
  command_type!: BatchDeviceCommandType;

  @ValidateIf(
    (o: ExecuteDeviceCommandDto) => o.command_type === 'key_event',
  )
  @IsInt({ message: 'Mã phím Android (key_code) phải là số nguyên' })
  @Min(1, { message: 'key_code tối thiểu là 1' })
  @Max(350, { message: 'key_code tối đa là 350' })
  key_code?: number | null;

  @ValidateIf(
    (o: ExecuteDeviceCommandDto) => o.command_type === 'paste_text',
  )
  @IsString({ message: 'Nội dung văn bản (unicode_text) phải là chuỗi' })
  @IsNotEmpty({ message: 'unicode_text không được để trống khi dán văn bản' })
  @MaxLength(2000, { message: 'unicode_text tối đa 2000 ký tự' })
  unicode_text?: string | null;

  @ValidateIf(
    (o: ExecuteDeviceCommandDto) => o.command_type === 'open_facebook_url',
  )
  @IsString({ message: 'Đường dẫn Facebook (target_url) phải là chuỗi' })
  @IsNotEmpty({ message: 'target_url không được để trống khi mở Link Live' })
  @MaxLength(1000, { message: 'target_url tối đa 1000 ký tự' })
  target_url?: string | null;

  @IsOptional()
  note?: string | null;
}
