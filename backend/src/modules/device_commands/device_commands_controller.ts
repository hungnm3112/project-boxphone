import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Permissions } from '../../common/decorators/auth_decorators';
import {
  DeviceCommandSummary,
  DeviceCommandsService,
} from './device_commands_service';
import { ExecuteDeviceCommandDto } from './dto/execute-device-command.dto';

@Controller('device-commands')
export class DeviceCommandsController {
  constructor(
    private readonly device_commands_service: DeviceCommandsService,
  ) {}

  /**
   * [API #25] POST /api/v1/device-commands (200 OK)
   * Gửi nhanh lệnh điều khiển đồng loạt (`reboot`, `wake`, `key_event`, `paste_text`).
   */
  @Post()
  @HttpCode(HttpStatus.OK)
  @Permissions('streams.write')
  async execute_command(
    @Body() dto: ExecuteDeviceCommandDto,
  ): Promise<DeviceCommandSummary> {
    return this.device_commands_service.execute_batch_command(dto);
  }
}
