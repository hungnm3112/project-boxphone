import { IsIn, IsMongoId, IsOptional, IsString } from 'class-validator';
import { BasePaginationQueryDto } from '../../../common/dto/pagination_query.dto';
import {
  EXECUTION_JOB_STATUSES,
  EXECUTION_JOB_TYPES,
  ExecutionJobStatus,
  ExecutionJobType,
} from '../schemas/execution_job_schema';

export class QueryExecutionJobsDto extends BasePaginationQueryDto {
  @IsOptional()
  @IsString()
  @IsIn(EXECUTION_JOB_TYPES, {
    message: 'job_type chỉ nhận run_script hoặc install_apk',
  })
  job_type?: ExecutionJobType;

  @IsOptional()
  @IsString()
  @IsIn(EXECUTION_JOB_STATUSES, {
    message:
      'job_status chỉ nhận pending, running, completed, stopped hoặc failed',
  })
  job_status?: ExecutionJobStatus;

  @IsOptional()
  @IsMongoId({ message: 'script_id phải là ObjectId hợp lệ' })
  script_id?: string;
}
