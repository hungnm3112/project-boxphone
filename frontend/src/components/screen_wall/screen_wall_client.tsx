'use client';

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { use_toast } from '@/components/common/toast_provider';
import { FocusSideDock } from '@/components/screen_wall/focus_side_dock';
import { ScreenWallGridCanvas } from '@/components/screen_wall/screen_wall_grid_canvas';
import { ScreenWallHeader } from '@/components/screen_wall/screen_wall_header';
import { ScreenWallToolbar } from '@/components/screen_wall/screen_wall_toolbar';
import { use_grid_stream_socket } from '@/hooks/use_grid_stream_socket';
import { scan_lan_devices_action } from '@/lib/actions/devices_actions';
import { execute_batch_device_command_action } from '@/lib/actions/streams_actions';
import { toggle_livestream_guard_action } from '@/lib/actions/system_settings_actions';
import {
  is_fb_livestream_device,
  normalize_wall_filter_text,
} from '@/lib/fb_livestream_devices';
import type { DeviceGroupLookup, DeviceItem } from '@/types/devices';
import type {
  GridColumnDensity,
  GridFpsOption,
  RealtimeDeviceStatusPatch,
} from '@/types/streams';

export function ScreenWallClient({
  initial_devices,
  groups,
  default_fps,
  default_max_size,
  initial_guard_enabled,
}: {
  initial_devices: DeviceItem[];
  groups: DeviceGroupLookup[];
  default_fps: GridFpsOption;
  default_max_size: number;
  initial_guard_enabled: boolean;
}) {
  const router = useRouter();
  const { show_success, show_error } = use_toast();
  const [is_refreshing, start_transition] = useTransition();

  const [devices, set_devices] = useState<DeviceItem[]>(initial_devices);
  const [selected_group_id, set_selected_group_id] = useState('');
  const [online_only, set_online_only] = useState(false);
  const [keyword, set_keyword] = useState('');
  const [columns, set_columns] = useState<GridColumnDensity>(6);
  const [fps, set_fps] = useState<GridFpsOption>(default_fps);
  const [is_paused, set_is_paused] = useState(false);
  const [is_scanning, set_is_scanning] = useState(false);
  const [guard_enabled, set_guard_enabled] = useState(initial_guard_enabled);
  const [is_toggling_guard, set_is_toggling_guard] = useState(false);
  const [is_boosting_battery, set_is_boosting_battery] = useState(false);
  const [focus_master_id, set_focus_master_id] = useState<string | null>(null);
  const [selected_slave_ids, set_selected_slave_ids] = useState<string[]>([]);

  useEffect(() => set_devices(initial_devices), [initial_devices]);
  useEffect(() => set_guard_enabled(initial_guard_enabled), [initial_guard_enabled]);

  const handle_commit_marquee_ids = useCallback((hit_ids: string[]) => {
    set_selected_slave_ids((prev) => {
      const prev_set = new Set(prev);
      const all_already_selected = hit_ids.every((id) => prev_set.has(id));
      if (all_already_selected) {
        const remove_set = new Set(hit_ids);
        return prev.filter((id) => !remove_set.has(id));
      }
      return Array.from(new Set([...prev, ...hit_ids]));
    });
  }, []);

  const handle_quick_scan_lan = async () => {
    if (is_scanning) return;
    set_is_scanning(true);
    try {
      const res = await scan_lan_devices_action({});
      if (!res.success) {
        show_error(res.message);
        return;
      }
      const d = res.data;
      show_success(
        `Quét ${d.lan_subnet}: Online ${d.online_found} máy (Mới: ${d.newly_added}, Cập nhật: ${d.matched_updated}, Cách ly FB: ${d.skipped_blacklisted})`,
      );
      start_transition(() => router.refresh());
    } catch {
      show_error('Không thể thực hiện quét mạng LAN lúc này');
    } finally {
      set_is_scanning(false);
    }
  };

  const handle_toggle_guard = async () => {
    if (is_toggling_guard) return;
    const next_val = !guard_enabled;
    set_is_toggling_guard(true);
    try {
      const res = await toggle_livestream_guard_action(next_val);
      if (!res.success) {
        show_error(res.message);
        return;
      }
      set_guard_enabled(next_val);
      show_success(
        next_val
          ? 'Đã BẬT cách ly bảo vệ 8 máy Livestream nhóm FB (01, 04, 07, 09, 15, 31, 32, 35)'
          : 'Đã TẮT cách ly 8 máy FB — Hãy bấm "Quét nhanh LAN (:5555)" để nạp đủ 38/38 máy lên lưới!',
      );
    } catch {
      show_error('Không thể thay đổi chế độ cách ly Livestream FB');
    } finally {
      set_is_toggling_guard(false);
    }
  };

  const handle_status_patch = useCallback((patch: RealtimeDeviceStatusPatch) => {
    set_devices((prev) =>
      prev.map((dev) =>
        dev._id === patch.device_id
          ? {
              ...dev,
              connection_status: patch.connection_status,
              ip_address: patch.ip_address,
              battery_level: patch.battery_level,
              current_job_id: patch.current_job_id,
            }
          : dev,
      ),
    );
  }, []);

  const handle_toggle_slave_card = useCallback((target: DeviceItem) => {
    set_selected_slave_ids((prev) =>
      prev.includes(target._id)
        ? prev.filter((x) => x !== target._id)
        : [...prev, target._id],
    );
  }, []);

  const filtered_devices = useMemo(() => {
    const kw = normalize_wall_filter_text(keyword);
    return devices.filter((dev) => {
      if (selected_group_id && dev.group_id !== selected_group_id) return false;
      if (online_only && dev.connection_status === 'offline') return false;
      if (kw) {
        const slot_str =
          dev.slot_number !== null ? String(dev.slot_number).padStart(2, '0') : '';
        const haystack = normalize_wall_filter_text(
          `${slot_str} ${dev.name} ${dev.serial} ${dev.ip_address} ${dev.model ?? ''}`,
        );
        if (!haystack.includes(kw)) return false;
      }
      return true;
    });
  }, [devices, selected_group_id, online_only, keyword]);

  const streamable_device_ids = useMemo(
    () =>
      filtered_devices
        .filter(
          (dev) =>
            dev.connection_status !== 'offline' &&
            !(guard_enabled && is_fb_livestream_device(dev)),
        )
        .map((dev) => dev._id),
    [filtered_devices, guard_enabled],
  );

  const {
    conn_state,
    error_hint,
    stats,
    register_canvas_sink,
    subscribe_focus_stream,
    unsubscribe_focus_stream,
    warm_focus_slaves,
    send_control_input,
  } = use_grid_stream_socket({
    visible_device_ids: streamable_device_ids,
    fps,
    max_size: default_max_size,
    is_paused,
    on_device_status_changed: handle_status_patch,
  });

  const active_master_device = useMemo(
    () => devices.find((d) => d._id === focus_master_id) ?? null,
    [devices, focus_master_id],
  );
  const slave_set = useMemo(() => new Set(selected_slave_ids), [selected_slave_ids]);
  const selectable_slave_ids = useMemo(
    () => streamable_device_ids.filter((id) => id !== focus_master_id),
    [streamable_device_ids, focus_master_id],
  );
  const battery_target_ids = useMemo(() => {
    const picked = Array.from(
      new Set([
        ...(focus_master_id ? [focus_master_id] : []),
        ...selected_slave_ids,
      ]),
    ).filter((id) => streamable_device_ids.includes(id));
    return picked.length > 0 ? picked : streamable_device_ids;
  }, [focus_master_id, selected_slave_ids, streamable_device_ids]);

  const handle_boost_battery_full = async () => {
    if (is_boosting_battery || battery_target_ids.length === 0) return;
    set_is_boosting_battery(true);
    try {
      const res = await execute_batch_device_command_action({
        device_ids: battery_target_ids,
        command_type: 'mock_battery_full',
      });
      if (!res.success) {
        show_error(res.message);
        return;
      }
      show_success(
        `Đã kích 100% Pin & trạng thái Đang sạc cho ${res.data.succeeded}/${res.data.total} máy`,
      );
    } catch {
      show_error('Không thể gửi lệnh kích 100% Pin lúc này');
    } finally {
      set_is_boosting_battery(false);
    }
  };

  return (
    <div className="space-y-3.5">
      <ScreenWallHeader
        guard_enabled={guard_enabled}
        has_master={active_master_device !== null}
        selected_slave_count={selected_slave_ids.length}
        selectable_count={selectable_slave_ids.length}
        battery_boost_target_count={battery_target_ids.length}
        launch_target_device_ids={battery_target_ids}
        is_boosting_battery={is_boosting_battery}
        on_boost_battery_full={handle_boost_battery_full}
        on_select_all_visible={() => set_selected_slave_ids(selectable_slave_ids)}
        on_clear_slaves={() => set_selected_slave_ids([])}
      />

      <ScreenWallToolbar
        groups={groups}
        selected_group_id={selected_group_id}
        on_change_group={set_selected_group_id}
        online_only={online_only}
        on_toggle_online_only={() => set_online_only((prev) => !prev)}
        keyword={keyword}
        on_change_keyword={set_keyword}
        columns={columns}
        on_change_columns={set_columns}
        fps={fps}
        on_change_fps={set_fps}
        is_paused={is_paused}
        on_toggle_pause={() => set_is_paused((prev) => !prev)}
        is_scanning={is_scanning}
        on_quick_scan_lan={handle_quick_scan_lan}
        guard_enabled={guard_enabled}
        is_toggling_guard={is_toggling_guard}
        on_toggle_guard={handle_toggle_guard}
        is_refreshing={is_refreshing}
        on_refresh_devices={() => start_transition(() => router.refresh())}
        conn_state={conn_state}
        stats={stats}
        visible_count={streamable_device_ids.length}
        total_count={devices.length}
      />

      {error_hint && !is_paused && (
        <div className="rounded-lg border border-red-500/30 bg-danger-muted/50 px-3.5 py-2 text-xs text-red-200">
          {error_hint}
        </div>
      )}

      {/* Bố cục 2 cột song song giống Xiaowei: Cột trái Lưới thiết bị | Cột phải Màn hình Master + Thanh công cụ dọc */}
      <div className="flex flex-col items-start gap-4 xl:flex-row">
        <div className="min-w-0 w-full grow">
          <ScreenWallGridCanvas
            total_devices_count={devices.length}
            filtered_devices={filtered_devices}
            columns={columns}
            has_active_master={active_master_device !== null}
            focus_master_id={focus_master_id}
            slave_set={slave_set}
            is_paused={is_paused}
            guard_enabled={guard_enabled}
            register_canvas_sink={register_canvas_sink}
            on_open_focus={(target) => {
              set_focus_master_id(target._id);
              set_selected_slave_ids((prev) => prev.filter((id) => id !== target._id));
            }}
            on_toggle_slave={handle_toggle_slave_card}
            on_commit_marquee_ids={handle_commit_marquee_ids}
          />
        </div>

        {active_master_device && (
          <FocusSideDock
            master_device={active_master_device}
            all_devices={devices}
            groups={groups}
            guard_enabled={guard_enabled}
            selected_slave_ids={selected_slave_ids}
            on_change_slave_ids={set_selected_slave_ids}
            on_close={() => set_focus_master_id(null)}
            register_canvas_sink={register_canvas_sink}
            subscribe_focus_stream={subscribe_focus_stream}
            unsubscribe_focus_stream={unsubscribe_focus_stream}
            warm_focus_slaves={warm_focus_slaves}
            send_control_input={send_control_input}
          />
        )}
      </div>
    </div>
  );
}
