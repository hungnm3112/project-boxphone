import { Injectable, Logger, OnModuleDestroy, Optional } from '@nestjs/common';
import { RealtimeEventsBus } from '../../common/events/realtime_events_bus';
import { BinaryFrameSender, STREAM_CODEC_FLAGS } from '../../types/streams_types';
import { AdbBlacklistGuard } from './adb_blacklist_guard';
import { AdbScrcpyTunnel } from './adb_scrcpy_tunnel';
import {
  derive_device_scid_hex, encode_scrcpy_get_clipboard, encode_scrcpy_inject_text,
  encode_scrcpy_keycode_tap, encode_scrcpy_set_clipboard, encode_scrcpy_touch_event,
} from './scrcpy_control_encoder';
import { ScrcpyGridPoolManager } from './scrcpy_grid_pool_manager';
import {
  abort_active_session_swipe, ActiveScrcpySession, attach_scrcpy_control_reader,
  attach_scrcpy_h264_parser, run_serialized_session_swipe, ScrcpyTargetDescriptor,
  teardown_scrcpy_session,
} from './scrcpy_h264_stream_reader';

export type { ScrcpyTargetDescriptor };

const HOVER_PREDICT_TTL_MS = 1800;

@Injectable()
export class ScrcpyFocusSessionManager implements OnModuleDestroy {
  private readonly logger = new Logger(ScrcpyFocusSessionManager.name);
  private readonly sessions = new Map<string, ActiveScrcpySession>();
  private readonly pending_starts = new Map<string, { max_size: number; task: Promise<ActiveScrcpySession | null> }>();
  private speculative_id: string | null = null;
  private speculative_timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly blacklist_guard: AdbBlacklistGuard,
    private readonly tunnel: AdbScrcpyTunnel,
    @Optional() private readonly grid_pool?: ScrcpyGridPoolManager,
    @Optional() private readonly realtime_events_bus?: RealtimeEventsBus,
  ) {}

  onModuleDestroy(): void {
    this.clear_speculative_timer();
    for (const sess of this.sessions.values()) teardown_scrcpy_session(sess);
    this.sessions.clear();
  }

  has_active_video_viewers(device_id: string): boolean {
    const s = this.sessions.get(device_id);
    return Boolean(s && !s.closed && s.viewers.size > 0);
  }

  has_any_active_video_viewers(): boolean {
    for (const s of this.sessions.values()) if (!s.closed && s.viewers.size > 0) return true;
    return false;
  }

  has_fast_control_socket(device_id: string): boolean {
    if (this.grid_pool?.has_fast_control_socket(device_id)) return true;
    const s = this.sessions.get(device_id);
    return Boolean(s && !s.closed && s.control_socket && !s.control_socket.destroyed);
  }

  /**
   * [Thuật toán 1 — Hover-Intent Predictive Pre-Spawn]
   * Warms at most ONE candidate Master HD `scid=2xxxxxxx` stream when the mouse rests >= 120ms on a card.
   * Auto-cancels after 1.8s if not double-clicked so 0 background bandwidth ever accumulates.
   */
  hover_predict_master(
    device: ScrcpyTargetDescriptor | null,
    opts?: { max_fps?: number; max_size?: number; bitrate?: number },
  ): void {
    if (!device) return this.evict_unviewed_sessions();
    if (this.blacklist_guard.is_device_blacklisted(device) || this.has_active_video_viewers(device.device_id)) return;

    const target_size = Math.min(1920, Math.max(720, opts?.max_size ?? 1120));
    if (this.speculative_id && this.speculative_id !== device.device_id) {
      const prev = this.sessions.get(this.speculative_id);
      if (prev && prev.viewers.size === 0) this.drop_session(prev);
    }
    this.clear_speculative_timer();
    this.speculative_id = device.device_id;
    this.speculative_timer = setTimeout(() => {
      this.speculative_timer = null;
      const cur = this.speculative_id ? this.sessions.get(this.speculative_id) : null;
      if (cur && cur.viewers.size === 0) this.drop_session(cur);
      this.speculative_id = null;
    }, HOVER_PREDICT_TTL_MS);
    this.speculative_timer.unref?.();

    const existing = this.sessions.get(device.device_id);
    if (existing && !existing.closed && existing.requested_max_size === target_size) return;
    void this.grid_pool?.ensure_control_ready(device);
    void this.ensure_session_started(device, {
      max_size: target_size,
      max_fps: Math.min(60, Math.max(15, opts?.max_fps ?? 30)),
      bitrate: Math.min(8_000_000, Math.max(1_200_000, opts?.bitrate ?? 2_800_000)),
    });
  }

  async attach_master_viewer(params: {
    client_id: string; device: ScrcpyTargetDescriptor; max_fps: number;
    max_size: number; bitrate: number; force_fresh?: boolean; send_frame: BinaryFrameSender;
  }): Promise<boolean> {
    if (this.blacklist_guard.is_device_blacklisted(params.device)) return false;
    if (this.speculative_id === params.device.device_id) { this.clear_speculative_timer(); this.speculative_id = null; }
    void this.grid_pool?.ensure_control_ready(params.device);

    const existing = this.sessions.get(params.device.device_id);
    const target_size = Math.min(1920, Math.max(720, params.max_size));
    if (existing && !existing.closed && !params.force_fresh && existing.requested_max_size === target_size && existing.cached_gop.length > 0) {
      existing.viewers.set(params.client_id, params.send_frame);
      for (const pkt of existing.cached_gop) params.send_frame(pkt);
      this.evict_unviewed_sessions(params.device.device_id);
      return true;
    }
    if (existing && !existing.closed) this.drop_session(existing);
    this.evict_unviewed_sessions(params.device.device_id);

    const started = await this.ensure_session_started(params.device, {
      max_size: target_size,
      max_fps: Math.min(60, Math.max(15, params.max_fps)),
      bitrate: Math.min(8_000_000, Math.max(1_200_000, params.bitrate)),
    });
    if (!started) return false;

    started.viewers.set(params.client_id, params.send_frame);
    for (const pkt of started.cached_gop) params.send_frame(pkt);
    return true;
  }

  async warm_slave_control_session(
    _client_id: string,
    device: ScrcpyTargetDescriptor,
  ): Promise<boolean> {
    if (this.blacklist_guard.is_device_blacklisted(device)) return false;
    if (this.grid_pool) return this.grid_pool.ensure_control_ready(device);
    return true;
  }

  detach_client(client_id: string, specific_device_id?: string): void {
    for (const [device_id, sess] of this.sessions.entries()) {
      if (specific_device_id && device_id !== specific_device_id) continue;
      sess.viewers.delete(client_id);
      sess.control_holders.delete(client_id);
      if (sess.viewers.size === 0 && device_id !== this.speculative_id) {
        teardown_scrcpy_session(sess);
        this.sessions.delete(device_id);
      }
    }
  }

  purge_blacklisted_sessions(): void {
    this.grid_pool?.purge_blacklisted_sessions();
    for (const [device_id, sess] of this.sessions.entries()) {
      if (this.blacklist_guard.is_device_blacklisted(sess.descriptor)) {
        teardown_scrcpy_session(sess);
        this.sessions.delete(device_id);
      }
    }
  }

  // === 24/7 Control Delegation (Channel 1 Grid Pool -> Fallback Self) ===

  private self_ctrl(device_id: string): ActiveScrcpySession | null {
    const s = this.sessions.get(device_id);
    return s && !s.closed && s.control_socket && !s.control_socket.destroyed ? s : null;
  }

  inject_touch(device_id: string, action: 'down' | 'move' | 'up', x_ratio: number, y_ratio: number): boolean {
    if (this.grid_pool?.inject_touch(device_id, action, x_ratio, y_ratio)) return true;
    const s = this.self_ctrl(device_id);
    if (!s || !s.control_socket) return false;
    if (action === 'down') abort_active_session_swipe(s);
    return s.control_socket.write(encode_scrcpy_touch_event({ action, x_ratio, y_ratio, video_width: s.video_width, video_height: s.video_height }));
  }

  inject_smooth_swipe(device_id: string, p: { x0: number; y0: number; x1: number; y1: number; duration_ms: number }): boolean {
    if (this.grid_pool?.inject_smooth_swipe(device_id, p)) return true;
    const s = this.self_ctrl(device_id);
    return s ? run_serialized_session_swipe(s, p) : false;
  }

  inject_keycode(device_id: string, key_code: number, meta_state = 0): boolean {
    if (this.grid_pool?.inject_keycode(device_id, key_code, meta_state)) return true;
    const s = this.self_ctrl(device_id);
    return s?.control_socket ? s.control_socket.write(encode_scrcpy_keycode_tap(key_code, meta_state)) : false;
  }

  inject_ascii_text(device_id: string, ascii_text: string): boolean {
    if (this.grid_pool?.inject_ascii_text(device_id, ascii_text)) return true;
    const s = this.self_ctrl(device_id);
    return s?.control_socket ? s.control_socket.write(encode_scrcpy_inject_text(ascii_text)) : false;
  }

  inject_get_clipboard(device_id: string, mode: 'copy' | 'cut'): boolean {
    if (this.grid_pool?.inject_get_clipboard(device_id, mode)) return true;
    const s = this.self_ctrl(device_id);
    return s?.control_socket ? s.control_socket.write(encode_scrcpy_get_clipboard(mode)) : false;
  }

  inject_clipboard_paste(device_id: string, unicode_text: string): boolean {
    if (this.grid_pool?.inject_clipboard_paste(device_id, unicode_text)) return true;
    const s = this.self_ctrl(device_id);
    if (!s?.control_socket) return false;
    s.clipboard_seq += 1n;
    return s.control_socket.write(encode_scrcpy_set_clipboard(unicode_text, s.clipboard_seq, true));
  }

  private async ensure_session_started(
    device: ScrcpyTargetDescriptor,
    opts: { max_size: number; max_fps: number; bitrate: number },
  ): Promise<ActiveScrcpySession | null> {
    const in_flight = this.pending_starts.get(device.device_id);
    if (in_flight) {
      const prev = await in_flight.task;
      if (in_flight.max_size === opts.max_size && prev && !prev.closed) return prev;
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
    if (!(await this.tunnel.ensure_scrcpy_jar_pushed(server_port, transport_serial))) return null;

    const with_control = !this.grid_pool;
    const scid_hex = derive_device_scid_hex('master', device.device_id);
    try {
      const socks = await this.tunnel.launch_scrcpy_sockets(server_port, transport_serial, {
        scid_hex,
        max_size: opts.max_size,
        max_fps: opts.max_fps,
        bitrate: opts.bitrate,
        with_control,
      });
      if (!socks) return null;

      const session: ActiveScrcpySession = {
        device_id: device.device_id,
        scid_hex,
        descriptor: device,
        requested_max_size: opts.max_size,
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
        codec_flag: STREAM_CODEC_FLAGS.H264,
        max_cached_gop_frames: 6,
      });
      attach_scrcpy_control_reader(session, (dev_id, text) => {
        this.realtime_events_bus?.emit_device_clipboard({ device_id: dev_id, text });
      });
      return session;
    } catch (err: unknown) {
      this.logger.warn(
        { device_id: device.device_id, err: err instanceof Error ? err.message : 'err' },
        'Failed to start scrcpy v2.7 Master HD channel',
      );
      return null;
    }
  }

  private evict_unviewed_sessions(keep_id?: string): void {
    for (const [id, sess] of this.sessions.entries()) {
      if (id !== keep_id && sess.viewers.size === 0) this.drop_session(sess);
    }
  }

  private clear_speculative_timer(): void {
    if (this.speculative_timer) { clearTimeout(this.speculative_timer); this.speculative_timer = null; }
  }

  private drop_session(session: ActiveScrcpySession): void {
    if (session.closed) return;
    teardown_scrcpy_session(session);
    if (this.sessions.get(session.device_id) === session) this.sessions.delete(session.device_id);
  }
}
