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
