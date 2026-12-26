import { Controller, Get, Query } from '@nestjs/common';
import { PERMISSIONS } from '../../common/constants/permissions';
import { Permissions } from '../../common/decorators/auth_decorators';
import { PaginatedList } from '../../types/devices_types';
import { QueryExecutionLogsDto } from './dto/query-execution-logs.dto';
import { ExecutionLogsService } from './execution_logs_service';

/**
 * [API #45] Immutable Audit Log Controller (SoD: Strictly Read-Only — ZERO POST/PUT/DELETE endpoints).
 */
@Controller('execution-logs')
export class ExecutionLogsController {
  constructor(
    private readonly execution_logs_service: ExecutionLogsService,
  ) {}

  @Permissions(PERMISSIONS.EXECUTION_LOGS_READ)
  @Get()
  async find_all(
    @Query() query: QueryExecutionLogsDto,
  ): Promise<PaginatedList<Record<string, unknown>>> {
    return this.execution_logs_service.find_all(query);
  }
}
