export const STREAM_WS_PATH = '/ws/streams';
export const STREAM_TICKET_TTL_SEC = 60;

export const STREAM_CODEC_FLAGS = {
  JPEG: 0x01,
  PNG: 0x02,
  H264: 0x03,
  H264_GRID: 0x04,
} as const;

export type StreamCodecFlag =
  (typeof STREAM_CODEC_FLAGS)[keyof typeof STREAM_CODEC_FLAGS];

export interface StreamTicketResponse {
  stream_ticket: string;
  ws_path: string;
  expires_in_sec: number;
}

export interface StreamTicketRecord {
  ticket: string;
  user_id: string;
  username: string;
  permissions: string[];
  expires_at: number;
}

export interface SubscribeGridPayload {
  device_ids: string[];
  fps?: number;
  max_size?: number;
}

export interface UnsubscribeGridPayload {
  device_ids: string[];
}

export interface SubscribeFocusPayload {
  master_device_id: string;
  slave_device_ids?: string[];
  fps?: number;
  max_size?: number;
  bitrate?: number;
  prefer_jpeg?: boolean;
  force_fresh?: boolean;
}

export interface UnsubscribeFocusPayload {
  master_device_id?: string;
}

export interface WarmSlavesPayload {
  slave_device_ids: string[];
  hd_master_pool?: boolean;
}

export interface HoverPredictPayload {
  device_id: string | null;
  fps?: number;
  max_size?: number;
  bitrate?: number;
}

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

export interface ControlInputPayload {
  master_device_id: string;
  slave_device_ids?: string[];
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

export interface DeviceClipboardPayload {
  device_id: string;
  text: string;
}

export interface DeviceStatusChangedPayload {
  device_id: string;
  connection_status: 'online' | 'offline' | 'busy';
  ip_address: string;
  battery_level: number;
  current_job_id: string | null;
}

export interface JobProgressUpdatedPayload {
  job_id: string;
  ID: string;
  job_type: 'run_script' | 'install_apk';
  job_status: 'pending' | 'running' | 'completed' | 'stopped' | 'failed';
  total_devices: number;
  success_count: number;
  failed_count: number;
  updated_device?: {
    device_id: string;
    device_status: 'pending' | 'running' | 'completed' | 'failed' | 'stopped';
    current_loop: number;
    current_step: number;
    error_message: string | null;
  };
}

export interface WsIncomingMessage {
  event: string;
  data?: unknown;
}

export interface WsOutgoingMessage<T = unknown> {
  event: string;
  data: T;
}

export type BinaryFrameSender = (binary_packet: Buffer) => void;

export interface SubscriberSlot {
  fps: number;
  max_size: number;
  is_focus?: boolean;
  send_frame: BinaryFrameSender;
}

export interface SharedDeviceProducer {
  device_id: string;
  serial: string;
  mac_address: string | null;
  ip_address: string;
  adb_port: number;
  subscribers: Map<string, SubscriberSlot>;
  effective_fps: number;
  effective_max_size: number;
  timer: ReturnType<typeof setTimeout> | null;
  in_flight: boolean;
  stopped: boolean;
  consecutive_failures: number;
  last_packet: Buffer | null;
  last_packet_at: number;
}
