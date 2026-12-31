import { Injectable, Logger, OnModuleDestroy, Optional } from '@nestjs/common';
import { RealtimeEventsBus } from '../../common/events/realtime_events_bus';
import { BinaryFrameSender, STREAM_CODEC_FLAGS } from '../../types/streams_types';
import { AdbBlacklistGuard } from './adb_blacklist_guard';
import { AdbScrcpyTunnel } from './adb_scrcpy_tunnel';
import {
  derive_device_scid_hex, encode_scrcpy_get_clipboard, encode_scrcpy_inject_text,
  encode_scrcpy_keycode_tap, encode_scrcpy_set_clipboard, encode_scrcpy_touch_event,
} from './scrcpy_control_encoder';
import {
  abort_active_session_swipe, ActiveScrcpySession, attach_scrcpy_control_reader,
  attach_scrcpy_h264_parser, run_serialized_session_swipe, ScrcpyTargetDescriptor,
  teardown_scrcpy_session,
} from './scrcpy_h264_stream_reader';

const MAX_CONCURRENT_GRID_SPAWNS = 4;
const GRID_IDLE_GRACE_MS = 90_000;

/**
 * [All-H.264 Channel 1 — `scid=1xxxxxxx`]
 * Maintains ultra-lightweight (~65 Kbps @ 480p @ 4fps, 0 Kbps when idle) persistent hardware H.264
 * streams AND 24/7 binary `control_socket` channels across all online BoxPhone devices (Xiaowei-style).
 */
@Injectable()
export class ScrcpyGridPoolManager implements OnModuleDestroy {
  private readonly logger = new Logger(ScrcpyGridPoolManager.name);
  private readonly sessions = new Map<string, ActiveScrcpySession>();
  private readonly pending = new Map<string, Promise<ActiveScrcpySession | null>>();
  private readonly idle_timers = new Map<string, ReturnType<typeof setTimeout>>();
  private active_spawns = 0;
  private readonly spawn_waiters: Array<() => void> = [];

  constructor(
    private readonly blacklist_guard: AdbBlacklistGuard,
    private readonly tunnel: AdbScrcpyTunnel,
    @Optional() private readonly realtime_events_bus?: RealtimeEventsBus,
  ) {}

  onModuleDestroy(): void {
    for (const timer of this.idle_timers.values()) clearTimeout(timer);
    this.idle_timers.clear();
    for (const sess of this.sessions.values()) teardown_scrcpy_session(sess);
    this.sessions.clear();
  }

  has_fast_control_socket(device_id: string): boolean {
    const s = this.sessions.get(device_id);
    return Boolean(s && !s.closed && s.control_socket && !s.control_socket.destroyed);
  }

  purge_blacklisted_sessions(): void {
    for (const [device_id, sess] of this.sessions.entries()) {
      if (this.blacklist_guard.is_device_blacklisted(sess.descriptor)) {
        this.clear_idle_timer(device_id);
        teardown_scrcpy_session(sess);
        this.sessions.delete(device_id);
      }
    }
  }

  subscribe_grid_devices(params: {
    client_id: string;
    devices: ScrcpyTargetDescriptor[];
    fps: number;
    max_size: number;
    send_frame: BinaryFrameSender;
  }): { subscribed_ids: string[]; skipped_blacklisted: number } {
    const subscribed_ids: string[] = [];
    let skipped_blacklisted = 0;

    for (const dev of params.devices) {
      if (this.blacklist_guard.is_device_blacklisted(dev)) {
        skipped_blacklisted++;
        continue;
      }
      subscribed_ids.push(dev.device_id);
      this.clear_idle_timer(dev.device_id);

      const existing = this.sessions.get(dev.device_id);
      if (existing && !existing.closed) {
        existing.viewers.set(params.client_id, params.send_frame);
        for (const pkt of existing.cached_gop) params.send_frame(pkt);
        continue;
      }

      void this.ensure_grid_session(dev, params.fps, params.max_size).then((sess) => {
        if (!sess || sess.closed) return;
        if (this.idle_timers.has(dev.device_id)) return;
        sess.viewers.set(params.client_id, params.send_frame);
        for (const pkt of sess.cached_gop) params.send_frame(pkt);
      });
    }

    return { subscribed_ids, skipped_blacklisted };
  }

  unsubscribe_grid_devices(client_id: string, device_ids?: string[]): number {
    let removed = 0;
    const keys = device_ids ?? Array.from(this.sessions.keys());
    for (const id of keys) {
      const sess = this.sessions.get(id);
      if (!sess) continue;
      if (sess.viewers.delete(client_id)) removed++;
      if (sess.viewers.size === 0 && !this.idle_timers.has(id)) {
        const t = setTimeout(() => {
          this.idle_timers.delete(id);
          const cur = this.sessions.get(id);
          if (cur && cur.viewers.size === 0 && cur.control_holders.size === 0) {
            this.drop_session(cur);
          }
        }, GRID_IDLE_GRACE_MS);
        t.unref?.();
        this.idle_timers.set(id, t);
      }
    }
    return removed;
  }

  // === 0-Query Direct-Buffer 24/7 Control Routing (Giai đoạn 2) ===

  inject_touch(device_id: string, action: 'down' | 'move' | 'up', x_ratio: number, y_ratio: number): boolean {
    const s = this.sessions.get(device_id);
    if (!s || s.closed || !s.control_socket || s.control_socket.destroyed) return false;
    if (action === 'down') abort_active_session_swipe(s);
    return s.control_socket.write(
      encode_scrcpy_touch_event({ action, x_ratio, y_ratio, video_width: s.video_width, video_height: s.video_height }),
    );
  }

