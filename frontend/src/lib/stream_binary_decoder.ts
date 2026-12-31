import {
  type DecodedBinaryStreamFrame,
  STREAM_CODEC_FLAGS,
} from '@/types/streams';

const STREAM_DEVICE_ID_BYTES = 24;
const STREAM_FRAME_HEADER_BYTES = 29;
const ascii_decoder = new TextDecoder('ascii');

/**
 * Unpacks a raw WebSocket `ArrayBuffer` matching Backend `pack_binary_stream_frame`:
 * `[24B ASCII device_id][1B codec_flag][2B UInt16BE width][2B UInt16BE height][Frame Bytes]`
 */
export function decode_binary_stream_frame(
  buffer: ArrayBuffer,
): DecodedBinaryStreamFrame | null {
  if (buffer.byteLength <= STREAM_FRAME_HEADER_BYTES) {
    return null;
  }

  const view = new DataView(buffer);
  const id_slice = new Uint8Array(buffer, 0, STREAM_DEVICE_ID_BYTES);
  const device_id = ascii_decoder.decode(id_slice);
  const codec_flag = view.getUint8(24);
  const width = view.getUint16(25, false);
  const height = view.getUint16(27, false);
  const frame_bytes = new Uint8Array(buffer, STREAM_FRAME_HEADER_BYTES);

  const mime_type =
    codec_flag === STREAM_CODEC_FLAGS.PNG
      ? 'image/png'
      : codec_flag === STREAM_CODEC_FLAGS.H264 ||
          codec_flag === STREAM_CODEC_FLAGS.H264_GRID
        ? 'video/avc'
        : 'image/jpeg';

  return {
    device_id,
    codec_flag,
    mime_type,
    width,
    height,
    frame_bytes,
  };
}

/**
 * Builds the WebSocket URL (`ws://...:1860/ws/streams?ticket=st_...`) while automatically
 * adapting `localhost` to the active LAN IP when accessed from another workstation on the LAN.
 */
export function resolve_stream_ws_url(
  ws_path: string,
  stream_ticket: string,
): string {
  const configured_base =
    process.env.NEXT_PUBLIC_WS_URL ?? 'ws://localhost:1860';
  const clean_path = ws_path.startsWith('/') ? ws_path : `/${ws_path}`;

  try {
    const parsed = new URL(configured_base);
    if (
      typeof window !== 'undefined' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      parsed.hostname = window.location.hostname;
    }
    parsed.pathname = clean_path;
    parsed.search = '';
    parsed.searchParams.set('ticket', stream_ticket);
    return parsed.toString();
  } catch {
    return `${configured_base.replace(/\/+$/, '')}${clean_path}?ticket=${encodeURIComponent(stream_ticket)}`;
  }
}
