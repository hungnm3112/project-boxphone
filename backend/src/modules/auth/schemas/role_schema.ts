import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type RoleDocument = HydratedDocument<Role>;

@Schema({ collection: 'Role', timestamps: true })
export class Role {
  @Prop({ type: String, required: true, unique: true, trim: true })
  name!: string;

  @Prop({ type: String, required: true, trim: true })
  display_name!: string;

  @Prop({ type: [String], required: true, default: [] })
  permissions!: string[];

  @Prop({ type: String, required: false, default: null })
  description!: string | null;

  @Prop({ type: Number, required: true, default: 1, index: true })
  status!: number;

  createdAt?: Date;
  updatedAt?: Date;
}

export const RoleSchema = SchemaFactory.createForClass(Role);
