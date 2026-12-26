import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { PERMISSIONS } from '../../common/constants/permissions';
import { Permissions } from '../../common/decorators/auth_decorators';
import { BasePaginationQueryDto } from '../../common/dto/pagination_query.dto';
import { UpdateStatusDto } from '../../common/dto/update-status.dto';
import {
  ScriptLookupItem,
  ScriptSummaryItem,
} from '../../types/automation_types';
import {
  DeleteActionResult,
  PaginatedList,
  StatusUpdateResult,
} from '../../types/devices_types';
import { CreateScriptDto } from './dto/create-script.dto';
import { UpdateScriptDto } from './dto/update-script.dto';
import { ScriptsService } from './scripts_service';

@Controller('scripts')
export class ScriptsController {
  constructor(private readonly scripts_service: ScriptsService) {}

  // [API #33] Route tĩnh /lookup bắt buộc đặt phía trên route động /:id
  @Permissions(PERMISSIONS.SCRIPTS_READ)
  @Get('lookup')
  async lookup(): Promise<ScriptLookupItem[]> {
    return this.scripts_service.lookup();
  }

  // [API #34] Danh sách kịch bản phân trang (ẩn mảng steps[] nặng)
  @Permissions(PERMISSIONS.SCRIPTS_READ)
  @Get()
  async find_all(
    @Query() query: BasePaginationQueryDto,
  ): Promise<PaginatedList<ScriptSummaryItem>> {
    return this.scripts_service.find_all(query);
  }

  // [API #35] Tạo mới kịch bản tự động lai
  @Permissions(PERMISSIONS.SCRIPTS_WRITE)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateScriptDto): Promise<Record<string, unknown>> {
    return this.scripts_service.create(dto);
  }

  // [API #36] Chi tiết kịch bản kèm đầy đủ mảng steps[]
  @Permissions(PERMISSIONS.SCRIPTS_READ)
  @Get(':id')
  async find_one(@Param('id') id: string): Promise<Record<string, unknown>> {
    return this.scripts_service.find_one(id);
  }

  // [API #37] Nhân bản kịch bản tự động
  @Permissions(PERMISSIONS.SCRIPTS_WRITE)
  @Post(':id/clones')
  @HttpCode(HttpStatus.CREATED)
  async clone_script(
    @Param('id') id: string,
  ): Promise<Record<string, unknown>> {
    return this.scripts_service.clone_script(id);
  }

  // [API #38] Cập nhật toàn bộ kịch bản & mảng bước lệnh steps[]
  @Permissions(PERMISSIONS.SCRIPTS_WRITE)
  @Put(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateScriptDto,
  ): Promise<Record<string, unknown>> {
    return this.scripts_service.update(id, dto);
  }

  // [API #39] Khóa mềm / Mở khóa kịch bản
  @Permissions(PERMISSIONS.SCRIPTS_WRITE)
  @Put(':id/status')
  async update_status(
    @Param('id') id: string,
    @Body() dto: UpdateStatusDto,
  ): Promise<StatusUpdateResult> {
    return this.scripts_service.update_status(id, dto);
  }

  // [API #40] Xóa cứng kịch bản (chặn 409 SCRIPT_IN_USE nếu đã có lịch sử thực thi)
  @Permissions(PERMISSIONS.SCRIPTS_DELETE)
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string): Promise<DeleteActionResult> {
    return this.scripts_service.remove(id);
  }
}
