/**
 * Binary Control Protocol Encoder for `scrcpy-server v1.25` (`ControlMessageReader`).
 *
 * Exact byte layouts in `scrcpy v1.25`:
 * - `TYPE_INJECT_KEYCODE` (0)     : 14 bytes (`[1B type][1B action][4B keycode][4B repeat][4B meta]`)
 * - `TYPE_INJECT_TOUCH_EVENT` (2) : 28 bytes (`[1B type][1B action][8B pointerId][4B x][4B y][2B w][2B h][2B pressure][4B buttons]`)
 * - `TYPE_SET_CLIPBOARD` (9)      : 14 + N bytes (`[1B type][8B sequence][1B paste][4B len][N UTF-8 bytes]`)
 */

const TYPE_INJECT_KEYCODE = 0;
const TYPE_INJECT_TOUCH_EVENT = 2;
const TYPE_SET_CLIPBOARD = 9;

const AMOTION_EVENT_ACTION_DOWN = 0;
const AMOTION_EVENT_ACTION_UP = 1;
const AMOTION_EVENT_ACTION_MOVE = 2;

const AKEY_EVENT_ACTION_DOWN = 0;
const AKEY_EVENT_ACTION_UP = 1;

const AMOTION_EVENT_BUTTON_PRIMARY = 1;
const POINTER_ID_MOUSE = -1n;

function clamp_coord(ratio: number, max_dim: number): number {
  const safe_dim = Math.max(1, Math.round(max_dim));
  const safe_ratio = Math.min(
    1,
    Math.max(0, Number.isFinite(ratio) ? ratio : 0),
  );
  return Math.min(safe_dim - 1, Math.max(0, Math.round(safe_ratio * safe_dim)));
}

export function encode_scrcpy_touch_event(params: {
  action: 'down' | 'move' | 'up';
  x_ratio: number;
  y_ratio: number;
  video_width: number;
  video_height: number;
}): Buffer {
  const buf = Buffer.alloc(28);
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
  buf.writeBigInt64BE(POINTER_ID_MOUSE, 2);
  buf.writeInt32BE(x, 10);
  buf.writeInt32BE(y, 14);
  buf.writeUInt16BE(vw, 18);
  buf.writeUInt16BE(vh, 20);
  buf.writeUInt16BE(is_up ? 0x0000 : 0xffff, 22);
  buf.writeInt32BE(is_up ? 0 : AMOTION_EVENT_BUTTON_PRIMARY, 24);
  return buf;
}

export function encode_scrcpy_keycode_tap(key_code: number): Buffer {
  const buf = Buffer.alloc(28);
  const safe_key = Math.round(key_code);
  buf.writeUInt8(TYPE_INJECT_KEYCODE, 0);
  buf.writeUInt8(AKEY_EVENT_ACTION_DOWN, 1);
  buf.writeInt32BE(safe_key, 2);

  buf.writeUInt8(TYPE_INJECT_KEYCODE, 14);
  buf.writeUInt8(AKEY_EVENT_ACTION_UP, 15);
  buf.writeInt32BE(safe_key, 16);
  return buf;
}

export function encode_scrcpy_clipboard_paste(
  unicode_text: string,
  sequence = 1n,
): Buffer {
  const utf8_bytes = Buffer.from(unicode_text, 'utf8');
  const buf = Buffer.alloc(14 + utf8_bytes.length);
  buf.writeUInt8(TYPE_SET_CLIPBOARD, 0);
  buf.writeBigUInt64BE(sequence, 1);
  buf.writeUInt8(1, 9); // paste = true
  buf.writeUInt32BE(utf8_bytes.length, 10);
  utf8_bytes.copy(buf, 14);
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
