import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type ExecutionJobDocument = HydratedDocument<ExecutionJob>;

export const EXECUTION_JOB_TYPES = ['run_script', 'install_apk'] as const;
export type ExecutionJobType = (typeof EXECUTION_JOB_TYPES)[number];

export const EXECUTION_JOB_STATUSES = [
  'pending',
  'running',
  'completed',
  'stopped',
  'failed',
] as const;
export type ExecutionJobStatus = (typeof EXECUTION_JOB_STATUSES)[number];

export const JOB_DEVICE_STATUSES = [
  'pending',
  'running',
  'completed',
  'failed',
  'stopped',
] as const;
export type JobDeviceStatus = (typeof JOB_DEVICE_STATUSES)[number];

@Schema({ _id: false })
export class JobDeviceResult {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Device', required: true })
  device_id!: Types.ObjectId;

  @Prop({ required: true, enum: JOB_DEVICE_STATUSES, default: 'pending' })
  device_status!: JobDeviceStatus;

  @Prop({ required: true, default: 0 })
  current_loop!: number;

  @Prop({ required: true, default: 0 })
  current_step!: number;

  @Prop({ type: String, default: null })
  error_message!: string | null;

  @Prop({ type: Date, default: null })
  started_at!: Date | null;

  @Prop({ type: Date, default: null })
  finished_at!: Date | null;
}

export const JobDeviceResultSchema =
  SchemaFactory.createForClass(JobDeviceResult);

@Schema({ collection: 'ExecutionJob', timestamps: true })
export class ExecutionJob {
  @Prop({ required: true, unique: true, trim: true })
  ID!: string;

  @Prop({ required: true, enum: EXECUTION_JOB_TYPES, index: true })
  job_type!: ExecutionJobType;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Script', default: null, index: true })
  script_id!: Types.ObjectId | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'ApkPackage', default: null, index: true })
  apk_id!: Types.ObjectId | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'DeviceGroup', default: null, index: true })
  group_id!: Types.ObjectId | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  triggered_by!: Types.ObjectId;

  @Prop({ type: [SchemaTypes.ObjectId], ref: 'Device', default: [], index: true })
  target_device_ids!: Types.ObjectId[];

  @Prop({ type: [JobDeviceResultSchema], default: [] })
  device_results!: JobDeviceResult[];

  @Prop({ required: true, default: 0 })
  total_devices!: number;

  @Prop({ required: true, default: 0 })
  success_count!: number;

  @Prop({ required: true, default: 0 })
  failed_count!: number;

  @Prop({ required: true, enum: EXECUTION_JOB_STATUSES, default: 'pending', index: true })
  job_status!: ExecutionJobStatus;

  @Prop({ type: Date, default: null })
  started_at!: Date | null;

  @Prop({ type: Date, default: null })
  finished_at!: Date | null;

  @Prop({ required: true, index: true })
  unsign_search!: string;

  @Prop({ required: true, default: 1, index: true })
  status!: number;

  createdAt?: Date;
  updatedAt?: Date;
}

export const ExecutionJobSchema = SchemaFactory.createForClass(ExecutionJob);
ExecutionJobSchema.index({ job_status: 1, createdAt: -1 });
