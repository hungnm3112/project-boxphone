import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { DeviceGroup } from '../../device_groups/schemas/device_group_schema';

export type DeviceDocument = HydratedDocument<Device>;

export const DEVICE_CONNECTION_STATUSES = ['online', 'offline', 'busy'] as const;
export type DeviceConnectionStatus = (typeof DEVICE_CONNECTION_STATUSES)[number];

@Schema({ collection: 'Device', timestamps: true })
export class Device {
  @Prop({ type: String, required: true, unique: true, trim: true })
  serial!: string;

  @Prop({ type: String, required: false, default: null })
  mac_address!: string | null;

  @Prop({ type: Number, required: false, default: null })
  slot_number!: number | null;

  @Prop({ type: String, required: true, trim: true })
  name!: string;

  @Prop({ type: String, required: true, index: true, trim: true })
  ip_address!: string;

  @Prop({ type: Number, required: true, default: 5555 })
  adb_port!: number;

  @Prop({ type: String, required: false, default: null })
  model!: string | null;

  @Prop({ type: String, required: false, default: null })
  android_version!: string | null;

  @Prop({ type: Number, required: false, default: 0 })
  sdk_int!: number;

  @Prop({ type: String, required: false, default: null })
  cpu_abi!: string | null;

  @Prop({ type: Boolean, required: true, default: false })
  is_rooted!: boolean;

  @Prop({ type: Number, required: true, default: 1080 })
  screen_width!: number;

  @Prop({ type: Number, required: true, default: 2220 })
  screen_height!: number;

  @Prop({ type: Number, required: true, default: 420 })
  screen_density!: number;

  @Prop({ type: Number, required: true, default: 100 })
  battery_level!: number;

  @Prop({
    type: Types.ObjectId,
    ref: DeviceGroup.name,
    required: false,
    default: null,
    index: true,
  })
  group_id!: Types.ObjectId | null;

  @Prop({
    type: String,
    enum: DEVICE_CONNECTION_STATUSES,
    required: true,
    default: 'offline',
    index: true,
  })
  connection_status!: DeviceConnectionStatus;

  @Prop({ type: Types.ObjectId, required: false, default: null })
  current_job_id!: Types.ObjectId | null;

  @Prop({ type: Date, required: false, default: null })
  last_seen_at!: Date | null;

  @Prop({ type: String, required: false, default: null })
  note!: string | null;

  @Prop({ type: String, required: true, index: true })
  unsign_search!: string;

  @Prop({ type: Number, required: true, default: 1, index: true })
  status!: number;

  createdAt?: Date;
  updatedAt?: Date;
}

export const DeviceSchema = SchemaFactory.createForClass(Device);

// Partial Unique Index cho phép nhiều thiết bị mới quét cùng để mac_address/slot_number = null
DeviceSchema.index(
  { mac_address: 1 },
  {
    unique: true,
    partialFilterExpression: { mac_address: { $type: 'string' } },
  },
);

DeviceSchema.index(
  { slot_number: 1 },
  {
    unique: true,
    partialFilterExpression: { slot_number: { $type: 'number' } },
  },
);
