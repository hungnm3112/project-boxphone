import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { NoHtml } from '../../../common/validators/no_html_validator';
import { ScriptStepDto } from './script-step.dto';

export class CreateScriptDto {
  @IsString({ message: 'Tên kịch bản (name) phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Tên kịch bản (name) không được để trống' })
  @MinLength(2, { message: 'Tên kịch bản tối thiểu 2 ký tự' })
  @MaxLength(150, { message: 'Tên kịch bản tối đa 150 ký tự' })
  @NoHtml()
  name!: string;

  @IsOptional()
  @IsString({ message: 'Mô tả kịch bản (description) phải là chuỗi ký tự' })
  @MaxLength(500, { message: 'Mô tả kịch bản tối đa 500 ký tự' })
  @NoHtml()
  description?: string | null;

  @IsInt({ message: 'Số vòng lặp (loop_count) phải là số nguyên' })
  @Min(1, { message: 'loop_count tối thiểu là 1' })
  @Max(1000, { message: 'loop_count tối đa là 1000' })
  loop_count!: number;

  @IsArray({ message: 'Danh sách bước lệnh (steps) phải là một mảng' })
  @ArrayMinSize(1, { message: 'Kịch bản phải có ít nhất 1 bước lệnh' })
  @ArrayMaxSize(200, { message: 'Kịch bản tối đa 200 bước lệnh' })
  @ValidateNested({ each: true })
  @Type(() => ScriptStepDto)
  steps!: ScriptStepDto[];
}
