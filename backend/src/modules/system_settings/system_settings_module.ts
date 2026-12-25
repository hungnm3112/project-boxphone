import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdbModule } from '../adb/adb_module';
import {
  SystemSetting,
  SystemSettingSchema,
} from './schemas/system_setting_schema';
import { SystemSettingsController } from './system_settings_controller';
import { SystemSettingsService } from './system_settings_service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SystemSetting.name, schema: SystemSettingSchema },
    ]),
    AdbModule,
  ],
  controllers: [SystemSettingsController],
  providers: [SystemSettingsService],
  exports: [SystemSettingsService, MongooseModule],
})
export class SystemSettingsModule {}
