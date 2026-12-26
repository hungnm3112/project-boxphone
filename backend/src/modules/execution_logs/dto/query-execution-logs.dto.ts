import { IsIn, IsMongoId, IsOptional, IsString } from 'class-validator';
import { BasePaginationQueryDto } from '../../../common/dto/pagination_query.dto';
import {
  EXECUTION_LOG_STATUSES,
  ExecutionLogStatus,
} from '../schemas/execution_log_schema';

export class QueryExecutionLogsDto extends BasePaginationQueryDto {
  @IsOptional()
  @IsMongoId({ message: 'job_id phải là ObjectId hợp lệ' })
  job_id?: string;

  @IsOptional()
  @IsMongoId({ message: 'device_id phải là ObjectId hợp lệ' })
  device_id?: string;

  @IsOptional()
  @IsMongoId({ message: 'script_id phải là ObjectId hợp lệ' })
  script_id?: string;

  @IsOptional()
  @IsString()
  @IsIn(EXECUTION_LOG_STATUSES, {
    message: 'log_status chỉ nhận success, failed hoặc skipped',
  })
  log_status?: ExecutionLogStatus;
}
