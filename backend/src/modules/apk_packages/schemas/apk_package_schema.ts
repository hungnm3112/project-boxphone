import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ApkPackageDocument = HydratedDocument<ApkPackage>;

@Schema({ collection: 'ApkPackage', timestamps: true })
export class ApkPackage {
  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ required: true, trim: true, index: true })
  package_name!: string;

  @Prop({ required: true, trim: true })
  version_name!: string;

  @Prop({ required: true, trim: true })
  file_name!: string;

  @Prop({ required: true, trim: true })
  file_path!: string;

  @Prop({ required: true, default: 0 })
  file_size!: number;

  @Prop({ type: String, default: null })
  description!: string | null;

  @Prop({ required: true, index: true })
  unsign_search!: string;

  @Prop({ required: true, default: 1, index: true })
  status!: number;

  createdAt?: Date;
  updatedAt?: Date;
}

export const ApkPackageSchema = SchemaFactory.createForClass(ApkPackage);
