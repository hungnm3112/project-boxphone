import {
  Injectable,
  Logger,
  OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Subscription } from 'rxjs';
import { RealtimeEventsBus } from '../../common/events/realtime_events_bus';
import {
  BinaryFrameSender,
  SharedDeviceProducer,
  SubscribeFocusPayload,
  SubscribeGridPayload,
} from '../../types/streams_types';
import { AdbBlacklistGuard } from '../adb/adb_blacklist_guard';
import { AdbManagerService } from '../adb/adb_manager_service';
import { Device, DeviceDocument } from '../devices/schemas/device_schema';
import { SystemSettingsService } from '../system_settings/system_settings_service';
import {
  broadcast_packet_deduped,
  clamp_stream_int,
  create_shared_producer,
  encode_grid_jpeg_packet,
  recompute_producer_targets,
  sanitize_device_id_list,
  stop_shared_producer,
} from './stream_frame_resizer';

export type { BinaryFrameSender };

@Injectable()
export class ScrcpyStreamService implements OnModuleDestroy {
  private readonly logger = new Logger(ScrcpyStreamService.name);
  private readonly producers = new Map<string, SharedDeviceProducer>();
  private readonly guard_sub?: Subscription;

  constructor(
    @InjectModel(Device.name)
    private readonly device_model: Model<DeviceDocument>,
    private readonly blacklist_guard: AdbBlacklistGuard,
    private readonly adb_manager_service: AdbManagerService,
    private readonly system_settings_service: SystemSettingsService,
    @Optional() realtime_events_bus?: RealtimeEventsBus,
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
    return this.attach_subscribers({
      slot_key: client_id,
      device_ids: valid_ids,
      target_fps: clamp_stream_int(payload.fps ?? settings.grid_fps ?? 3, 1, 5),
      target_max_size: clamp_stream_int(
        payload.max_size ?? settings.grid_max_size ?? 320,
        160,
        480,
      ),
      is_focus: false,
      send_frame,
    });
  }

  async subscribe_focus(
    client_id: string,
    payload: SubscribeFocusPayload,
    send_frame: BinaryFrameSender,
  ): Promise<{ master_subscribed: boolean; skipped_blacklisted: boolean }> {
    this.unsubscribe_focus(client_id);
    const valid = sanitize_device_id_list([payload?.master_device_id], 1);
    if (valid.length === 0) {
      return { master_subscribed: false, skipped_blacklisted: false };
    }
    const settings = await this.system_settings_service.get_default_settings();
    const res = await this.attach_subscribers({
      slot_key: `${client_id}:focus`,
      device_ids: valid,
      target_fps: clamp_stream_int(
        payload.fps ?? settings.focus_fps ?? 30,
        15,
        60,
      ),
      target_max_size: clamp_stream_int(
        payload.max_size ?? settings.focus_max_size ?? 1080,
        480,
        1440,
      ),
      is_focus: true,
      send_frame,
    });
    return {
      master_subscribed: res.subscribed_ids.length > 0,
      skipped_blacklisted: res.skipped_blacklisted > 0,
    };
  }

