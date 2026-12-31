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

const SPECIAL_KEY_TO_ANDROID: Record<string, number> = {
  Enter: 66,
  Backspace: 67,
  Delete: 112,
  Escape: 4,
  Tab: 61,
  ArrowUp: 19,
  ArrowDown: 20,
  ArrowLeft: 21,
  ArrowRight: 22,
};

const ANDROID_META_CTRL_ON = 0x1000;
const ANDROID_META_SHIFT_ON = 0x0001;

export type MappedCanvasKeyboardIntent =
  | { kind: 'key'; key_code: number; meta_state?: number }
  | { kind: 'text'; text: string }
  | { kind: 'copy' }
  | { kind: 'cut' }
  | { kind: 'paste' };

/**
 * Maps a physical computer keyboard `KeyboardEvent` on the Master `<canvas>`
 * including `Ctrl+A` (Select All), `Ctrl+C` (Copy), `Ctrl+X` (Cut), `Ctrl+V` (Paste),
 * `Ctrl+Z/Y` (Undo/Redo), and `Ctrl+Backspace` (Delete Word).
 */
export function map_pc_keyboard_to_android(evt: {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey?: boolean;
}): MappedCanvasKeyboardIntent | null {
  if (evt.altKey) return null;

  if (evt.ctrlKey || evt.metaKey) {
    const lower = evt.key.toLowerCase();
    const code = evt.code ?? '';
    if (lower === 'a' || code === 'KeyA') {
      return { kind: 'key', key_code: 29, meta_state: ANDROID_META_CTRL_ON };
    }
    if (lower === 'c' || code === 'KeyC') {
      return { kind: 'copy' };
    }
    if (lower === 'x' || code === 'KeyX') {
      return { kind: 'cut' };
    }
    if (lower === 'v' || code === 'KeyV') {
      return { kind: 'paste' };
    }
    if (lower === 'z' || code === 'KeyZ') {
      const meta = evt.shiftKey
        ? ANDROID_META_CTRL_ON | ANDROID_META_SHIFT_ON
        : ANDROID_META_CTRL_ON;
      return { kind: 'key', key_code: 54, meta_state: meta };
    }
    if (lower === 'y' || code === 'KeyY') {
      return { kind: 'key', key_code: 53, meta_state: ANDROID_META_CTRL_ON };
    }
    if (evt.key === 'Backspace') {
      return { kind: 'key', key_code: 67, meta_state: ANDROID_META_CTRL_ON };
    }
    if (evt.key === 'ArrowLeft' || evt.key === 'ArrowRight') {
      return {
        kind: 'key',
        key_code: SPECIAL_KEY_TO_ANDROID[evt.key],
        meta_state: ANDROID_META_CTRL_ON,
      };
    }
    return null;
  }

  const mapped_code = SPECIAL_KEY_TO_ANDROID[evt.key];
  if (mapped_code !== undefined) {
    return { kind: 'key', key_code: mapped_code };
  }
  if (evt.key.length === 1 && /^[\x20-\x7E]$/.test(evt.key)) {
    return { kind: 'text', text: evt.key };
  }
  return null;
}

/**
 * Attaches a non-passive mouse-wheel listener to `<canvas>` so rolling the PC mouse wheel
 * smoothly touch-scrolls web pages & feeds inside the Master phone without scrolling the host page.
 */
export function attach_canvas_wheel_scroll(
  canvas: HTMLCanvasElement | null,
  on_scroll_swipe: (params: {
    x_ratio: number;
    y_ratio: number;
    end_x_ratio: number;
    end_y_ratio: number;
    duration_ms: number;
  }) => void,
): () => void {
  if (!canvas) return () => undefined;
  let last_wheel_at = 0;

  const on_wheel = (evt: WheelEvent) => {
    if (Math.abs(evt.deltaY) < 4) return;
    evt.preventDefault();
    const now = performance.now();
    if (now - last_wheel_at < 150) return;
    last_wheel_at = now;

    const pt = compute_contained_canvas_ratio(evt.clientX, evt.clientY, canvas);
    const cx = pt ? Math.min(0.85, Math.max(0.15, pt.x_ratio)) : 0.5;
    const scroll_down = evt.deltaY > 0;
    on_scroll_swipe({
      x_ratio: cx,
      y_ratio: scroll_down ? 0.68 : 0.32,
      end_x_ratio: cx,
      end_y_ratio: scroll_down ? 0.32 : 0.68,
      duration_ms: 105,
    });
  };

  canvas.addEventListener('wheel', on_wheel, { passive: false });
  return () => canvas.removeEventListener('wheel', on_wheel);
}

/**
 * Copies the already-rendered Grid `<canvas>` bitmap onto the Master `<canvas>` in `0ms`
 * on Double-click so switching Master devices shows an instant frame with zero black delay.
 */
export function seed_master_canvas_from_grid(
  device_id: string,
  target_canvas: HTMLCanvasElement | null,
): boolean {
  if (!target_canvas || typeof document === 'undefined') return false;
  const grid_cvs = document.querySelector<HTMLCanvasElement>(
    `canvas[data-grid-canvas-id="${device_id}"]`,
  );
  if (!grid_cvs || grid_cvs.width <= 0 || grid_cvs.height <= 0) return false;
  target_canvas.width = grid_cvs.width;
  target_canvas.height = grid_cvs.height;
  const ctx =
    target_canvas.getContext('2d', { alpha: false, desynchronized: true }) ??
    target_canvas.getContext('2d', { alpha: false });
  if (!ctx) return false;
  ctx.drawImage(grid_cvs, 0, 0);
  return true;
}
