/**
 * Binary Control Protocol Encoder for `scrcpy-server v2.7` (`ControlMessageReader`).
 *
 * Verified live on Samsung `SM-G950F` (Android 9) & `SM-N770F` (Android 13):
 * - `TYPE_INJECT_KEYCODE` (0)     : 14 bytes (`[1B type][1B action][4B keycode][4B repeat][4B meta]`)
 * - `TYPE_INJECT_TEXT` (1)        : 5 + N bytes (`[1B type][4B len][N UTF-8 ASCII bytes]`)
 * - `TYPE_INJECT_TOUCH_EVENT` (2) : 32 bytes (`[1B type][1B action][8B pointerId=0][4B x][4B y][2B w][2B h][2B pressure][4B actionButton=0][4B buttons=0]`)
 * - `TYPE_GET_CLIPBOARD` (8)      : 2 bytes (`[1B type][1B copyKey]`)
 * - `TYPE_SET_CLIPBOARD` (9)      : 14 + N bytes (`[1B type][8B seq][1B paste][4B len][N UTF-8 bytes]`)
 */

const TYPE_INJECT_KEYCODE = 0;
const TYPE_INJECT_TEXT = 1;
const TYPE_INJECT_TOUCH_EVENT = 2;
const TYPE_GET_CLIPBOARD = 8;
const TYPE_SET_CLIPBOARD = 9;

export const ANDROID_META_CTRL_ON = 0x1000;
export const ANDROID_META_SHIFT_ON = 0x0001;

const AMOTION_EVENT_ACTION_DOWN = 0;
const AMOTION_EVENT_ACTION_UP = 1;
const AMOTION_EVENT_ACTION_MOVE = 2;

const AKEY_EVENT_ACTION_DOWN = 0;
const AKEY_EVENT_ACTION_UP = 1;

const POINTER_ID_FINGER_0 = 0n;

function clamp_coord(ratio: number, max_dim: number): number {
  const safe_dim = Math.max(1, Math.round(max_dim));
  const safe_ratio = Math.min(
    1,
    Math.max(0, Number.isFinite(ratio) ? ratio : 0),
  );
  return Math.min(safe_dim - 1, Math.max(0, Math.round(safe_ratio * safe_dim)));
}

export function is_printable_ascii_text(text: string): boolean {
  return text.length > 0 && text.length <= 300 && /^[\x20-\x7E]+$/.test(text);
}

export function derive_device_scid_hex(
  channel: 'grid' | 'master',
  device_id: string,
): string {
  const clean_tail = device_id
    .replace(/[^0-9a-fA-F]/g, '')
    .slice(-7)
    .toLowerCase()
    .padStart(7, '0');
  return `${channel === 'grid' ? '1' : '2'}${clean_tail}`;
}

export function encode_scrcpy_touch_event(params: {
  action: 'down' | 'move' | 'up';
  x_ratio: number;
  y_ratio: number;
  video_width: number;
  video_height: number;
}): Buffer {
  const buf = Buffer.alloc(32);
  const is_up = params.action === 'up';
  const android_action =
    params.action === 'down'
      ? AMOTION_EVENT_ACTION_DOWN
      : is_up
        ? AMOTION_EVENT_ACTION_UP
        : AMOTION_EVENT_ACTION_MOVE;

  const vw = Math.max(2, Math.min(65535, Math.round(params.video_width)));
  const vh = Math.max(2, Math.min(65535, Math.round(params.video_height)));
  const x = clamp_coord(params.x_ratio, vw);
  const y = clamp_coord(params.y_ratio, vh);

  buf.writeUInt8(TYPE_INJECT_TOUCH_EVENT, 0);
  buf.writeUInt8(android_action, 1);
  buf.writeBigInt64BE(POINTER_ID_FINGER_0, 2);
  buf.writeInt32BE(x, 10);
  buf.writeInt32BE(y, 14);
  buf.writeUInt16BE(vw, 18);
  buf.writeUInt16BE(vh, 20);
  buf.writeUInt16BE(is_up ? 0x0000 : 0xffff, 22);
  buf.writeInt32BE(0, 24); // actionButton = 0
  buf.writeInt32BE(0, 28); // buttons = 0 (real capacitive finger touch)
  return buf;
}

export function encode_scrcpy_keycode_tap(
  key_code: number,
  meta_state = 0,
): Buffer {
  const buf = Buffer.alloc(28);
  const safe_key = Math.round(key_code);
  const safe_meta = Math.round(meta_state);
  buf.writeUInt8(TYPE_INJECT_KEYCODE, 0);
  buf.writeUInt8(AKEY_EVENT_ACTION_DOWN, 1);
  buf.writeInt32BE(safe_key, 2);
  buf.writeInt32BE(0, 6);
  buf.writeInt32BE(safe_meta, 10);

  buf.writeUInt8(TYPE_INJECT_KEYCODE, 14);
  buf.writeUInt8(AKEY_EVENT_ACTION_UP, 15);
  buf.writeInt32BE(safe_key, 16);
  buf.writeInt32BE(0, 20);
  buf.writeInt32BE(safe_meta, 24);
  return buf;
}

export function encode_scrcpy_get_clipboard(mode: 'copy' | 'cut'): Buffer {
  const buf = Buffer.alloc(2);
  buf.writeUInt8(TYPE_GET_CLIPBOARD, 0);
  buf.writeUInt8(mode === 'cut' ? 2 : 1, 1);
  return buf;
}

export function encode_scrcpy_set_clipboard(
  unicode_text: string,
  sequence: bigint,
  paste = true,
): Buffer {
  const utf8_bytes = Buffer.from(unicode_text, 'utf8');
  const buf = Buffer.alloc(14 + utf8_bytes.length);
  buf.writeUInt8(TYPE_SET_CLIPBOARD, 0);
  buf.writeBigUInt64BE(sequence, 1);
  buf.writeUInt8(paste ? 1 : 0, 9);
  buf.writeUInt32BE(utf8_bytes.length, 10);
  utf8_bytes.copy(buf, 14);
  return buf;
}

export function encode_scrcpy_inject_text(ascii_text: string): Buffer {
  const utf8_bytes = Buffer.from(ascii_text, 'utf8');
  const buf = Buffer.alloc(5 + utf8_bytes.length);
  buf.writeUInt8(TYPE_INJECT_TEXT, 0);
  buf.writeUInt32BE(utf8_bytes.length, 1);
  utf8_bytes.copy(buf, 5);
  return buf;
}

export function h264_contains_idr_keyframe(nal_buf: Buffer): boolean {
  for (let i = 0; i < nal_buf.length - 4; i++) {
    if (nal_buf[i] === 0 && nal_buf[i + 1] === 0) {
      if (nal_buf[i + 2] === 1) {
        if ((nal_buf[i + 3] & 0x1f) === 5) return true;
        i += 3;
      } else if (
        nal_buf[i + 2] === 0 &&
        nal_buf[i + 3] === 1 &&
        i + 4 < nal_buf.length
      ) {
        if ((nal_buf[i + 4] & 0x1f) === 5) return true;
        i += 4;
      }
    }
  }
  return false;
}
