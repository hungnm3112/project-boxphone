import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdbModule } from '../adb/adb_module';
import { ApkPackagesModule } from '../apk_packages/apk_packages_module';
import { DeviceGroupsModule } from '../device_groups/device_groups_module';
import { DevicesModule } from '../devices/devices_module';
import { ExecutionLogsModule } from '../execution_logs/execution_logs_module';
import { FilesModule } from '../files/files_module';
import { ScriptsModule } from '../scripts/scripts_module';
import { ExecutionJobsController } from './execution_jobs_controller';
import { ExecutionJobsService } from './execution_jobs_service';
import { ExecutionWorkerService } from './execution_worker_service';
import {
  ExecutionJob,
  ExecutionJobSchema,
} from './schemas/execution_job_schema';

@Module({
  imports: [
    AdbModule,
    FilesModule,
    DevicesModule,
    DeviceGroupsModule,
    ApkPackagesModule,
    ScriptsModule,
    ExecutionLogsModule,
    MongooseModule.forFeature([
      { name: ExecutionJob.name, schema: ExecutionJobSchema },
    ]),
  ],
  controllers: [ExecutionJobsController],
  providers: [ExecutionJobsService, ExecutionWorkerService],
  exports: [ExecutionJobsService, ExecutionWorkerService, MongooseModule],
})
export class ExecutionJobsModule {}
