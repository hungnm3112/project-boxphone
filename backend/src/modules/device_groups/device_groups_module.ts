import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Device, DeviceSchema } from '../devices/schemas/device_schema';
import { DeviceGroupsController } from './device_groups_controller';
import { DeviceGroupsService } from './device_groups_service';
import {
  DeviceGroup,
  DeviceGroupSchema,
} from './schemas/device_group_schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: DeviceGroup.name, schema: DeviceGroupSchema },
      { name: Device.name, schema: DeviceSchema },
    ]),
  ],
  controllers: [DeviceGroupsController],
  providers: [DeviceGroupsService],
  exports: [DeviceGroupsService, MongooseModule],
})
export class DeviceGroupsModule {}
