import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Socket } from 'net';
import { BinaryFrameSender } from '../../types/streams_types';
import { AdbBlacklistGuard } from './adb_blacklist_guard';
import { AdbScrcpyTunnel, REMOTE_SCRCPY_JAR_PATH } from './adb_scrcpy_tunnel';
import {
  encode_scrcpy_inject_text, encode_scrcpy_keycode_tap, encode_scrcpy_touch_event,
} from './scrcpy_control_encoder';
import {
  abort_active_session_swipe, ActiveScrcpySession, attach_scrcpy_h264_parser,
  run_serialized_session_swipe, ScrcpyTargetDescriptor, teardown_scrcpy_session,
} from './scrcpy_h264_stream_reader';

export type { ScrcpyTargetDescriptor };

@Injectable()
export class ScrcpyFocusSessionManager implements OnModuleDestroy {
  private readonly logger = new Logger(ScrcpyFocusSessionManager.name);
  private readonly sessions = new Map<string, ActiveScrcpySession>();
  private readonly pending_starts = new Map<
    string,
    { max_size: number; task: Promise<ActiveScrcpySession | null> }
  >();

  constructor(
    private readonly blacklist_guard: AdbBlacklistGuard,
    private readonly tunnel: AdbScrcpyTunnel,
  ) {}

  onModuleDestroy(): void {
    for (const sess of this.sessions.values()) {
      teardown_scrcpy_session(sess);
    }
    this.sessions.clear();
  }

  has_active_video_viewers(device_id: string): boolean {
    const s = this.sessions.get(device_id);
    return Boolean(s && !s.closed && s.viewers.size > 0);
  }

  has_any_active_video_viewers(): boolean {
    for (const s of this.sessions.values()) {
      if (!s.closed && s.viewers.size > 0) return true;
    }
    return false;
  }

  has_fast_control_socket(device_id: string): boolean {
    const s = this.sessions.get(device_id);
    return Boolean(s && !s.closed && !s.control_socket.destroyed);
  }

  async attach_master_viewer(params: {
    client_id: string;
    device: ScrcpyTargetDescriptor;
    max_fps: number;
    max_size: number;
    bitrate: number;
    force_fresh?: boolean;
    send_frame: BinaryFrameSender;
  }): Promise<boolean> {
    if (this.blacklist_guard.is_device_blacklisted(params.device)) {
      return false;
    }

    const existing = this.sessions.get(params.device.device_id);
    const target_size = Math.min(1920, Math.max(720, params.max_size));
    // Tuyệt đối không dùng lại phiên Slave 360px hoặc phiên đã trôi P-frame
    if (
      existing &&
      !existing.closed &&
      !params.force_fresh &&
      existing.requested_max_size >= 720 &&
      !existing.has_delta_since_keyframe &&
      existing.last_keyframe_packet
    ) {
      existing.viewers.set(params.client_id, params.send_frame);
      existing.control_holders.add(params.client_id);
      params.send_frame(existing.last_keyframe_packet);
      return true;
    }
    if (existing && !existing.closed) {
      this.drop_session(existing);
    }

    const started = await this.ensure_session_started(params.device, {
      max_size: target_size,
      max_fps: Math.min(60, Math.max(30, params.max_fps)),
      bitrate: Math.min(8_000_000, Math.max(2_500_000, params.bitrate)),
    });
    if (!started) return false;

    started.viewers.set(params.client_id, params.send_frame);
    started.control_holders.add(params.client_id);
    if (started.last_keyframe_packet) {
      params.send_frame(started.last_keyframe_packet);
    }
    return true;
  }

  async warm_slave_control_session(
    client_id: string,
    device: ScrcpyTargetDescriptor,
  ): Promise<boolean> {
    if (this.blacklist_guard.is_device_blacklisted(device)) return false;
    const existing = this.sessions.get(device.device_id);
    if (existing && !existing.closed) {
      existing.control_holders.add(client_id);
      return true;
    }
    const started = await this.ensure_session_started(device, {
      max_size: 360,
      max_fps: 5,
      bitrate: 300_000,
    });
    if (!started) return false;
    started.control_holders.add(client_id);
    return true;
  }

  detach_client(client_id: string, specific_device_id?: string): void {
    for (const [device_id, sess] of this.sessions.entries()) {
      if (specific_device_id && device_id !== specific_device_id) continue;
      sess.viewers.delete(client_id);
      sess.control_holders.delete(client_id);
      if (sess.viewers.size === 0 && sess.control_holders.size === 0) {
        teardown_scrcpy_session(sess);
        this.sessions.delete(device_id);
      }
    }
  }

  purge_blacklisted_sessions(): void {
    for (const [device_id, sess] of this.sessions.entries()) {
      if (this.blacklist_guard.is_device_blacklisted(sess.descriptor)) {
        teardown_scrcpy_session(sess);
        this.sessions.delete(device_id);
      }
    }
  }

  inject_touch(device_id: string, action: 'down' | 'move' | 'up', x_ratio: number, y_ratio: number): boolean {
    const s = this.sessions.get(device_id);
    if (!s || s.closed || s.control_socket.destroyed) return false;
    if (action === 'down') abort_active_session_swipe(s);
    return s.control_socket.write(
      encode_scrcpy_touch_event({ action, x_ratio, y_ratio, video_width: s.video_width, video_height: s.video_height }),
    );
  }

