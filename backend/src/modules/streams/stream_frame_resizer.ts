import { Types } from 'mongoose';
import sharp from 'sharp';
import { STREAM_CODEC_FLAGS } from '../../types/streams_types';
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

/**
 * Downscales a raw Android PNG frame proportionally (`fit: 'inside'`) to `max_size`
 * and packs it into the 29-byte binary `/ws/streams` wire frame.
 */
export async function encode_grid_jpeg_packet(params: {
  device_id: string;
  png_buffer: Buffer;
  max_size: number;
  quality?: number;
}): Promise<Buffer> {
  const resized = await sharp(params.png_buffer)
    .resize({
      width: params.max_size,
      height: params.max_size,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .jpeg({ quality: params.quality ?? 55 })
    .toBuffer({ resolveWithObject: true });

  return pack_binary_stream_frame({
    device_id: params.device_id,
    codec_flag: STREAM_CODEC_FLAGS.JPEG,
    width: resized.info.width,
    height: resized.info.height,
    frame_bytes: resized.data,
  });
}
