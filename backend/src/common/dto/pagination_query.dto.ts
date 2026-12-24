import { BadRequestException } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Types } from 'mongoose';
import { ERROR_CODES } from '../constants/error_codes';
import { NoHtml } from '../validators/no_html_validator';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class BasePaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số trang (page) phải là số nguyên' })
  @Min(1, { message: 'Số trang tối thiểu là 1' })
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Giới hạn bản ghi (limit) phải là số nguyên' })
  @Min(1, { message: 'Giới hạn bản ghi tối thiểu là 1' })
  @Max(100, { message: 'Giới hạn bản ghi tối đa là 100' })
  limit?: number = 20;

  @IsOptional()
  @IsString({ message: 'Từ khóa tìm kiếm phải là chuỗi' })
  @MaxLength(150, { message: 'Từ khóa tìm kiếm tối đa 150 ký tự' })
  @NoHtml()
  keyword?: string;

  @IsOptional()
  @Type(() => Number)
  @IsIn([0, 1], { message: 'Trạng thái (status) chỉ nhận giá trị 0 hoặc 1' })
  status?: number;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE_REGEX, {
    message: 'from_date phải đúng chuẩn ISO 8601 (YYYY-MM-DD)',
  })
  from_date?: string;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE_REGEX, {
    message: 'to_date phải đúng chuẩn ISO 8601 (YYYY-MM-DD)',
  })
  to_date?: string;
}

export function ensure_valid_object_id(id: string, field_name = 'id'): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new BadRequestException({
      code: ERROR_CODES.INVALID_OBJECT_ID,
      message: `Định danh ${field_name} không đúng định dạng ObjectId`,
      details: [{ field: field_name, message: 'ObjectId không hợp lệ' }],
    });
  }
  return new Types.ObjectId(id);
}

export function build_date_range_filter(
  from_date?: string,
  to_date?: string,
): Record<string, Date> | null {
  if (!from_date && !to_date) {
    return null;
  }
  const range: Record<string, Date> = {};
  if (from_date) {
    range.$gte = new Date(`${from_date}T00:00:00.000Z`);
  }
  if (to_date) {
    range.$lte = new Date(`${to_date}T23:59:59.999Z`);
  }
  return range;
}