  inject_smooth_swipe(
    device_id: string,
    params: { x0: number; y0: number; x1: number; y1: number; duration_ms: number },
  ): boolean {
    const s = this.sessions.get(device_id);
    if (!s || s.closed || s.control_socket.destroyed) return false;
    return run_serialized_session_swipe(s, params);
  }

  inject_keycode(device_id: string, key_code: number): boolean {
    const s = this.sessions.get(device_id);
    if (!s || s.closed || s.control_socket.destroyed) return false;
    return s.control_socket.write(encode_scrcpy_keycode_tap(key_code));
  }

  inject_ascii_text(device_id: string, ascii_text: string): boolean {
    const s = this.sessions.get(device_id);
    if (!s || s.closed || s.control_socket.destroyed) return false;
    return s.control_socket.write(encode_scrcpy_inject_text(ascii_text));
  }

  private async ensure_session_started(
    device: ScrcpyTargetDescriptor,
    opts: { max_size: number; max_fps: number; bitrate: number },
  ): Promise<ActiveScrcpySession | null> {
    const in_flight = this.pending_starts.get(device.device_id);
    if (in_flight) {
      const prev = await in_flight.task;
      if (in_flight.max_size >= opts.max_size && prev && !prev.closed) {
        return prev;
      }
      if (prev && !prev.closed) this.drop_session(prev);
    }
    const task = this.spawn_session(device, opts).finally(() => {
      if (this.pending_starts.get(device.device_id)?.task === task) {
        this.pending_starts.delete(device.device_id);
      }
    });
    this.pending_starts.set(device.device_id, { max_size: opts.max_size, task });
    return task;
  }

  private async spawn_session(
    device: ScrcpyTargetDescriptor,
    opts: { max_size: number; max_fps: number; bitrate: number },
  ): Promise<ActiveScrcpySession | null> {
    const server_port = await this.tunnel.resolve_device_server_port(device);
    if (!server_port) return null;

    const transport_serial = `${device.ip_address}:${device.adb_port}`;
    if (!(await this.tunnel.ensure_scrcpy_jar_pushed(server_port, transport_serial))) {
      return null;
    }
    await this.tunnel.kill_stale_boxphone_scrcpy(server_port, transport_serial);

    const launch_cmd = `shell:CLASSPATH=${REMOTE_SCRCPY_JAR_PATH} app_process / com.genymobile.scrcpy.Server 1.25 log_level=error max_size=${opts.max_size} bit_rate=${opts.bitrate} max_fps=${opts.max_fps} tunnel_forward=true control=true cleanup=false codec_options=i-frame-interval=2 send_dummy_byte=true send_device_meta=true send_frame_meta=true`;

    try {
      const proc = await this.tunnel.open_raw_device_service(
        server_port,
        transport_serial,
        launch_cmd,
        2500,
      );

      let video_socket: Socket | null = null;
      let init_buf: Buffer = Buffer.alloc(0);

      for (let attempt = 0; attempt < 28; attempt++) {
        await new Promise((r) => setTimeout(r, 75));
        try {
          const cand = await this.tunnel.open_raw_device_service(
            server_port,
            transport_serial,
            'localabstract:scrcpy',
            1000,
          );
          const first =
            cand.remainder.length > 0
              ? cand.remainder
              : await new Promise<Buffer>((res) => {
                  cand.socket.once('data', res);
                  cand.socket.once('end', () => res(Buffer.alloc(0)));
                });
          if (first.length > 0) {
            video_socket = cand.socket;
            init_buf = first.subarray(1);
            break;
          }
          cand.socket.destroy();
        } catch {
          // Chờ abstract socket mở
        }
      }

      if (!video_socket) {
        proc.socket.destroy();
        return null;
      }

      const ctrl = await this.tunnel.open_raw_device_service(
        server_port,
        transport_serial,
        'localabstract:scrcpy',
        1500,
      );

      const session: ActiveScrcpySession = {
        device_id: device.device_id,
        descriptor: device,
        requested_max_size: opts.max_size,
        proc_socket: proc.socket,
        video_socket,
        control_socket: ctrl.socket,
        video_width: device.screen_width || 1080,
        video_height: device.screen_height || 2220,
        sps_pps_config: null,
        last_keyframe_packet: null,
        has_delta_since_keyframe: false,
        active_swipe: null,
        viewers: new Map(),
        control_holders: new Set(),
        clipboard_seq: 0n,
        closed: false,
      };

      this.sessions.set(device.device_id, session);
      attach_scrcpy_h264_parser(session, init_buf, (s) => this.drop_session(s));
      return session;
    } catch (err: unknown) {
      this.logger.warn(
        { device_id: device.device_id, err: err instanceof Error ? err.message : 'err' },
        'Failed to start scrcpy H.264 focus session',
      );
      return null;
    }
  }

  private drop_session(session: ActiveScrcpySession): void {
    if (session.closed) return;
    teardown_scrcpy_session(session);
    if (this.sessions.get(session.device_id) === session) {
      this.sessions.delete(session.device_id);
    }
  }
}