  unsubscribe_focus(client_id: string, master_device_id?: string): number {
    const focus_key = `${client_id}:focus`;
    if (master_device_id) {
      return this.unsubscribe_grid(focus_key, [master_device_id]);
    }
    let removed = 0;
    for (const [device_id, producer] of this.producers.entries()) {
      if (!producer.subscribers.delete(focus_key)) continue;
      removed++;
      this.cleanup_or_recompute(device_id, producer);
    }
    return removed;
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
      const device_id = String(dev._id);
      let producer = this.producers.get(device_id);
      if (!producer) {
        producer = create_shared_producer({
          device_id,
          serial: dev.serial,
          mac_address: dev.mac_address ?? null,
          ip_address: dev.ip_address,
          adb_port: dev.adb_port,
          fps: params.target_fps,
          max_size: params.target_max_size,
        });
        this.producers.set(device_id, producer);
      } else {
        producer.ip_address = dev.ip_address;
        producer.adb_port = dev.adb_port;
      }

      producer.subscribers.set(params.slot_key, {
        fps: params.target_fps,
        max_size: params.target_max_size,
        is_focus: params.is_focus,
        send_frame: params.send_frame,
      });
      recompute_producer_targets(producer);
      subscribed_ids.push(device_id);

      if (producer.last_packet && Date.now() - producer.last_packet_at < 2000) {
        params.send_frame(producer.last_packet);
      }
      if (!producer.timer && !producer.in_flight) {
        this.schedule_capture(producer, 0);
      }
    }
    return { subscribed_ids, skipped_blacklisted };
  }

  unsubscribe_grid(slot_key: string, device_ids: string[]): number {
    if (!Array.isArray(device_ids)) return 0;
    let removed = 0;
    for (const raw_id of device_ids) {
      if (typeof raw_id !== 'string') continue;
      const id = raw_id.trim();
      const producer = this.producers.get(id);
      if (!producer) continue;
      if (producer.subscribers.delete(slot_key)) removed++;
      this.cleanup_or_recompute(id, producer);
    }
    return removed;
  }

  remove_client(client_id: string): void {
    const focus_key = `${client_id}:focus`;
    for (const [device_id, producer] of this.producers.entries()) {
      const del_grid = producer.subscribers.delete(client_id);
      const del_focus = producer.subscribers.delete(focus_key);
      if (!del_grid && !del_focus) continue;
      this.cleanup_or_recompute(device_id, producer);
    }
  }

  private cleanup_or_recompute(
    device_id: string,
    producer: SharedDeviceProducer,
  ): void {
    if (producer.subscribers.size === 0) {
      stop_shared_producer(producer);
      this.producers.delete(device_id);
    } else {
      recompute_producer_targets(producer);
    }
  }

  private schedule_capture(producer: SharedDeviceProducer, delay_ms: number): void {
    if (producer.stopped || producer.subscribers.size === 0) return;
    producer.timer = setTimeout(() => {
      producer.timer = null;
      void this.capture_and_broadcast_tick(producer);
    }, delay_ms);
  }

  private async capture_and_broadcast_tick(
    producer: SharedDeviceProducer,
  ): Promise<void> {
    if (producer.stopped || producer.in_flight || producer.subscribers.size === 0) {
      return;
    }
    producer.in_flight = true;
    const started_at = Date.now();

    try {
      const png_buffer = await this.adb_manager_service.capture_device_png_frame({
        serial: producer.serial,
        mac_address: producer.mac_address,
        ip_address: producer.ip_address,
        adb_port: producer.adb_port,
      });
      if (!png_buffer || producer.stopped || producer.subscribers.size === 0) {
        producer.consecutive_failures++;
        return;
      }

      const binary_packet = await encode_grid_jpeg_packet({
        device_id: producer.device_id,
        png_buffer,
        max_size: producer.effective_max_size,
      });
      if (producer.stopped || producer.subscribers.size === 0) return;

      producer.consecutive_failures = 0;
      producer.last_packet = binary_packet;
      producer.last_packet_at = Date.now();
      broadcast_packet_deduped(producer, binary_packet);
    } catch (err: unknown) {
      producer.consecutive_failures++;
      this.logger.debug(
        { device_id: producer.device_id, err: err instanceof Error ? err.message : 'Frame error' },
        'Stream frame capture skipped',
      );
    } finally {
      producer.in_flight = false;
      if (!producer.stopped && producer.subscribers.size > 0) {
        const min_delay = producer.effective_fps >= 15 ? 16 : 40;
        const target_ms = Math.round(1000 / producer.effective_fps);
        const base_delay = Math.max(min_delay, target_ms - (Date.now() - started_at));
        const next_delay = producer.consecutive_failures >= 3 ? 1500 : base_delay;
        this.schedule_capture(producer, next_delay);
      }
    }
  }
}
