import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdbModule } from '../adb/adb_module';
import { DeviceCommandsModule } from '../device_commands/device_commands_module';
import { Device, DeviceSchema } from '../devices/schemas/device_schema';
import { SystemSettingsModule } from '../system_settings/system_settings_module';
import { ScrcpyStreamService } from './scrcpy_stream_service';
import { StreamTicketService } from './stream_ticket_service';
import { StreamWsRouter } from './stream_ws_router';
import { StreamsController } from './streams_controller';
import { StreamsGateway } from './streams_gateway';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Device.name, schema: DeviceSchema }]),
    AdbModule,
    SystemSettingsModule,
    DeviceCommandsModule,
  ],
  controllers: [StreamsController],
  providers: [
    StreamTicketService,
    ScrcpyStreamService,
    StreamWsRouter,
    StreamsGateway,
  ],
  exports: [StreamTicketService, ScrcpyStreamService, StreamsGateway],
})
export class StreamsModule {}
