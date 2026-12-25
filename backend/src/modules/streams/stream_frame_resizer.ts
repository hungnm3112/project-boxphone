import { Types } from 'mongoose';
import sharp from 'sharp';
import {
  SharedDeviceProducer,
  STREAM_CODEC_FLAGS,
} from '../../types/streams_types';
import { pack_binary_stream_frame } from './stream_frame_protocol';

export function clamp_stream_int(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) {
    return min;
  }
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function sanitize_device_id_list(
  raw_ids: unknown,
  max_count = 60,
): string[] {
  if (!Array.isArray(raw_ids)) {
    return [];
  }
  return Array.from(
    new Set(
      raw_ids
        .filter((id): id is string => typeof id === 'string')
        .map((id) => id.trim())
        .filter((id) => id.length === 24 && Types.ObjectId.isValid(id)),
    ),
  ).slice(0, max_count);
}

export function create_shared_producer(params: {
  device_id: string;
  serial: string;
  mac_address: string | null;
  ip_address: string;
  adb_port: number;
  fps: number;
  max_size: number;
}): SharedDeviceProducer {
  return {
    device_id: params.device_id,
    serial: params.serial,
    mac_address: params.mac_address,
    ip_address: params.ip_address,
    adb_port: params.adb_port,
    subscribers: new Map(),
    effective_fps: params.fps,
    effective_max_size: params.max_size,
    timer: null,
    in_flight: false,
    stopped: false,
    consecutive_failures: 0,
    last_packet: null,
    last_packet_at: 0,
  };
}

export function recompute_producer_targets(producer: SharedDeviceProducer): void {
  let max_fps = 1;
  let max_size = 160;
  for (const sub of producer.subscribers.values()) {
    if (sub.fps > max_fps) max_fps = sub.fps;
    if (sub.max_size > max_size) max_size = sub.max_size;
  }
  producer.effective_fps = max_fps;
  producer.effective_max_size = max_size;
}

export function stop_shared_producer(producer: SharedDeviceProducer): void {
  producer.stopped = true;
  if (producer.timer) {
    clearTimeout(producer.timer);
    producer.timer = null;
  }
  producer.subscribers.clear();
  producer.last_packet = null;
}

export function broadcast_packet_deduped(
  producer: SharedDeviceProducer,
  binary_packet: Buffer,
): void {
  const delivered_clients = new Set<string>();
  for (const [slot_key, sub] of producer.subscribers.entries()) {
    const base_client = slot_key.split(':')[0];
    if (delivered_clients.has(base_client)) continue;
    delivered_clients.add(base_client);
    sub.send_frame(binary_packet);
  }
}

export async function encode_grid_jpeg_packet(params: {
  device_id: string;
  png_buffer: Buffer;
  max_size: number;
  quality?: number;
}): Promise<Buffer> {
  const auto_quality = params.quality ?? (params.max_size > 480 ? 74 : 55);
  const resized = await sharp(params.png_buffer)
    .resize({
      width: params.max_size,
      height: params.max_size,
      fit: 'inside',
      withoutEnlargement: true,
      fastShrinkOnLoad: true,
    })
    .jpeg({ quality: auto_quality })
    .toBuffer({ resolveWithObject: true });

  return pack_binary_stream_frame({
    device_id: params.device_id,
    codec_flag: STREAM_CODEC_FLAGS.JPEG,
    width: resized.info.width,
    height: resized.info.height,
    frame_bytes: resized.data,
  });
}
