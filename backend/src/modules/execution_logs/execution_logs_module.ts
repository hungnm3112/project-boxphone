import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ExecutionLogsController } from './execution_logs_controller';
import { ExecutionLogsService } from './execution_logs_service';
import {
  ExecutionLog,
  ExecutionLogSchema,
} from './schemas/execution_log_schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ExecutionLog.name, schema: ExecutionLogSchema },
    ]),
  ],
  controllers: [ExecutionLogsController],
  providers: [ExecutionLogsService],
  exports: [ExecutionLogsService, MongooseModule],
})
export class ExecutionLogsModule {}
