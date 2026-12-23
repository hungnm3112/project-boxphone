import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { User } from './user_schema';

export type RefreshTokenDocument = HydratedDocument<RefreshToken>;

@Schema({ collection: 'RefreshToken', timestamps: true })
export class RefreshToken {
  @Prop({ type: Types.ObjectId, ref: User.name, required: true, index: true })
  user_id!: Types.ObjectId;

  @Prop({ type: String, required: true, unique: true })
  token!: string;

  @Prop({ type: String, required: false, default: null })
  user_agent!: string | null;

  @Prop({ type: String, required: false, default: null })
  ip_address!: string | null;

  @Prop({ type: Date, required: true, index: true })
  expired_at!: Date;

  @Prop({ type: Date, required: false, default: null })
  revoked_at!: Date | null;

  @Prop({ type: Number, required: true, default: 1, index: true })
  status!: number;

  createdAt?: Date;
  updatedAt?: Date;
}

export const RefreshTokenSchema = SchemaFactory.createForClass(RefreshToken);
