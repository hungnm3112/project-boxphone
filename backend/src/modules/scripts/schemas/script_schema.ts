import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';
import {
  SCRIPT_ACTION_TYPES,
  ScriptActionType,
  STEP_ON_ERROR_POLICIES,
  StepOnErrorPolicy,
  UiSelectorType,
} from '../../../types/automation_types';

export type ScriptDocument = HydratedDocument<Script>;

@Schema({ _id: false })
export class ScriptStep {
  @Prop({ required: true })
  step_order!: number;

  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ required: true, enum: SCRIPT_ACTION_TYPES })
  action_type!: ScriptActionType;

  @Prop({ type: Number, default: null })
  x_ratio!: number | null;

  @Prop({ type: Number, default: null })
  y_ratio!: number | null;

  @Prop({ type: Number, default: null })
  end_x_ratio!: number | null;

  @Prop({ type: Number, default: null })
  end_y_ratio!: number | null;

  @Prop({ type: Number, default: 300 })
  duration_ms!: number;

  @Prop({ type: String, default: null })
  selector_type!: UiSelectorType | null;

  @Prop({ type: String, default: null })
  selector_value!: string | null;

  @Prop({ type: String, default: null })
  input_text!: string | null;

  @Prop({ type: Number, default: null })
  key_code!: number | null;

  @Prop({ type: String, default: null })
  package_name!: string | null;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'ApkPackage', default: null })
  apk_id!: Types.ObjectId | null;

  @Prop({ type: Number, default: 1000 })
  delay_ms!: number;

  @Prop({ type: Number, default: 10000 })
  timeout_ms!: number;

  @Prop({ required: true, enum: STEP_ON_ERROR_POLICIES, default: 'stop_device' })
  on_error!: StepOnErrorPolicy;
}

export const ScriptStepSchema = SchemaFactory.createForClass(ScriptStep);

@Schema({ collection: 'Script', timestamps: true })
export class Script {
  @Prop({ required: true, unique: true, trim: true })
  name!: string;

  @Prop({ type: String, default: null })
  description!: string | null;

  @Prop({ required: true, default: 1 })
  loop_count!: number;

  @Prop({ type: [ScriptStepSchema], default: [] })
  steps!: ScriptStep[];

  @Prop({ required: true, default: 0 })
  total_steps!: number;

  @Prop({ required: true, index: true })
  unsign_search!: string;

  @Prop({ required: true, default: 1, index: true })
  status!: number;

  createdAt?: Date;
  updatedAt?: Date;
}

export const ScriptSchema = SchemaFactory.createForClass(Script);
