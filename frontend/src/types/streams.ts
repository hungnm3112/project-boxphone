import type { DeviceConnectionStatus } from './devices';

export type GridColumnDensity = 6 | 8 | 10;
export type GridFpsOption = 2 | 3 | 5;

export type WsStreamConnectionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'paused'
  | 'error';

export const STREAM_CODEC_FLAGS = {
  JPEG: 0x01,
  PNG: 0x02,
  H264: 0x03,
  H264_GRID: 0x04,
} as const;

export interface StreamTicketPayload {
  stream_ticket: string;
  ws_path: string;
  expires_in_sec: number;
}

export interface DecodedBinaryStreamFrame {
  device_id: string;
  codec_flag: number;
  mime_type: 'image/jpeg' | 'image/png' | 'video/avc';
  width: number;
  height: number;
  frame_bytes: Uint8Array;
}

export interface RealtimeDeviceStatusPatch {
  device_id: string;
  connection_status: DeviceConnectionStatus;
  ip_address: string;
  battery_level: number;
  current_job_id: string | null;
}

export interface StreamBandwidthStats {
  frames_per_sec: number;
  kilobytes_per_sec: number;
  subscribed_count: number;
}

export type DeviceCanvasFrameHandler = (
  frame: DecodedBinaryStreamFrame,
) => void;

export type ControlInputActionType =
  | 'tap'
  | 'swipe'
  | 'touch_down'
  | 'touch_move'
  | 'touch_up'
  | 'key_event'
  | 'paste_text'
  | 'copy_clipboard'
  | 'cut_clipboard';

export interface WsControlInputPayload {
  master_device_id: string;
  slave_device_ids: string[];
  action_type: ControlInputActionType;
  x_ratio?: number | null;
  y_ratio?: number | null;
  end_x_ratio?: number | null;
  end_y_ratio?: number | null;
  duration_ms?: number | null;
  key_code?: number | null;
  meta_state?: number | null;
  unicode_text?: string | null;
}

export type BatchDeviceCommandType =
  | 'reboot'
  | 'wake'
  | 'mock_battery_full'
  | 'open_facebook'
  | 'open_facebook_url'
  | 'rotate_portrait'
  | 'rotate_landscape'
  | 'key_event'
  | 'paste_text';

export interface BatchDeviceCommandPayload {
  device_ids: string[];
  command_type: BatchDeviceCommandType;
  key_code?: number | null;
  unicode_text?: string | null;
  target_url?: string | null;
}

export interface DeviceCommandSummary {
  total: number;
  succeeded: number;
  failed: number;
}
