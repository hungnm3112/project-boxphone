import { IsIn, IsMongoId, IsOptional } from 'class-validator';
import { BasePaginationQueryDto } from '../../../common/dto/pagination_query.dto';
import {
  DEVICE_CONNECTION_STATUSES,
  DeviceConnectionStatus,
} from '../schemas/device_schema';

export class QueryDevicesDto extends BasePaginationQueryDto {
  @IsOptional()
  @IsMongoId({ message: 'group_id phải là ObjectId hợp lệ' })
  group_id?: string;

  @IsOptional()
  @IsIn(DEVICE_CONNECTION_STATUSES, {
    message: "connection_status chỉ nhận 'online', 'offline' hoặc 'busy'",
  })
  connection_status?: DeviceConnectionStatus;
}
