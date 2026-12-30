import { Socket } from 'net';
import {
  BinaryFrameSender,
  STREAM_CODEC_FLAGS,
} from '../../types/streams_types';
import { pack_binary_stream_frame } from '../streams/stream_frame_protocol';
import {
  encode_scrcpy_touch_event,
  h264_contains_idr_keyframe,
} from './scrcpy_control_encoder';

export interface ScrcpyTargetDescriptor {
  device_id: string;
  serial: string;
  mac_address: string | null;
  ip_address: string;
  adb_port: number;
  screen_width: number;
  screen_height: number;
}

export interface ActiveSyntheticSwipe {
  timers: ReturnType<typeof setTimeout>[];
  in_flight: boolean;
  last_x: number;
  last_y: number;
}

export interface ActiveScrcpySession {
  device_id: string;
  descriptor: ScrcpyTargetDescriptor;
  requested_max_size: number;
  proc_socket: Socket;
  video_socket: Socket;
  control_socket: Socket;
  video_width: number;
  video_height: number;
  sps_pps_config: Buffer | null;
  last_keyframe_packet: Buffer | null;
  has_delta_since_keyframe: boolean;
  active_swipe: ActiveSyntheticSwipe | null;
  viewers: Map<string, BinaryFrameSender>;
  control_holders: Set<string>;
  clipboard_seq: bigint;
  closed: boolean;
}

export function abort_active_session_swipe(session: ActiveScrcpySession): void {
  const sw = session.active_swipe;
  if (!sw) return;
  session.active_swipe = null;
  for (const t of sw.timers) clearTimeout(t);
  if (sw.in_flight && !session.closed && !session.control_socket.destroyed) {
    session.control_socket.write(
      encode_scrcpy_touch_event({
        action: 'up',
        x_ratio: sw.last_x,
        y_ratio: sw.last_y,
        video_width: session.video_width,
        video_height: session.video_height,
      }),
    );
  }
}

export function run_serialized_session_swipe(
  session: ActiveScrcpySession,
  params: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    duration_ms: number;
  },
): boolean {
  if (session.closed || session.control_socket.destroyed) return false;
  abort_active_session_swipe(session);

  const steps = 5;
  const step_ms = Math.max(
    14,
    Math.round(Math.min(450, Math.max(75, params.duration_ms)) / steps),
  );
  const swipe_state: ActiveSyntheticSwipe = {
    timers: [],
    in_flight: true,
    last_x: params.x0,
    last_y: params.y0,
  };
  session.active_swipe = swipe_state;

  const ok = session.control_socket.write(
    encode_scrcpy_touch_event({
      action: 'down',
      x_ratio: params.x0,
      y_ratio: params.y0,
      video_width: session.video_width,
      video_height: session.video_height,
    }),
  );
  if (!ok && session.control_socket.destroyed) {
    session.active_swipe = null;
    return false;
  }

  for (let i = 1; i <= steps; i++) {
    const ratio = i / steps;
    const xi = params.x0 + (params.x1 - params.x0) * ratio;
    const yi = params.y0 + (params.y1 - params.y0) * ratio;
    const is_final = i === steps;

    const timer = setTimeout(() => {
      if (session.closed || session.control_socket.destroyed) return;
      if (session.active_swipe !== swipe_state) return;
      swipe_state.last_x = xi;
      swipe_state.last_y = yi;
      if (is_final) {
        swipe_state.in_flight = false;
        session.active_swipe = null;
      }
      session.control_socket.write(
        encode_scrcpy_touch_event({
          action: is_final ? 'up' : 'move',
          x_ratio: xi,
          y_ratio: yi,
          video_width: session.video_width,
          video_height: session.video_height,
        }),
      );
    }, i * step_ms);
    swipe_state.timers.push(timer);
  }
  return true;
}

export function teardown_scrcpy_session(session: ActiveScrcpySession): void {
  abort_active_session_swipe(session);
  session.closed = true;
  session.viewers.clear();
  session.control_holders.clear();
  session.video_socket.destroy();
  session.control_socket.destroy();
  session.proc_socket.destroy();
}

/**
 * Parses `scrcpy-server v1.25` 68-byte device header followed by 12-byte H.264 packet headers,
 * prepending SPS/PPS onto IDR keyframes and emitting 29-byte `/ws/streams` binary packets.
 */
export function attach_scrcpy_h264_parser(
  session: ActiveScrcpySession,
  initial_bytes: Buffer,
  on_drop: (sess: ActiveScrcpySession) => void,
): void {
  let vbuf = initial_bytes;
  let meta_parsed = false;

  const process_buffer = () => {
    if (session.closed) return;

    if (!meta_parsed) {
      if (vbuf.length < 68) return;
      meta_parsed = true;
      const vw = vbuf.readUInt16BE(64);
      const vh = vbuf.readUInt16BE(66);
      if (vw > 0 && vh > 0) {
        session.video_width = vw;
        session.video_height = vh;
      }
      vbuf = vbuf.subarray(68);
    }

    while (vbuf.length >= 12) {
      const is_config = (vbuf[0] & 0x80) !== 0;
      const pkt_size = vbuf.readUInt32BE(8);
      if (pkt_size <= 0 || pkt_size > 4_000_000) {
        on_drop(session);
        return;
      }
      if (vbuf.length < 12 + pkt_size) break;

      const nal = Buffer.from(vbuf.subarray(12, 12 + pkt_size));
      vbuf = vbuf.subarray(12 + pkt_size);

      if (is_config) {
        session.sps_pps_config = nal;
        continue;
      }

      const is_idr = h264_contains_idr_keyframe(nal);
      if (!is_idr && session.viewers.size === 0) {
        continue;
      }

      const frame_bytes =
        is_idr && session.sps_pps_config
          ? Buffer.concat([session.sps_pps_config, nal])
          : nal;

      const ws_packet = pack_binary_stream_frame({
        device_id: session.device_id,
        codec_flag: STREAM_CODEC_FLAGS.H264,
        width: session.video_width,
        height: session.video_height,
        frame_bytes,
      });

      if (is_idr) {
        session.last_keyframe_packet = ws_packet;
        session.has_delta_since_keyframe = false;
      } else {
        session.has_delta_since_keyframe = true;
      }

      for (const send_fn of session.viewers.values()) {
        send_fn(ws_packet);
      }
    }
  };

  process_buffer();

  session.video_socket.on('data', (chunk: Buffer) => {
    vbuf = vbuf.length === 0 ? chunk : Buffer.concat([vbuf, chunk]);
    process_buffer();
  });

  const handle_close = () => on_drop(session);
  session.video_socket.on('close', handle_close);
  session.video_socket.on('error', handle_close);
  session.control_socket.on('close', handle_close);
  session.control_socket.on('error', handle_close);
  session.proc_socket.on('error', () => undefined);
}
