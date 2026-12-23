import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { Role } from './role_schema';

export type UserDocument = HydratedDocument<User>;

@Schema({ collection: 'User', timestamps: true })
export class User {
  @Prop({ type: String, required: true, unique: true, trim: true })
  username!: string;

  @Prop({ type: String, required: true, select: false })
  password!: string;

  @Prop({ type: String, required: true, trim: true })
  full_name!: string;

  @Prop({ type: Types.ObjectId, ref: Role.name, required: true, index: true })
  role_id!: Types.ObjectId;

  @Prop({ type: Date, required: false, default: null })
  last_login_at!: Date | null;

  @Prop({ type: String, required: true, index: true })
  unsign_search!: string;

  @Prop({ type: Number, required: true, default: 1, index: true })
  status!: number;

  createdAt?: Date;
  updatedAt?: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);
