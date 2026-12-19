import { Controller, Get } from '@nestjs/common';
import { AppService, HealthCheckStatus } from './app_service';

@Controller('health')
export class AppController {
  constructor(private readonly app_service: AppService) {}

  @Get()
  get_health(): HealthCheckStatus {
    return this.app_service.get_health_status();
  }
}
