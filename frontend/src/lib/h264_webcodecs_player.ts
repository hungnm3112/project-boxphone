/**
 * Zero-Latency Hardware H.264 Annex-B Decoder onto `<canvas>` using Browser WebCodecs (`VideoDecoder`)
 * with VSync-coalesced `requestAnimationFrame` + `desynchronized: true` 2D swapchain and 0 VRAM leak.
 */
import { type DecodedBinaryStreamFrame, STREAM_CODEC_FLAGS } from '@/types/streams';

export function is_h264_webcodecs_supported(): boolean {
  return typeof window !== 'undefined' && typeof window.VideoDecoder === 'function' && typeof window.EncodedVideoChunk === 'function';
}

const to_hex_byte = (n: number): string => n.toString(16).padStart(2, '0');

export function extract_sps_info(data: Uint8Array): { codec: string; sps_sig: string } | null {
  for (let i = 0; i < data.length - 7; i++) {
    if (data[i] !== 0 || data[i + 1] !== 0) continue;
    const nal_offset = data[i + 2] === 1 ? i + 3 : data[i + 2] === 0 && data[i + 3] === 1 ? i + 4 : -1;
    if (nal_offset === -1 || nal_offset + 3 >= data.length) continue;

    const nal_type = data[nal_offset] & 0x1f;
    if (nal_type === 7) {
      const p = to_hex_byte(data[nal_offset + 1]);
      const c = to_hex_byte(data[nal_offset + 2]);
      const l = to_hex_byte(data[nal_offset + 3]);
      let end = Math.min(data.length, nal_offset + 32);
      for (let k = nal_offset + 4; k < end - 3; k++) {
        if (data[k] === 0 && data[k + 1] === 0 && (data[k + 2] === 1 || (data[k + 2] === 0 && data[k + 3] === 1))) {
          end = k;
          break;
        }
      }
      let sig = '';
      for (let k = nal_offset; k < end; k++) sig += to_hex_byte(data[k]);
      return { codec: `avc1.${p}${c}${l}`, sps_sig: sig };
    }
    i = nal_offset;
  }
  return null;
}

export function extract_sps_codec_string(data: Uint8Array): string | null {
  return extract_sps_info(data)?.codec ?? null;
}

export function annexb_has_idr_keyframe(data: Uint8Array): boolean {
  for (let i = 0; i < data.length - 4; i++) {
    if (data[i] !== 0 || data[i + 1] !== 0) continue;
    if (data[i + 2] === 1) {
      if ((data[i + 3] & 0x1f) === 5) return true;
      i += 3;
    } else if (data[i + 2] === 0 && data[i + 3] === 1 && i + 4 < data.length) {
      if ((data[i + 4] & 0x1f) === 5) return true;
      i += 4;
    }
  }
  return false;
}

export class H264WebCodecsCanvasPlayer {
  private decoder: VideoDecoder | null = null;
  private active_codec: string | null = null;
  private active_sps_sig: string | null = null;
  private needs_keyframe = true;
  private resync_timer: ReturnType<typeof setTimeout> | null = null;
  private pending_frame: VideoFrame | null = null;
  private raf_id: number | null = null;
  private cached_canvas: HTMLCanvasElement | null = null;
  private cached_ctx: CanvasRenderingContext2D | null = null;
  private timestamp_us = 0;
  private disposed = false;

  constructor(
    private readonly get_canvas: () => HTMLCanvasElement | null,
    private readonly on_first_frame: () => void,
    private readonly on_request_resync?: () => void,
  ) {}

  feed_annexb_packet(nal_bytes: Uint8Array): void {
    if (this.disposed || !is_h264_webcodecs_supported()) return;

    const sps = extract_sps_info(nal_bytes);
    const is_key = annexb_has_idr_keyframe(nal_bytes);

    if (
      !this.decoder ||
      this.decoder.state === 'closed' ||
      (sps && sps.sps_sig !== this.active_sps_sig)
    ) {
      this.recreate_decoder(
        sps?.codec ?? this.active_codec ?? 'avc1.42001f',
        sps?.sps_sig ?? this.active_sps_sig,
      );
    }

    if (!this.decoder || this.decoder.state !== 'configured') return;

    if (this.needs_keyframe) {
      if (!is_key) {
        this.arm_resync_watchdog();
        return;
      }
      this.needs_keyframe = false;
      this.clear_resync_watchdog();
    }

    // Ngưỡng an toàn 32 frame (~530ms @ 60fps) chống rớt P-frame khi burst gói tin qua Internet VPN
    if (!is_key && this.decoder.decodeQueueSize > 32) {
      this.mark_needs_keyframe();
      return;
    }

    try {
      this.timestamp_us += 16_666;
      const chunk = new EncodedVideoChunk({
        type: is_key ? 'key' : 'delta',
        timestamp: this.timestamp_us,
        data: nal_bytes,
      });
      this.decoder.decode(chunk);
    } catch {
      this.mark_needs_keyframe();
    }
  }

