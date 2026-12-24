import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { NoHtml } from '../../../common/validators/no_html_validator';

export class LanScanDto {
  @IsOptional()
  @IsString({ message: 'Dải mạng LAN phải là chuỗi ký tự' })
  @MaxLength(50)
  @NoHtml()
  lan_subnet?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Cổng ADB phải là số nguyên' })
  @Min(1)
  @Max(65535)
  adb_port?: number;
}
