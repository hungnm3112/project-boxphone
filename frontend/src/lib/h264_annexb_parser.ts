/**
 * Annex-B H.264 NAL Unit inspection helpers for WebCodecs (`avc1.PPCCLL` SPS extraction & IDR detection).
 */

export function is_h264_webcodecs_supported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.VideoDecoder === 'function' &&
    typeof window.EncodedVideoChunk === 'function'
  );
}

const to_hex_byte = (n: number): string => n.toString(16).padStart(2, '0');

export function extract_sps_info(
  data: Uint8Array,
): { codec: string; sps_sig: string } | null {
  for (let i = 0; i < data.length - 7; i++) {
    if (data[i] !== 0 || data[i + 1] !== 0) continue;
    const nal_offset =
      data[i + 2] === 1
        ? i + 3
        : data[i + 2] === 0 && data[i + 3] === 1
          ? i + 4
          : -1;
    if (nal_offset === -1 || nal_offset + 3 >= data.length) continue;

    const nal_type = data[nal_offset] & 0x1f;
    if (nal_type === 7) {
      const p = to_hex_byte(data[nal_offset + 1]);
      const c = to_hex_byte(data[nal_offset + 2]);
      const l = to_hex_byte(data[nal_offset + 3]);
      let end = Math.min(data.length, nal_offset + 32);
      for (let k = nal_offset + 4; k < end - 3; k++) {
        if (
          data[k] === 0 &&
          data[k + 1] === 0 &&
          (data[k + 2] === 1 || (data[k + 2] === 0 && data[k + 3] === 1))
        ) {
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