  dispose(): void {
    this.disposed = true;
    this.clear_resync_watchdog();
    this.clear_pending_frame();
    this.cached_ctx = null;
    this.cached_canvas = null;
    if (this.decoder && this.decoder.state !== 'closed') {
      try { this.decoder.close(); } catch { /* ignore */ }
    }
    this.decoder = null;
  }

  private clear_pending_frame(): void {
    if (this.raf_id !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.raf_id);
      this.raf_id = null;
    }
    if (this.pending_frame) {
      try { this.pending_frame.close(); } catch { /* ignore */ }
      this.pending_frame = null;
    }
  }

  private readonly flush_pending_frame = (): void => {
    this.raf_id = null;
    const frame = this.pending_frame;
    this.pending_frame = null;
    if (!frame) return;
    try {
      if (this.disposed) return;
      const cvs = this.get_canvas();
      if (!cvs) return;
      if (cvs.width !== frame.displayWidth || cvs.height !== frame.displayHeight) {
        cvs.width = frame.displayWidth;
        cvs.height = frame.displayHeight;
        this.cached_ctx = null;
      }
      if (this.cached_canvas !== cvs || !this.cached_ctx) {
        this.cached_canvas = cvs;
        this.cached_ctx =
          cvs.getContext('2d', { alpha: false, desynchronized: true }) ??
          cvs.getContext('2d', { alpha: false });
        if (this.cached_ctx) {
          this.cached_ctx.imageSmoothingEnabled = true;
          this.cached_ctx.imageSmoothingQuality = 'high';
        }
      }
      if (this.cached_ctx) {
        this.cached_ctx.drawImage(frame, 0, 0);
        this.on_first_frame();
      }
    } finally {
      frame.close();
    }
  };

  private mark_needs_keyframe(): void {
    this.needs_keyframe = true;
    this.arm_resync_watchdog();
  }

  private arm_resync_watchdog(): void {
    if (this.resync_timer || this.disposed || !this.on_request_resync) return;
    this.resync_timer = setTimeout(() => {
      this.resync_timer = null;
      if (!this.disposed && this.needs_keyframe) {
        this.on_request_resync?.();
      }
    }, 1200);
  }

  private clear_resync_watchdog(): void {
    if (this.resync_timer) {
      clearTimeout(this.resync_timer);
      this.resync_timer = null;
    }
  }

  private recreate_decoder(codec: string, sps_sig: string | null): void {
    this.clear_pending_frame();
    if (this.decoder && this.decoder.state !== 'closed') {
      try { this.decoder.close(); } catch { /* ignore */ }
    }

    try {
      this.decoder = new VideoDecoder({
        output: (video_frame: VideoFrame) => {
          if (this.disposed) {
            video_frame.close();
            return;
          }
          if (this.pending_frame) {
            this.pending_frame.close();
          }
          this.pending_frame = video_frame;
          if (this.raf_id === null) {
            this.raf_id = window.requestAnimationFrame(this.flush_pending_frame);
          }
        },
        error: () => {
          this.mark_needs_keyframe();
        },
      });

      this.decoder.configure({
        codec,
        optimizeForLatency: true,
      });
      this.active_codec = codec;
      this.active_sps_sig = sps_sig;
      this.needs_keyframe = true;
    } catch {
      this.decoder = null;
    }
  }
}

export function create_dual_codec_frame_handler(params: {
  get_canvas: () => HTMLCanvasElement | null;
  on_first_frame: () => void;
  on_request_resync?: () => void;
}): {
  handle_frame: (frame: DecodedBinaryStreamFrame) => void;
  dispose: () => void;
} {
  let disposed = false;
  let decoding_jpeg = false;
  let has_received_h264 = false;
  const h264_player = new H264WebCodecsCanvasPlayer(
    params.get_canvas,
    params.on_first_frame,
    params.on_request_resync,
  );

  return {
    handle_frame: (frame: DecodedBinaryStreamFrame) => {
      if (disposed || !params.get_canvas()) return;
      if (frame.codec_flag === STREAM_CODEC_FLAGS.H264) {
        has_received_h264 = true;
        h264_player.feed_annexb_packet(frame.frame_bytes);
        return;
      }
      // Chặn tuyệt đối ảnh JPEG thu nhỏ của Grid (144x320) ghi đè làm nhòe khung Master HD+
      if (has_received_h264 || Math.max(frame.width, frame.height) <= 480 || decoding_jpeg) {
        return;
      }
      decoding_jpeg = true;
      const copy = frame.frame_bytes.slice();
      const blob = new Blob([copy.buffer], { type: frame.mime_type });

      void createImageBitmap(blob)
        .then((bitmap) => {
          try {
            const cvs = params.get_canvas();
            if (disposed || !cvs) return;
            if (cvs.width !== bitmap.width || cvs.height !== bitmap.height) {
              cvs.width = bitmap.width;
              cvs.height = bitmap.height;
            }
            const ctx = cvs.getContext('2d', { alpha: false });
            if (ctx) ctx.drawImage(bitmap, 0, 0);
            params.on_first_frame();
          } finally {
            bitmap.close();
          }
        })
        .catch(() => undefined)
        .finally(() => {
          decoding_jpeg = false;
        });
    },
    dispose: () => {
      disposed = true;
      h264_player.dispose();
    },
  };
}
