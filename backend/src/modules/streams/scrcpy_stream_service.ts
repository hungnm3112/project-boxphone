import { Injectable, Logger, OnModuleDestroy, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Subscription } from 'rxjs';
import { RealtimeEventsBus } from '../../common/events/realtime_events_bus';
import {
  BinaryFrameSender, HoverPredictPayload, SharedDeviceProducer,
  SubscribeFocusPayload, SubscribeGridPayload,
} from '../../types/streams_types';
import { AdbBlacklistGuard } from '../adb/adb_blacklist_guard';
import { AdbManagerService } from '../adb/adb_manager_service';
import { ScrcpyFocusSessionManager } from '../adb/scrcpy_focus_session_manager';
import { ScrcpyGridPoolManager } from '../adb/scrcpy_grid_pool_manager';
import { Device, DeviceDocument } from '../devices/schemas/device_schema';
import { SystemSettingsService } from '../system_settings/system_settings_service';
import {
  try_attach_h264_focus_and_slaves, warm_slave_sessions_bg,
} from './scrcpy_focus_orchestrator';
import {
  broadcast_packet_deduped, clamp_stream_int, encode_grid_jpeg_packet,
  remove_subscriber_from_producers, sanitize_device_id_list, stop_shared_producer,
  upsert_producer_subscriber,
} from './stream_frame_resizer';

export type { BinaryFrameSender };

const MAX_CONCURRENT_GRID_CAPTURES = 6;

@Injectable()
export class ScrcpyStreamService implements OnModuleDestroy {
  private readonly logger = new Logger(ScrcpyStreamService.name);
  private readonly producers = new Map<string, SharedDeviceProducer>();
  private readonly guard_sub?: Subscription;
  private active_grid_captures = 0;

  constructor(
    @InjectModel(Device.name)
    private readonly device_model: Model<DeviceDocument>,
    private readonly blacklist_guard: AdbBlacklistGuard,
    private readonly adb_manager_service: AdbManagerService,
    private readonly system_settings_service: SystemSettingsService,
    @Optional() realtime_events_bus?: RealtimeEventsBus,
    @Optional()
    private readonly focus_session_manager?: ScrcpyFocusSessionManager,
    @Optional()
    private readonly grid_pool_manager?: ScrcpyGridPoolManager,
  ) {
    this.guard_sub = realtime_events_bus
      ?.on_livestream_guard_changed()
      .subscribe((enabled) => {
        if (enabled) this.purge_blacklisted_producers();
      });
  }

  onModuleDestroy(): void {
    this.guard_sub?.unsubscribe();
    for (const producer of this.producers.values()) {
      stop_shared_producer(producer);
    }
    this.producers.clear();
  }

  private purge_blacklisted_producers(): void {
    this.focus_session_manager?.purge_blacklisted_sessions();
    for (const [device_id, producer] of this.producers.entries()) {
      if (this.blacklist_guard.is_device_blacklisted(producer)) {
        stop_shared_producer(producer);
        this.producers.delete(device_id);
      }
    }
  }

  get_active_producer_count(): number {
    return this.producers.size;
  }

  async subscribe_grid(
    client_id: string,
    payload: SubscribeGridPayload,
    send_frame: BinaryFrameSender,
  ): Promise<{ subscribed_ids: string[]; skipped_blacklisted: number }> {
    const valid_ids = sanitize_device_id_list(payload?.device_ids, 60);
    if (valid_ids.length === 0) {
      return { subscribed_ids: [], skipped_blacklisted: 0 };
    }
    const settings = await this.system_settings_service.get_default_settings();
    const target_fps = clamp_stream_int(payload.fps ?? settings.grid_fps ?? 4, 1, 5);
    const target_max_size = clamp_stream_int(payload.max_size ?? settings.grid_max_size ?? 480, 160, 480);

    // [All-H.264 Channel 1]: Dùng luồng H.264 68Kbps + 24/7 Control Socket thay thế hoàn toàn screencap -p PNG
    if (this.grid_pool_manager) {
      const docs = await this.device_model.find({ _id: { $in: valid_ids }, status: 1 }).select('_id serial mac_address ip_address adb_port screen_width screen_height connection_status').lean();
      return this.grid_pool_manager.subscribe_grid_devices({
        client_id, fps: target_fps, max_size: target_max_size, send_frame,
        devices: docs.filter((d) => d.connection_status !== 'offline').map((d) => ({
          device_id: String(d._id), serial: d.serial, mac_address: d.mac_address ?? null,
          ip_address: d.ip_address, adb_port: d.adb_port, screen_width: d.screen_width, screen_height: d.screen_height,
        })),
      });
    }
    return this.attach_subscribers({ slot_key: client_id, device_ids: valid_ids, target_fps, target_max_size, is_focus: false, send_frame });
  }

