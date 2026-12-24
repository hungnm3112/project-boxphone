import { ArrayMaxSize, IsArray, IsMongoId } from 'class-validator';

export class AssignGroupDevicesDto {
  @IsArray({ message: 'Danh sách device_ids phải là một mảng' })
  @ArrayMaxSize(500, { message: 'Tối đa 500 thiết bị trong một nhóm' })
  @IsMongoId({ each: true, message: 'Mỗi phần tử trong device_ids phải là ObjectId hợp lệ' })
  device_ids!: string[];
}
