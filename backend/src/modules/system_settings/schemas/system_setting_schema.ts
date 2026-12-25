import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type SystemSettingDocument = HydratedDocument<SystemSetting>;

@Schema({ collection: 'SystemSetting', timestamps: true })
export class SystemSetting {
  @Prop({
    type: String,
    required: true,
    unique: true,
    default: 'default',
    trim: true,
  })
  setting_key!: string;

  @Prop({
    type: String,
    required: true,
    default: '192.168.1.1-254',
    trim: true,
  })
  lan_subnet!: string;

  @Prop({ type: Number, required: true, default: 5555 })
  adb_port!: number;

  @Prop({ type: Number, required: true, default: 3 })
  grid_fps!: number;

  @Prop({ type: Number, required: true, default: 320 })
  grid_max_size!: number;

  @Prop({ type: Number, required: true, default: 30 })
  focus_fps!: number;

  @Prop({ type: Number, required: true, default: 1080 })
  focus_max_size!: number;

  @Prop({ type: Number, required: true, default: 4000000 })
  focus_bitrate!: number;

  @Prop({ type: Number, required: true, default: 20 })
  heartbeat_interval_sec!: number;

  @Prop({ type: Boolean, required: true, default: true })
  livestream_guard_enabled!: boolean;

  @Prop({ type: Number, required: true, default: 1, index: true })
  status!: number;

  createdAt?: Date;
  updatedAt?: Date;
}

export const SystemSettingSchema = SchemaFactory.createForClass(SystemSetting);