  async subscribe_focus(
    client_id: string,
    payload: SubscribeFocusPayload,
    send_frame: BinaryFrameSender,
  ): Promise<{ master_subscribed: boolean; skipped_blacklisted: boolean; mode: 'h264' | 'jpeg' }> {
    this.unsubscribe_focus(client_id);
    const valid = sanitize_device_id_list([payload?.master_device_id], 1);
    if (valid.length === 0) {
      return { master_subscribed: false, skipped_blacklisted: false, mode: 'jpeg' };
    }

    const settings = await this.system_settings_service.get_default_settings();
    const target_fps = clamp_stream_int(payload.fps ?? settings.focus_fps ?? 30, 15, 60);
    const target_max_size = clamp_stream_int(payload.max_size ?? settings.focus_max_size ?? 1120, 640, 1920);
    const target_bitrate = payload.bitrate ?? settings.focus_bitrate ?? 2_800_000;

    if (!payload.prefer_jpeg && this.focus_session_manager) {
      const slave_ids = sanitize_device_id_list(payload.slave_device_ids, 45);
      const h264_res = await try_attach_h264_focus_and_slaves({
        client_id, master_id: valid[0], slave_ids, target_fps, target_max_size, target_bitrate,
        force_fresh: Boolean(payload.force_fresh), send_frame,
        device_model: this.device_model, blacklist_guard: this.blacklist_guard,
        focus_manager: this.focus_session_manager,
      });
      if (h264_res.handled) {
        return { master_subscribed: h264_res.master_subscribed, skipped_blacklisted: h264_res.skipped_blacklisted, mode: 'h264' };
      }
    }

    const res = await this.attach_subscribers({
      slot_key: `${client_id}:focus`, device_ids: valid, target_fps, target_max_size, is_focus: true, send_frame,
    });
    return { master_subscribed: res.subscribed_ids.length > 0, skipped_blacklisted: res.skipped_blacklisted > 0, mode: 'jpeg' };
  }

  unsubscribe_focus(client_id: string, master_device_id?: string): number {
    this.focus_session_manager?.detach_client(client_id, master_device_id);
    return remove_subscriber_from_producers(
      this.producers,
      `${client_id}:focus`,
      master_device_id ? [master_device_id] : undefined,
    );
  }

  warm_slaves(client_id: string, slave_device_ids: string[]): number {
    if (!this.focus_session_manager) return 0;
    const valid = sanitize_device_id_list(slave_device_ids, 45);
    if (valid.length > 0) {
      void warm_slave_sessions_bg(
        client_id,
        valid,
        this.device_model,
        this.focus_session_manager,
      );
    }
    return valid.length;
  }

  private async attach_subscribers(params: {
    slot_key: string;
    device_ids: string[];
    target_fps: number;
    target_max_size: number;
    is_focus: boolean;
    send_frame: BinaryFrameSender;
  }): Promise<{ subscribed_ids: string[]; skipped_blacklisted: number }> {
    const devices = await this.device_model
      .find({ _id: { $in: params.device_ids }, status: 1 })
      .select('_id serial mac_address ip_address adb_port')
      .lean();

    const subscribed_ids: string[] = [];
    let skipped_blacklisted = 0;

    for (const dev of devices) {
      if (this.blacklist_guard.is_device_blacklisted(dev)) {
        skipped_blacklisted++;
        continue;
      }
      const producer = upsert_producer_subscriber({
        producers: this.producers,
        dev,
        slot_key: params.slot_key,
        target_fps: params.target_fps,
        target_max_size: params.target_max_size,
        is_focus: params.is_focus,
        send_frame: params.send_frame,
      });
      subscribed_ids.push(producer.device_id);
      if (!producer.timer && !producer.in_flight) {
        this.schedule_capture(producer, 0);
      }
    }
    return { subscribed_ids, skipped_blacklisted };
  }