  inject_smooth_swipe(device_id: string, p: { x0: number; y0: number; x1: number; y1: number; duration_ms: number }): boolean {
    const s = this.sessions.get(device_id);
    if (!s || s.closed || !s.control_socket || s.control_socket.destroyed) return false;
    return run_serialized_session_swipe(s, p);
  }

  inject_keycode(device_id: string, key_code: number, meta_state = 0): boolean {
    const s = this.sessions.get(device_id);
    if (!s || s.closed || !s.control_socket || s.control_socket.destroyed) return false;
    return s.control_socket.write(encode_scrcpy_keycode_tap(key_code, meta_state));
  }

  inject_ascii_text(device_id: string, ascii_text: string): boolean {
    const s = this.sessions.get(device_id);
    if (!s || s.closed || !s.control_socket || s.control_socket.destroyed) return false;
    return s.control_socket.write(encode_scrcpy_inject_text(ascii_text));
  }

  inject_get_clipboard(device_id: string, mode: 'copy' | 'cut'): boolean {
    const s = this.sessions.get(device_id);
    if (!s || s.closed || !s.control_socket || s.control_socket.destroyed) return false;
    return s.control_socket.write(encode_scrcpy_get_clipboard(mode));
  }

  inject_clipboard_paste(device_id: string, unicode_text: string): boolean {
    const s = this.sessions.get(device_id);
    if (!s || s.closed || !s.control_socket || s.control_socket.destroyed) return false;
    s.clipboard_seq += 1n;
    return s.control_socket.write(encode_scrcpy_set_clipboard(unicode_text, s.clipboard_seq, true));
  }

  async ensure_control_ready(device: ScrcpyTargetDescriptor): Promise<boolean> {
    if (this.has_fast_control_socket(device.device_id)) return true;
    const s = await this.ensure_grid_session(device, 3, 480);
    return Boolean(s && !s.closed && s.control_socket);
  }

  private ensure_grid_session(
    device: ScrcpyTargetDescriptor,
    fps: number,
    max_size: number,
  ): Promise<ActiveScrcpySession | null> {
    const existing = this.sessions.get(device.device_id);
    if (existing && !existing.closed) return Promise.resolve(existing);
    const in_flight = this.pending.get(device.device_id);
    if (in_flight) return in_flight;

    const task = this.spawn_throttled(device, fps, max_size).finally(() => {
      if (this.pending.get(device.device_id) === task) {
        this.pending.delete(device.device_id);
      }
    });
    this.pending.set(device.device_id, task);
    return task;
  }

  private async spawn_throttled(
    device: ScrcpyTargetDescriptor,
    fps: number,
    _max_size: number,
  ): Promise<ActiveScrcpySession | null> {
    if (this.active_spawns >= MAX_CONCURRENT_GRID_SPAWNS) {
      await new Promise<void>((res) => this.spawn_waiters.push(res));
    }
    this.active_spawns++;
    try {
      const server_port = await this.tunnel.resolve_device_server_port(device);
      if (!server_port) return null;
      const transport_serial = `${device.ip_address}:${device.adb_port}`;
      if (!(await this.tunnel.ensure_scrcpy_jar_pushed(server_port, transport_serial))) {
        return null;
      }
      const scid_hex = derive_device_scid_hex('grid', device.device_id);
      // Cố định max_size=480 (232x480 / 216x480 @ 68Kbps) chuẩn Xiaowei để tương thích 100% chip Exynos Android 9
      const socks = await this.tunnel.launch_scrcpy_sockets(server_port, transport_serial, {
        scid_hex,
        max_size: 480,
        max_fps: Math.min(5, Math.max(2, fps || 4)),
        bitrate: 68_000,
        with_control: true,
      });
      if (!socks) return null;

      const session: ActiveScrcpySession = {
        device_id: device.device_id,
        scid_hex,
        descriptor: device,
        requested_max_size: 480,
        proc_socket: socks.proc_socket,
        video_socket: socks.video_socket,
        control_socket: socks.control_socket,
        video_width: device.screen_width || 1080,
        video_height: device.screen_height || 2220,
        sps_pps_config: null,
        last_keyframe_packet: null,
        cached_gop: [],
        has_delta_since_keyframe: false,
        active_swipe: null,
        viewers: new Map(),
        control_holders: new Set(),
        clipboard_seq: 0n,
        closed: false,
      };
      this.sessions.set(device.device_id, session);
      attach_scrcpy_h264_parser(session, socks.init_buf, (s) => this.drop_session(s), {
        codec_flag: STREAM_CODEC_FLAGS.H264_GRID,
        max_cached_gop_frames: 10,
      });
      attach_scrcpy_control_reader(session, (dev_id, text) => {
        this.realtime_events_bus?.emit_device_clipboard({ device_id: dev_id, text });
      });
      return session;
    } catch (err: unknown) {
      this.logger.debug(
        { device_id: device.device_id, err: err instanceof Error ? err.message : 'err' },
        'Grid H.264 scrcpy session failed to start',
      );
      return null;
    } finally {
      this.active_spawns = Math.max(0, this.active_spawns - 1);
      const next = this.spawn_waiters.shift();
      if (next) next();
    }
  }

  private clear_idle_timer(device_id: string): void {
    const t = this.idle_timers.get(device_id);
    if (t) {
      clearTimeout(t);
      this.idle_timers.delete(device_id);
    }
  }

  private drop_session(session: ActiveScrcpySession): void {
    if (session.closed) return;
    this.clear_idle_timer(session.device_id);
    teardown_scrcpy_session(session);
    if (this.sessions.get(session.device_id) === session) {
      this.sessions.delete(session.device_id);
    }
  }
}
