import { Types } from 'mongoose';

export const MAX_APK_FILE_SIZE_BYTES = 300 * 1024 * 1024; // 300 MB

export const SCRIPT_ACTION_TYPES = [
  'open_app',
  'close_app',
  'install_apk',
  'tap_ratio',
  'swipe_ratio',
  'tap_selector',
  'input_text',
  'key_event',
  'wait',
] as const;

export type ScriptActionType = (typeof SCRIPT_ACTION_TYPES)[number];

export const SELECTOR_TYPES = ['text', 'resource_id', 'content_desc'] as const;
export type UiSelectorType = (typeof SELECTOR_TYPES)[number];

export const STEP_ON_ERROR_POLICIES = ['stop_device', 'continue'] as const;
export type StepOnErrorPolicy = (typeof STEP_ON_ERROR_POLICIES)[number];

export interface UploadedDiskFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  size: number;
  destination: string;
  filename: string;
  path: string;
}

export interface StoredApkFileMeta {
  file_name: string;
  file_path: string;
  file_size: number;
}

export interface ApkPackageLookupItem {
  _id: Types.ObjectId;
  name: string;
  package_name: string;
  version_name: string;
  file_name: string;
  file_size: number;
}

export interface ApkPackageItem extends ApkPackageLookupItem {
  file_path: string;
  description: string | null;
  status: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ScriptLookupItem {
  _id: Types.ObjectId;
  name: string;
  description: string | null;
  loop_count: number;
  total_steps: number;
}

export interface ScriptSummaryItem extends ScriptLookupItem {
  status: number;
  createdAt?: Date;
  updatedAt?: Date;
}
