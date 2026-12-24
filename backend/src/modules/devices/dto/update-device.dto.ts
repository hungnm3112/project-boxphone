import { Type } from 'class-transformer';
import {
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { NoHtml } from '../../../common/validators/no_html_validator';

export class UpdateDeviceDto {
  @IsOptional()
  @ValidateIf((_o, val) => val !== null)
  @Type(() => Number)
  @IsInt({ message: 'Số thứ tự ô máy (slot_number) phải là số nguyên' })
  @Min(1, { message: 'Số thứ tự ô máy tối thiểu là 1' })
  @Max(500, { message: 'Số thứ tự ô máy tối đa là 500' })
  slot_number?: number | null;

  @IsOptional()
  @IsString({ message: 'Tên hiển thị thiết bị phải là chuỗi ký tự' })
  @MinLength(2, { message: 'Tên thiết bị tối thiểu 2 ký tự' })
  @MaxLength(100, { message: 'Tên thiết bị tối đa 100 ký tự' })
  @NoHtml({ message: 'Tên thiết bị không được chứa thẻ HTML' })
  name?: string;

  @IsOptional()
  @ValidateIf((_o, val) => val !== null)
  @IsMongoId({ message: 'group_id phải là ObjectId hợp lệ hoặc null' })
  group_id?: string | null;

  @IsOptional()
  @ValidateIf((_o, val) => val !== null)
  @IsString({ message: 'Ghi chú phải là chuỗi ký tự' })
  @MaxLength(300, { message: 'Ghi chú tối đa 300 ký tự' })
  @NoHtml({ message: 'Ghi chú không được chứa thẻ HTML' })
  note?: string | null;
}
