import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';
import { NoHtml } from '../../../common/validators/no_html_validator';

export class RefreshTokenDto {
  @IsString({ message: 'Refresh token phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Refresh token không được để trống' })
  @MinLength(32, { message: 'Refresh token không đúng định dạng' })
  @MaxLength(256, { message: 'Refresh token vượt quá độ dài cho phép' })
  @NoHtml()
  refresh_token!: string;
}
