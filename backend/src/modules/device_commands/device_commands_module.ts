import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdbModule } from '../adb/adb_module';
import { Device, DeviceSchema } from '../devices/schemas/device_schema';
import { DeviceCommandsController } from './device_commands_controller';
import { DeviceCommandsService } from './device_commands_service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Device.name, schema: DeviceSchema }]),
    AdbModule,
  ],
  controllers: [DeviceCommandsController],
  providers: [DeviceCommandsService],
  exports: [DeviceCommandsService],
})
export class DeviceCommandsModule {}
