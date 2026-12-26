import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { NoHtml } from '../../../common/validators/no_html_validator';
import { ANDROID_PACKAGE_NAME_REGEX } from './create-apk-package.dto';

export class UpdateApkPackageDto {
  @IsOptional()
  @IsString({ message: 'Tên ứng dụng (name) phải là chuỗi ký tự' })
  @MinLength(2, { message: 'Tên ứng dụng tối thiểu 2 ký tự' })
  @MaxLength(150, { message: 'Tên ứng dụng tối đa 150 ký tự' })
  @NoHtml()
  name?: string;

  @IsOptional()
  @IsString({ message: 'Định danh gói (package_name) phải là chuỗi ký tự' })
  @MaxLength(180, { message: 'package_name tối đa 180 ký tự' })
  @Matches(ANDROID_PACKAGE_NAME_REGEX, {
    message:
      'package_name phải đúng định dạng gói Android (ví dụ: com.ss.android.ugc.trill)',
  })
  package_name?: string;

  @IsOptional()
  @IsString({ message: 'Phiên bản (version_name) phải là chuỗi ký tự' })
  @MinLength(1, { message: 'version_name không được để trống' })
  @MaxLength(60, { message: 'version_name tối đa 60 ký tự' })
  @NoHtml()
  version_name?: string;

  @IsOptional()
  @IsString({ message: 'Mô tả (description) phải là chuỗi ký tự' })
  @MaxLength(500, { message: 'Mô tả tối đa 500 ký tự' })
  @NoHtml()
  description?: string | null;
}
