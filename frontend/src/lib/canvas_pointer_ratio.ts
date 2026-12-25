export interface NormalizedPoint {
  x_ratio: number;
  y_ratio: number;
}

function clamp_0_1(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.min(1, Math.max(0, Math.round(val * 10000) / 10000));
}

/**
 * Computes exact normalized `(x_ratio, y_ratio)` in `[0.0, 1.0]` relative to the
 * actual drawn image area inside an `object-contain` `<canvas>`, eliminating
 * any letterbox / pillarbox border offset error across `1080x2220` & `1080x2400`.
 */
export function compute_contained_canvas_ratio(
  client_x: number,
  client_y: number,
  canvas: HTMLCanvasElement,
): NormalizedPoint | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return null;
  }

  let draw_w = rect.width;
  let draw_h = rect.height;
  let offset_x = 0;
  let offset_y = 0;

  if (canvas.width > 0 && canvas.height > 0) {
    const img_aspect = canvas.width / canvas.height;
    const box_aspect = rect.width / rect.height;

    if (img_aspect > box_aspect) {
      draw_w = rect.width;
      draw_h = rect.width / img_aspect;
      offset_y = (rect.height - draw_h) / 2;
    } else {
      draw_h = rect.height;
      draw_w = rect.height * img_aspect;
      offset_x = (rect.width - draw_w) / 2;
    }
  }

  const local_x = client_x - rect.left - offset_x;
  const local_y = client_y - rect.top - offset_y;

  return {
    x_ratio: clamp_0_1(local_x / draw_w),
    y_ratio: clamp_0_1(local_y / draw_h),
  };
}
