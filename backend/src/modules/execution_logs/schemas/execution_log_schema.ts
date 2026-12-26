import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type ExecutionLogDocument = HydratedDocument<ExecutionLog>;

export const EXECUTION_LOG_STATUSES = ['success', 'failed', 'skipped'] as const;
export type ExecutionLogStatus = (typeof EXECUTION_LOG_STATUSES)[number];

/**
 * Immutable Audit Log (`ExecutionLog` — SoD: SYSTEM_INTERNAL write only, Admin read only).
 */
@Schema({ collection: 'ExecutionLog', timestamps: true })
export class ExecutionLog {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'ExecutionJob', required: true, index: true })
  job_id!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Device', required: true, index: true })
  device_id!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Script', default: null, index: true })
  script_id!: Types.ObjectId | null;

  @Prop({ required: true, default: 1 })
  loop_index!: number;

  @Prop({ required: true, default: 1 })
  step_order!: number;

  @Prop({ required: true })
  action_type!: string;

  @Prop({ required: true, enum: EXECUTION_LOG_STATUSES, index: true })
  log_status!: ExecutionLogStatus;

  @Prop({ required: true, default: 0 })
  duration_ms!: number;

  @Prop({ required: true })
  message!: string;

  @Prop({ type: String, default: null })
  error_detail!: string | null;

  @Prop({ required: true, default: 1, index: true })
  status!: number;

  createdAt?: Date;
  updatedAt?: Date;
}

export const ExecutionLogSchema = SchemaFactory.createForClass(ExecutionLog);
ExecutionLogSchema.index({ job_id: 1, device_id: 1, createdAt: -1 });
ExecutionLogSchema.index({ device_id: 1, log_status: 1, createdAt: -1 });
ExecutionLogSchema.index({ createdAt: -1 });
