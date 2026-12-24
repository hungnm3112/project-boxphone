import { StreamCodecFlag } from '../../types/streams_types';

/**
 * Binary Frame Wire Protocol for `/ws/streams` (`stream:frame`):
 * - Bytes [0..23]  (24 bytes): ASCII MongoDB ObjectId (`device_id`)
 * - Byte  [24]     (1 byte)  : `codec_flag` (`0x01` JPEG, `0x02` PNG, `0x03` H264)
 * - Bytes [25..26] (2 bytes) : `width` (`UInt16BE`)
 * - Bytes [27..28] (2 bytes) : `height` (`UInt16BE`)
 * - Bytes [29..N]            : Raw binary frame payload (zero Base64)
 */
export const STREAM_DEVICE_ID_BYTES = 24;
export const STREAM_FRAME_HEADER_BYTES = 29;

export interface BinaryStreamFrameInput {
  device_id: string;
  codec_flag: StreamCodecFlag;
  width: number;
  height: number;
  frame_bytes: Buffer;
}

export interface ParsedBinaryStreamFrame {
  device_id: string;
  codec_flag: number;
  width: number;
  height: number;
  frame_bytes: Buffer;
}

export function pack_binary_stream_frame(
  input: BinaryStreamFrameInput,
): Buffer {
  const normalized_id = input.device_id.trim();
  if (Buffer.byteLength(normalized_id, 'ascii') !== STREAM_DEVICE_ID_BYTES) {
    throw new Error(
      `Invalid device_id length for binary frame: expected ${STREAM_DEVICE_ID_BYTES} ASCII chars`,
    );
  }

  const total_len = STREAM_FRAME_HEADER_BYTES + input.frame_bytes.length;
  const out = Buffer.allocUnsafe(total_len);

  out.write(normalized_id, 0, STREAM_DEVICE_ID_BYTES, 'ascii');
  out.writeUInt8(input.codec_flag & 0xff, 24);
  out.writeUInt16BE(Math.max(0, Math.min(65535, Math.round(input.width))), 25);
  out.writeUInt16BE(
    Math.max(0, Math.min(65535, Math.round(input.height))),
    27,
  );
  input.frame_bytes.copy(out, STREAM_FRAME_HEADER_BYTES);

  return out;
}

export function unpack_binary_stream_frame(
  packet: Buffer,
): ParsedBinaryStreamFrame | null {
  if (packet.length <= STREAM_FRAME_HEADER_BYTES) {
    return null;
  }

  const device_id = packet
    .subarray(0, STREAM_DEVICE_ID_BYTES)
    .toString('ascii');
  const codec_flag = packet.readUInt8(24);
  const width = packet.readUInt16BE(25);
  const height = packet.readUInt16BE(27);
  const frame_bytes = packet.subarray(STREAM_FRAME_HEADER_BYTES);

  return {
    device_id,
    codec_flag,
    width,
    height,
    frame_bytes,
  };
}
