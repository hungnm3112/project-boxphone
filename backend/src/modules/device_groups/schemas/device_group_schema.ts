import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type DeviceGroupDocument = HydratedDocument<DeviceGroup>;

@Schema({ collection: 'DeviceGroup', timestamps: true })
export class DeviceGroup {
  @Prop({ type: String, required: true, unique: true, trim: true })
  name!: string;

  @Prop({ type: String, required: true, default: '#10b981', trim: true })
  color!: string;

  @Prop({ type: String, required: false, default: null })
  description!: string | null;

  @Prop({ type: String, required: true, index: true })
  unsign_search!: string;

  @Prop({ type: Number, required: true, default: 1, index: true })
  status!: number;

  createdAt?: Date;
  updatedAt?: Date;
}

export const DeviceGroupSchema = SchemaFactory.createForClass(DeviceGroup);
