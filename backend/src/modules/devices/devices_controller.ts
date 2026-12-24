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
import { Throttle } from '@nestjs/throttler';
import { PERMISSIONS } from '../../common/constants/permissions';
import { Permissions } from '../../common/decorators/auth_decorators';
import { UpdateStatusDto } from '../../common/dto/update-status.dto';
import {
  DeleteActionResult,
  DeviceLookupItem,
  DeviceStatisticsResponse,
  PaginatedList,
  StatusUpdateResult,
} from '../../types/devices_types';
import {
  DevicesLanSyncService,
  LanScanSummaryResponse,
} from './devices_lan_sync_service';
import { DevicesService } from './devices_service';
import { LanScanDto } from './dto/lan-scan.dto';
import { QueryDevicesDto } from './dto/query-devices.dto';
import { UpdateDeviceDto } from './dto/update-device.dto';

@Controller('devices')
export class DevicesController {
  constructor(
    private readonly devices_service: DevicesService,
    private readonly devices_lan_sync_service: DevicesLanSyncService,
  ) {}

  // Các route tĩnh (/statistics, /lookup, /lan-scans) bắt buộc khai báo phía trên /:id
  @Permissions(PERMISSIONS.DEVICES_READ)
  @Get('statistics')
  async get_statistics(
    @Query('group_id') group_id?: string,
  ): Promise<DeviceStatisticsResponse> {
    return this.devices_service.get_statistics(group_id);
  }

  @Permissions(PERMISSIONS.DEVICES_READ)
  @Get('lookup')
  async lookup(@Query() query: QueryDevicesDto): Promise<DeviceLookupItem[]> {
    return this.devices_service.lookup(
      query.group_id,
      query.connection_status,
    );
  }

  @Permissions(PERMISSIONS.DEVICES_WRITE)
  @Throttle({ default: { limit: 3, ttl: 30000 } })
  @Post('lan-scans')
  @HttpCode(HttpStatus.OK)
  async scan_lan(@Body() dto: LanScanDto): Promise<LanScanSummaryResponse> {
    return this.devices_lan_sync_service.scan_and_reconcile(dto);
  }

  @Permissions(PERMISSIONS.DEVICES_READ)
  @Get()
  async find_all(
    @Query() query: QueryDevicesDto,
  ): Promise<PaginatedList<Record<string, unknown>>> {
    return this.devices_service.find_all(query);
  }

  @Permissions(PERMISSIONS.DEVICES_READ)
  @Get(':id')
  async find_one(@Param('id') id: string): Promise<Record<string, unknown>> {
    return this.devices_service.find_one(id);
  }

  @Permissions(PERMISSIONS.DEVICES_WRITE)
  @Put(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateDeviceDto,
  ): Promise<Record<string, unknown> | null> {
    return this.devices_service.update(id, dto);
  }

  @Permissions(PERMISSIONS.DEVICES_WRITE)
  @Put(':id/status')
  async update_status(
    @Param('id') id: string,
    @Body() dto: UpdateStatusDto,
  ): Promise<StatusUpdateResult | null> {
    return this.devices_service.update_status(id, dto);
  }

  @Permissions(PERMISSIONS.DEVICES_DELETE)
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string): Promise<DeleteActionResult> {
    return this.devices_service.remove(id);
  }
}