  async hover_predict_focus(payload: HoverPredictPayload): Promise<void> {
    if (!this.focus_session_manager) return;
    if (!payload?.device_id) return this.focus_session_manager.hover_predict_master(null);
    const valid = sanitize_device_id_list([payload.device_id], 1);
    if (valid.length === 0) return;
    const doc = await this.device_model.findOne({ _id: valid[0], status: 1 }).select('_id serial mac_address ip_address adb_port screen_width screen_height connection_status').lean();
    if (!doc || doc.connection_status === 'offline') return;
    this.focus_session_manager.hover_predict_master(
      { device_id: String(doc._id), serial: doc.serial, mac_address: doc.mac_address ?? null, ip_address: doc.ip_address, adb_port: doc.adb_port, screen_width: doc.screen_width, screen_height: doc.screen_height },
      { max_fps: payload.fps, max_size: payload.max_size, bitrate: payload.bitrate },
    );
  }

  unsubscribe_grid(slot_key: string, device_ids: string[]): number {
    if (!Array.isArray(device_ids)) return 0;
    const g_removed = this.grid_pool_manager?.unsubscribe_grid_devices(slot_key, device_ids) ?? 0;
    return g_removed + remove_subscriber_from_producers(this.producers, slot_key, device_ids);
  }

  remove_client(client_id: string): void {
    this.focus_session_manager?.detach_client(client_id);
    this.grid_pool_manager?.unsubscribe_grid_devices(client_id);
    remove_subscriber_from_producers(this.producers, client_id);
    remove_subscriber_from_producers(this.producers, `${client_id}:focus`);
  }

  private schedule_capture(producer: SharedDeviceProducer, delay_ms: number): void {
    if (producer.stopped || producer.subscribers.size === 0) return;
    producer.timer = setTimeout(() => {
      producer.timer = null;
      void this.capture_and_broadcast_tick(producer);
    }, delay_ms);
  }

  private async capture_and_broadcast_tick(producer: SharedDeviceProducer): Promise<void> {
    if (producer.stopped || producer.in_flight || producer.subscribers.size === 0) {
      return;
    }
    // Nhường hoàn toàn tài nguyên cho luồng H.264 60fps nếu máy đang mở Focus
    if (this.focus_session_manager?.has_active_video_viewers(producer.device_id)) {
      this.schedule_capture(producer, 1000);
      return;
    }
    // VIP QoS: Khi có máy Master đang xem H.264 qua VPN, giới hạn chụp nền Grid ở 2 luồng (~1.3fps) giữ thoáng đường truyền
    const is_grid_only = producer.effective_max_size <= 480;
    const focus_vip_active = Boolean(this.focus_session_manager?.has_any_active_video_viewers());
    const grid_concurrency_cap = focus_vip_active ? 2 : MAX_CONCURRENT_GRID_CAPTURES;
    if (is_grid_only && this.active_grid_captures >= grid_concurrency_cap) {
      this.schedule_capture(producer, focus_vip_active ? 140 : 90);
      return;
    }

    producer.in_flight = true;
    if (is_grid_only) this.active_grid_captures++;
    const started_at = Date.now();

    try {
      const png_buffer = await this.adb_manager_service.capture_device_png_frame(producer);
      if (!png_buffer || producer.stopped || producer.subscribers.size === 0) {
        producer.consecutive_failures++;
        return;
      }
      const binary_packet = await encode_grid_jpeg_packet({ device_id: producer.device_id, png_buffer, max_size: producer.effective_max_size });
      if (producer.stopped || producer.subscribers.size === 0 || (is_grid_only && this.focus_session_manager?.has_active_video_viewers(producer.device_id))) return;

      producer.consecutive_failures = 0;
      producer.last_packet = binary_packet;
      producer.last_packet_at = Date.now();
      broadcast_packet_deduped(producer, binary_packet);
    } catch (err: unknown) {
      producer.consecutive_failures++;
      this.logger.debug({ device_id: producer.device_id, err: err instanceof Error ? err.message : 'err' }, 'Grid stream capture skipped');
    } finally {
      if (is_grid_only) this.active_grid_captures = Math.max(0, this.active_grid_captures - 1);
      producer.in_flight = false;
      if (!producer.stopped && producer.subscribers.size > 0) {
        const min_delay = producer.effective_fps >= 15 ? 16 : 60;
        const vip_active = is_grid_only && Boolean(this.focus_session_manager?.has_any_active_video_viewers());
        const target_period = vip_active
          ? Math.max(750, Math.round(1000 / producer.effective_fps))
          : Math.round(1000 / producer.effective_fps);
        const base_delay = Math.max(min_delay, target_period - (Date.now() - started_at));
        this.schedule_capture(producer, producer.consecutive_failures >= 3 ? 1500 : base_delay);
      }
    }
  }
}
