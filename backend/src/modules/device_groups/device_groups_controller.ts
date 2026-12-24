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
  DeleteActionResult,
  DeviceGroupDetail,
  DeviceGroupItem,
  DeviceGroupLookupItem,
  PaginatedList,
  StatusUpdateResult,
} from '../../types/devices_types';
import { DeviceGroupsService } from './device_groups_service';
import { AssignGroupDevicesDto } from './dto/assign-group-devices.dto';
import { CreateDeviceGroupDto } from './dto/create-device-group.dto';
import { UpdateDeviceGroupDto } from './dto/update-device-group.dto';

@Controller('device-groups')
export class DeviceGroupsController {
  constructor(private readonly device_groups_service: DeviceGroupsService) {}

  // Route tĩnh /lookup bắt buộc đặt phía trên route động /:id
  @Permissions(PERMISSIONS.DEVICE_GROUPS_READ)
  @Get('lookup')
  async lookup(): Promise<DeviceGroupLookupItem[]> {
    return this.device_groups_service.lookup();
  }

  @Permissions(PERMISSIONS.DEVICE_GROUPS_READ)
  @Get()
  async find_all(
    @Query() query: BasePaginationQueryDto,
  ): Promise<PaginatedList<DeviceGroupItem>> {
    return this.device_groups_service.find_all(query);
  }

  @Permissions(PERMISSIONS.DEVICE_GROUPS_WRITE)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() dto: CreateDeviceGroupDto,
  ): Promise<Record<string, unknown>> {
    return this.device_groups_service.create(dto);
  }

  @Permissions(PERMISSIONS.DEVICE_GROUPS_READ)
  @Get(':id')
  async find_one(@Param('id') id: string): Promise<DeviceGroupDetail> {
    return this.device_groups_service.find_one(id);
  }

  @Permissions(PERMISSIONS.DEVICE_GROUPS_WRITE)
  @Put(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateDeviceGroupDto,
  ): Promise<Record<string, unknown> | null> {
    return this.device_groups_service.update(id, dto);
  }

  @Permissions(PERMISSIONS.DEVICE_GROUPS_WRITE)
  @Put(':id/devices')
  async assign_devices(
    @Param('id') id: string,
    @Body() dto: AssignGroupDevicesDto,
  ): Promise<{ _id: string; assigned_count: number }> {
    return this.device_groups_service.assign_devices(id, dto);
  }

  @Permissions(PERMISSIONS.DEVICE_GROUPS_WRITE)
  @Put(':id/status')
  async update_status(
    @Param('id') id: string,
    @Body() dto: UpdateStatusDto,
  ): Promise<StatusUpdateResult> {
    return this.device_groups_service.update_status(id, dto);
  }

  @Permissions(PERMISSIONS.DEVICE_GROUPS_DELETE)
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string): Promise<DeleteActionResult> {
    return this.device_groups_service.remove(id);
  }
}
