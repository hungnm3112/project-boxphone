'use client';

import {
  useCallback,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';

export interface MarqueeOverlayRect {
  left: number;
  top: number;
  width: number;
  height: number;
  hit_count: number;
}

interface DragOriginState {
  pointer_id: number;
  start_client_x: number;
  start_client_y: number;
  is_active_marquee: boolean;
}

function rects_intersect(
  a: { left: number; top: number; right: number; bottom: number },
  b: { left: number; top: number; right: number; bottom: number },
): boolean {
  return (
    a.left < b.right &&
    a.right > b.left &&
    a.top < b.bottom &&
    a.bottom > b.top
  );
}

/**
 * Enables Xiaowei-style left-mouse click-and-drag rectangular marquee selection
 * across phone cards (`[data-device-card-id][data-slave-eligible="1"]`) on the Grid Wall.
 */
export function use_grid_marquee_selection({
  container_ref,
  on_commit_marquee_ids,
}: {
  container_ref: RefObject<HTMLDivElement | null>;
  on_commit_marquee_ids: (hit_ids: string[]) => void;
}) {
  const drag_ref = useRef<DragOriginState | null>(null);
  const hit_ids_ref = useRef<string[]>([]);
  const suppress_click_until_ref = useRef<number>(0);

  const [marquee_rect, set_marquee_rect] = useState<MarqueeOverlayRect | null>(
    null,
  );
  const [preview_hit_ids, set_preview_hit_ids] = useState<Set<string>>(
    () => new Set(),
  );

  const compute_hits = useCallback(
    (client_x: number, client_y: number, origin: DragOriginState) => {
      const container = container_ref.current;
      if (!container) return;

      const c_rect = container.getBoundingClientRect();
      const vp_left = Math.min(origin.start_client_x, client_x);
      const vp_right = Math.max(origin.start_client_x, client_x);
      const vp_top = Math.min(origin.start_client_y, client_y);
      const vp_bottom = Math.max(origin.start_client_y, client_y);

      const box = {
        left: vp_left,
        top: vp_top,
        right: vp_right,
        bottom: vp_bottom,
      };

      const cards = container.querySelectorAll<HTMLElement>(
        '[data-device-card-id][data-slave-eligible="1"]',
      );
      const hits: string[] = [];
      cards.forEach((el) => {
        const id = el.dataset.deviceCardId;
        if (!id) return;
        const r = el.getBoundingClientRect();
        if (rects_intersect(box, r)) {
          hits.push(id);
        }
      });

      hit_ids_ref.current = hits;
      set_preview_hit_ids(new Set(hits));
      set_marquee_rect({
        left: Math.max(0, vp_left - c_rect.left),
        top: Math.max(0, vp_top - c_rect.top),
        width: Math.max(4, Math.min(c_rect.right, vp_right) - Math.max(c_rect.left, vp_left)),
        height: Math.max(4, Math.min(c_rect.bottom, vp_bottom) - Math.max(c_rect.top, vp_top)),
        hit_count: hits.length,
      });
    },
    [container_ref],
  );

  const handle_grid_pointer_down = useCallback(
    (evt: ReactPointerEvent<HTMLDivElement>) => {
      if (evt.button !== 0) return;
      const target_el = evt.target as HTMLElement | null;
      if (target_el?.closest('button, input, select, a')) return;

      drag_ref.current = {
        pointer_id: evt.pointerId,
        start_client_x: evt.clientX,
        start_client_y: evt.clientY,
        is_active_marquee: false,
      };
      hit_ids_ref.current = [];
    },
    [],
  );

  const handle_grid_pointer_move = useCallback(
    (evt: ReactPointerEvent<HTMLDivElement>) => {
      const st = drag_ref.current;
      if (!st || st.pointer_id !== evt.pointerId) return;

      if (!st.is_active_marquee) {
        const dist = Math.hypot(
          evt.clientX - st.start_client_x,
          evt.clientY - st.start_client_y,
        );
        if (dist < 8) return;
        st.is_active_marquee = true;
        try {
          evt.currentTarget.setPointerCapture(evt.pointerId);
        } catch {
          // Bỏ qua nếu trình duyệt không giữ pointer
        }
      }

      compute_hits(evt.clientX, evt.clientY, st);
    },
    [compute_hits],
  );

  const finish_grid_marquee = useCallback(
    (evt: ReactPointerEvent<HTMLDivElement>) => {
      const st = drag_ref.current;
      if (!st || st.pointer_id !== evt.pointerId) return;
      drag_ref.current = null;

      if (st.is_active_marquee) {
        suppress_click_until_ref.current = performance.now() + 260;
        const committed = hit_ids_ref.current;
        hit_ids_ref.current = [];
        set_marquee_rect(null);
        set_preview_hit_ids(new Set());
        if (committed.length > 0) {
          on_commit_marquee_ids(committed);
        }
      }
    },
    [on_commit_marquee_ids],
  );

  const should_ignore_card_click = useCallback((): boolean => {
    return performance.now() < suppress_click_until_ref.current;
  }, []);

  return {
    marquee_rect,
    preview_hit_ids,
    handle_grid_pointer_down,
    handle_grid_pointer_move,
    finish_grid_marquee,
    should_ignore_card_click,
  };
}
