import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerModule } from '@nestjs/throttler';
import { randomUUID } from 'crypto';
import { IncomingMessage } from 'http';
import { LoggerModule } from 'nestjs-pino';
import { AppController } from './app_controller';
import { AppService } from './app_service';
import { RealtimeEventsModule } from './common/events/realtime_events_bus';
import { AppThrottlerGuard } from './common/guards/app_throttler_guard';
import { JwtAuthGuard } from './common/guards/jwt_auth_guard';
import { RolesGuard } from './common/guards/roles_guard';
import { AuthModule } from './modules/auth/auth_module';
import { AdbModule } from './modules/adb/adb_module';
import { ApkPackagesModule } from './modules/apk_packages/apk_packages_module';
import { DeviceCommandsModule } from './modules/device_commands/device_commands_module';
import { DeviceGroupsModule } from './modules/device_groups/device_groups_module';
import { DevicesModule } from './modules/devices/devices_module';
import { ExecutionJobsModule } from './modules/execution_jobs/execution_jobs_module';
import { ExecutionLogsModule } from './modules/execution_logs/execution_logs_module';
import { FilesModule } from './modules/files/files_module';
import { ScriptsModule } from './modules/scripts/scripts_module';
import { StreamsModule } from './modules/streams/streams_module';
import { SystemSettingsModule } from './modules/system_settings/system_settings_module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config_service: ConfigService) => {
        const is_prod = config_service.get<string>('NODE_ENV') === 'production';
        return {
          pinoHttp: {
            genReqId: (req: IncomingMessage) => {
              const header_id = req.headers['x-correlation-id'];
              if (typeof header_id === 'string' && header_id.length > 0) {
                return header_id;
              }
              return randomUUID();
            },
            transport: is_prod
              ? undefined
              : {
                  target: 'pino-pretty',
                  options: {
                    singleLine: true,
                    colorize: true,
                    translateTime: 'SYS:standard',
                  },
                },
            autoLogging: true,
            redact: [
              'req.headers.authorization',
              'req.headers.cookie',
              'req.body.password',
              'req.body.old_password',
              'req.body.new_password',
              'req.body.refresh_token',
            ],
          },
        };
      },
    }),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60000,
        limit: 120,
      },
    ]),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config_service: ConfigService) => ({
        uri:
          config_service.get<string>('MONGODB_URI') ??
          'mongodb://127.0.0.1:27017/boxphone_db',
      }),
    }),
    RealtimeEventsModule,
    AuthModule,
    SystemSettingsModule,
    AdbModule,
    DeviceGroupsModule,
    DevicesModule,
    DeviceCommandsModule,
    StreamsModule,
    FilesModule,
    ApkPackagesModule,
    ScriptsModule,
    ExecutionLogsModule,
    ExecutionJobsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Thứ tự ưu tiên 8 tầng: 401 (JwtAuthGuard) -> 403 (RolesGuard) -> 429 (AppThrottlerGuard)
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_GUARD,
      useClass: AppThrottlerGuard,
    },
  ],
})
export class AppModule {}
