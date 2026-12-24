import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { NoHtml } from '../../../common/validators/no_html_validator';

export class CreateDeviceGroupDto {
  @IsString({ message: 'Tên nhóm thiết bị phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Tên nhóm thiết bị không được để trống' })
  @MinLength(2, { message: 'Tên nhóm tối thiểu 2 ký tự' })
  @MaxLength(100, { message: 'Tên nhóm tối đa 100 ký tự' })
  @NoHtml({ message: 'Tên nhóm không được chứa thẻ HTML' })
  name!: string;

  @IsOptional()
  @IsString()
  @Matches(/^#[0-9A-Fa-f]{6}$/, {
    message: 'Mã màu (color) phải đúng định dạng HEX #RRGGBB',
  })
  color?: string = '#10b981';

  @IsOptional()
  @IsString()
  @MaxLength(300, { message: 'Mô tả nhóm tối đa 300 ký tự' })
  @NoHtml({ message: 'Mô tả nhóm không được chứa thẻ HTML' })
  description?: string | null;
}
