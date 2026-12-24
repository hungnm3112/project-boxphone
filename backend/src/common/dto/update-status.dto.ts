import { IsIn, IsInt } from 'class-validator';

export class UpdateStatusDto {
  @IsInt({ message: 'Trạng thái (status) phải là số nguyên' })
  @IsIn([0, 1], { message: 'Trạng thái (status) chỉ nhận 0 (khóa) hoặc 1 (hoạt động)' })
  status!: number;
}
