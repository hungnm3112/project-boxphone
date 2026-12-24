import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdbModule } from '../adb/adb_module';
import {
  DeviceGroup,
  DeviceGroupSchema,
} from '../device_groups/schemas/device_group_schema';
import { SystemSettingsModule } from '../system_settings/system_settings_module';
import { DeviceWatchdogService } from './device_watchdog_service';
import { DevicesController } from './devices_controller';
import { DevicesLanSyncService } from './devices_lan_sync_service';
import { DevicesService } from './devices_service';
import { Device, DeviceSchema } from './schemas/device_schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Device.name, schema: DeviceSchema },
      { name: DeviceGroup.name, schema: DeviceGroupSchema },
    ]),
    AdbModule,
    SystemSettingsModule,
  ],
  controllers: [DevicesController],
  providers: [DevicesService, DevicesLanSyncService, DeviceWatchdogService],
  exports: [DevicesService, DevicesLanSyncService, MongooseModule],
})
export class DevicesModule {}
