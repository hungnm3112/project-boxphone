import { Body, Controller, Get, Put } from '@nestjs/common';
import { PERMISSIONS } from '../../common/constants/permissions';
import { Permissions } from '../../common/decorators/auth_decorators';
import { UpdateSystemSettingDto } from './dto/update-system-setting.dto';
import { SystemSetting } from './schemas/system_setting_schema';
import { SystemSettingsService } from './system_settings_service';

@Controller('system-settings')
export class SystemSettingsController {
  constructor(
    private readonly system_settings_service: SystemSettingsService,
  ) {}

  @Permissions(PERMISSIONS.SETTINGS_READ)
  @Get()
  async get_settings(): Promise<SystemSetting> {
    return this.system_settings_service.get_default_settings();
  }

  @Permissions(PERMISSIONS.SETTINGS_WRITE)
  @Put()
  async update_settings(
    @Body() dto: UpdateSystemSettingDto,
  ): Promise<SystemSetting> {
    return this.system_settings_service.update_default_settings(dto);
  }
}
