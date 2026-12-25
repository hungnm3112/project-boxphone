export const STREAM_WS_PATH = '/ws/streams';
export const STREAM_TICKET_TTL_SEC = 60;

export const STREAM_CODEC_FLAGS = {
  JPEG: 0x01,
  PNG: 0x02,
  H264: 0x03,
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

export interface DeviceStatusChangedPayload {
  device_id: string;
  connection_status: 'online' | 'offline' | 'busy';
  ip_address: string;
  battery_level: number;
  current_job_id: string | null;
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
