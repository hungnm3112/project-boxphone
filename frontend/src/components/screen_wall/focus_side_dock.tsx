'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DeviceEditModal } from '@/components/devices/device_edit_modal';
import { FocusActionStrip } from '@/components/screen_wall/focus_action_strip';
import { FocusMasterStage } from '@/components/screen_wall/focus_master_stage';
import { is_fb_livestream_device } from '@/lib/fb_livestream_devices';
import type { DeviceGroupLookup, DeviceItem } from '@/types/devices';
import type {
  DeviceCanvasFrameHandler,
  WsControlInputPayload,
} from '@/types/streams';

export type MasterStreamQualityMode = 'live_smooth' | 'hd_sharp';

const QUALITY_PRESETS: Record<
  MasterStreamQualityMode,
  { fps: number; max_size: number; bitrate: number }
> = {
  live_smooth: { fps: 30, max_size: 1120, bitrate: 2_800_000 },
  hd_sharp: { fps: 60, max_size: 1600, bitrate: 5_000_000 },
};

/**
 * Cột điều khiển cố định nằm ngay cạnh Tường màn hình (giống bố cục Xiaowei, không dùng Popup che màn hình).
 */
export function FocusSideDock({
  master_device,
  all_devices,
  groups,
  guard_enabled,
  selected_slave_ids,
  on_change_slave_ids,
  on_close,
  register_canvas_sink,
  subscribe_focus_stream,
  unsubscribe_focus_stream,
  warm_focus_slaves,
  send_control_input,
}: {
  master_device: DeviceItem;
  all_devices: DeviceItem[];
  groups: DeviceGroupLookup[];
  guard_enabled: boolean;
  selected_slave_ids: string[];
  on_change_slave_ids: (ids: string[]) => void;
  on_close: () => void;
  register_canvas_sink: (
    device_id: string,
    handler: DeviceCanvasFrameHandler | null,
    sink_key?: string,
  ) => void;
  subscribe_focus_stream: (
    master_device_id: string,
    slave_device_ids?: string[],
    focus_fps?: number,
    focus_max_size?: number,
    force_fresh?: boolean,
    focus_bitrate?: number,
  ) => void;
  unsubscribe_focus_stream: (master_device_id?: string) => void;
  warm_focus_slaves: (slave_device_ids: string[]) => void;
  send_control_input: (payload: WsControlInputPayload) => boolean;
}) {
  const [is_editing_master, set_is_editing_master] = useState(false);
  const [quality_mode, set_quality_mode] =
    useState<MasterStreamQualityMode>('live_smooth');

  const candidate_slaves = useMemo(
    () =>
      all_devices.filter(
        (d) =>
          d._id !== master_device._id &&
          d.connection_status !== 'offline' &&
          !(guard_enabled && is_fb_livestream_device(d)),
      ),
    [all_devices, master_device._id, guard_enabled],
  );

  const valid_slave_ids = useMemo(() => {
    const allowed = new Set(candidate_slaves.map((d) => d._id));
    return selected_slave_ids.filter((id) => allowed.has(id));
  }, [candidate_slaves, selected_slave_ids]);

  const slaves_ref = useRef(valid_slave_ids);
  slaves_ref.current = valid_slave_ids;
  const slaves_key = valid_slave_ids.join(',');

  useEffect(() => {
    const p = QUALITY_PRESETS[quality_mode];
    subscribe_focus_stream(
      master_device._id,
      slaves_ref.current,
      p.fps,
      p.max_size,
      false,
      p.bitrate,
    );
    return () => {
      unsubscribe_focus_stream(master_device._id);
    };
  }, [master_device._id, quality_mode, subscribe_focus_stream, unsubscribe_focus_stream]);

  useEffect(() => {
    if (slaves_ref.current.length > 0) {
      warm_focus_slaves(slaves_ref.current);
    }
  }, [slaves_key, warm_focus_slaves]);

  const handle_resync = useCallback(() => {
    const p = QUALITY_PRESETS[quality_mode];
    subscribe_focus_stream(
      master_device._id,
      slaves_ref.current,
      p.fps,
      p.max_size,
      true,
      p.bitrate,
    );
  }, [master_device._id, quality_mode, subscribe_focus_stream]);

  const handle_toggle_quality = useCallback(() => {
    set_quality_mode((prev) => (prev === 'live_smooth' ? 'hd_sharp' : 'live_smooth'));
  }, []);

  const handle_dispatch = useCallback(
    (payload: WsControlInputPayload) => {
      send_control_input(payload);
    },
    [send_control_input],
  );

  return (
    <aside className="flex w-full shrink-0 flex-col items-center gap-3 sm:flex-row sm:items-start sm:justify-center xl:sticky xl:top-4 xl:w-auto">
      <FocusMasterStage
        master_device={master_device}
        slave_ids={valid_slave_ids}
        quality_mode={quality_mode}
        on_toggle_quality={handle_toggle_quality}
        register_canvas_sink={register_canvas_sink}
        on_request_resync={handle_resync}
        on_dispatch_input={handle_dispatch}
      />

      <FocusActionStrip
        master_device={master_device}
        candidate_slaves_count={candidate_slaves.length}
        selected_slave_ids={valid_slave_ids}
        on_select_all_slaves={() =>
          on_change_slave_ids(candidate_slaves.map((d) => d._id))
        }
        on_select_same_group={() => {
          if (!master_device.group_id) return;
          on_change_slave_ids(
            candidate_slaves
              .filter((d) => d.group_id === master_device.group_id)
              .map((d) => d._id),
          );
        }}
        on_clear_slaves={() => on_change_slave_ids([])}
        on_open_edit_device={() => set_is_editing_master(true)}
        on_close={on_close}
        on_dispatch_input={(payload) => {
          send_control_input(payload);
        }}
      />

      <DeviceEditModal
        device={is_editing_master ? master_device : null}
        groups={groups}
        on_close={() => set_is_editing_master(false)}
      />
    </aside>
  );
}
