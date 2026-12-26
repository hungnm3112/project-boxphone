import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { PERMISSIONS } from '../../common/constants/permissions';
import {
  AuthenticatedUser,
  CurrentUser,
  Permissions,
} from '../../common/decorators/auth_decorators';
import { PaginatedList } from '../../types/devices_types';
import {
  CreateExecutionJobDto,
  StopExecutionJobDto,
} from './dto/create-execution-job.dto';
import { QueryExecutionJobsDto } from './dto/query-execution-jobs.dto';
import { ExecutionJobsService } from './execution_jobs_service';

@Controller('execution-jobs')
export class ExecutionJobsController {
  constructor(private readonly execution_jobs_service: ExecutionJobsService) {}

  // [API #41] Danh sách lịch sử & tiến độ phiên chạy tác vụ
  @Permissions(PERMISSIONS.EXECUTION_JOBS_READ)
  @Get()
  async find_all(
    @Query() query: QueryExecutionJobsDto,
  ): Promise<PaginatedList<Record<string, unknown>>> {
    return this.execution_jobs_service.find_all(query);
  }

  // [API #42] Khởi tạo phiên chạy tác vụ hàng loạt (HTTP 202 Accepted)
  @Permissions(PERMISSIONS.EXECUTION_JOBS_WRITE)
  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  async create(
    @Body() dto: CreateExecutionJobDto,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<{
    job_id: string;
    ID: string;
    job_status: 'pending';
    total_devices: number;
    message: string;
  }> {
    return this.execution_jobs_service.create_and_enqueue(
      dto,
      user?.user_id ?? '',
    );
  }

  // [API #43] Chi tiết phiên chạy kèm kết quả từng thiết bị device_results[]
  @Permissions(PERMISSIONS.EXECUTION_JOBS_READ)
  @Get(':id')
  async find_one(@Param('id') id: string): Promise<Record<string, unknown>> {
    return this.execution_jobs_service.find_one(id);
  }

  // [API #44] Dừng khẩn cấp phiên chạy đang pending / running
  @Permissions(PERMISSIONS.EXECUTION_JOBS_WRITE)
  @Put(':id/job-status')
  async stop_job(
    @Param('id') id: string,
    @Body() dto: StopExecutionJobDto,
  ): Promise<{ _id: string; job_status: 'stopped' }> {
    return this.execution_jobs_service.stop_job(id, dto);
  }
}
