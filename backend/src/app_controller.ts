import { Controller, Get } from '@nestjs/common';
import { AppService, HealthCheckStatus } from './app_service';
import { Public } from './common/decorators/auth_decorators';

@Controller('health')
export class AppController {
  constructor(private readonly app_service: AppService) {}

  @Public()
  @Get()
  get_health(): HealthCheckStatus {
    return this.app_service.get_health_status();
  }
}
