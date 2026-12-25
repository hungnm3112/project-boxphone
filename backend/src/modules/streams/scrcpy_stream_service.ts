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
  SubscribeGridPayload,
} from '../../types/streams_types';
import { AdbBlacklistGuard } from '../adb/adb_blacklist_guard';
import { AdbManagerService } from '../adb/adb_manager_service';
import { Device, DeviceDocument } from '../devices/schemas/device_schema';
import { SystemSettingsService } from '../system_settings/system_settings_service';
import {
  clamp_stream_int,
  encode_grid_jpeg_packet,
  sanitize_device_id_list,
} from './stream_frame_resizer';

export type { BinaryFrameSender };

/**
 * FDD-06: Multiplexed Grid Thumbnail Stream Producer (`2–5 FPS`, `max_size = 320px`).
 * - Nhiều tab trình duyệt cùng xem 1 máy dùng chung đúng 1 luồng thu hình duy nhất.
 * - Khi số lượng subscriber về `0`, tự động hủy vòng lặp ngay lập tức (0% CPU).
 * - Tôn trọng tuyệt đối `AdbBlacklistGuard` 3 tầng bảo vệ 8 máy Livestream nhóm FB.
 */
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
        if (enabled) {
          this.purge_blacklisted_producers();
        }
      });
  }

  onModuleDestroy(): void {
    this.guard_sub?.unsubscribe();
    for (const producer of this.producers.values()) {
      this.stop_producer(producer);
    }
    this.producers.clear();
  }

  private purge_blacklisted_producers(): void {
    for (const [device_id, producer] of this.producers.entries()) {
      if (this.blacklist_guard.is_device_blacklisted(producer)) {
        this.stop_producer(producer);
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
    const target_fps = clamp_stream_int(
      payload.fps ?? settings.grid_fps ?? 3,
      1,
      5,
    );
    const target_max_size = clamp_stream_int(
      payload.max_size ?? settings.grid_max_size ?? 320,
      160,
      480,
    );

    const devices = await this.device_model
      .find({ _id: { $in: valid_ids }, status: 1 })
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
        producer = {
          device_id,
          serial: dev.serial,
          mac_address: dev.mac_address ?? null,
          ip_address: dev.ip_address,
          adb_port: dev.adb_port,
          subscribers: new Map(),
          effective_fps: target_fps,
          effective_max_size: target_max_size,
          timer: null,
          in_flight: false,
          stopped: false,
          consecutive_failures: 0,
          last_packet: null,
          last_packet_at: 0,
        };
        this.producers.set(device_id, producer);
      } else {
        producer.ip_address = dev.ip_address;
        producer.adb_port = dev.adb_port;
      }

      producer.subscribers.set(client_id, {
        fps: target_fps,
        max_size: target_max_size,
        send_frame,
      });
      this.recompute_producer_targets(producer);
      subscribed_ids.push(device_id);

      if (
        producer.last_packet &&
        Date.now() - producer.last_packet_at < 2000
      ) {
        send_frame(producer.last_packet);
      }

      if (!producer.timer && !producer.in_flight) {
        this.schedule_capture(producer, 0);
      }
    }

    return { subscribed_ids, skipped_blacklisted };
  }

  unsubscribe_grid(client_id: string, device_ids: string[]): number {
    if (!Array.isArray(device_ids)) {
      return 0;
    }
    let removed = 0;
    for (const raw_id of device_ids) {
      if (typeof raw_id !== 'string') continue;
      const id = raw_id.trim();
      const producer = this.producers.get(id);
      if (!producer) continue;
      if (producer.subscribers.delete(client_id)) {
        removed++;
      }
      if (producer.subscribers.size === 0) {
        this.stop_producer(producer);
        this.producers.delete(id);
      } else {
        this.recompute_producer_targets(producer);
      }
    }
    return removed;
  }

  remove_client(client_id: string): void {
    for (const [device_id, producer] of this.producers.entries()) {
      if (!producer.subscribers.delete(client_id)) continue;
      if (producer.subscribers.size === 0) {
        this.stop_producer(producer);
        this.producers.delete(device_id);
      } else {
        this.recompute_producer_targets(producer);
      }
    }
  }

  private recompute_producer_targets(producer: SharedDeviceProducer): void {
    let max_fps = 1;
    let max_size = 160;
    for (const sub of producer.subscribers.values()) {
      if (sub.fps > max_fps) max_fps = sub.fps;
      if (sub.max_size > max_size) max_size = sub.max_size;
    }
    producer.effective_fps = max_fps;
    producer.effective_max_size = max_size;
  }

  private stop_producer(producer: SharedDeviceProducer): void {
    producer.stopped = true;
    if (producer.timer) {
      clearTimeout(producer.timer);
      producer.timer = null;
    }
    producer.subscribers.clear();
    producer.last_packet = null;
  }

  private schedule_capture(
    producer: SharedDeviceProducer,
    delay_ms: number,
  ): void {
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

      for (const sub of producer.subscribers.values()) {
        sub.send_frame(binary_packet);
      }
    } catch (err: unknown) {
      producer.consecutive_failures++;
      this.logger.debug(
        {
          device_id: producer.device_id,
          err: err instanceof Error ? err.message : 'Frame capture error',
        },
        'Grid stream frame capture skipped',
      );
    } finally {
      producer.in_flight = false;
      if (!producer.stopped && producer.subscribers.size > 0) {
        const target_interval_ms = Math.round(1000 / producer.effective_fps);
        const base_delay = Math.max(40, target_interval_ms - (Date.now() - started_at));
        const next_delay = producer.consecutive_failures >= 3 ? 1500 : base_delay;
        this.schedule_capture(producer, next_delay);
      }
    }
  }
}
