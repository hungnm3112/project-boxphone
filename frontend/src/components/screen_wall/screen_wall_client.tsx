'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  MonitorPlay,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { use_toast } from '@/components/common/toast_provider';
import { DeviceScreenCard } from '@/components/screen_wall/device_screen_card';
import { ScreenWallToolbar } from '@/components/screen_wall/screen_wall_toolbar';
import { use_grid_stream_socket } from '@/hooks/use_grid_stream_socket';
import { scan_lan_devices_action } from '@/lib/actions/devices_actions';
import { toggle_livestream_guard_action } from '@/lib/actions/system_settings_actions';
import { cn } from '@/lib/cn';
import { is_fb_livestream_device } from '@/lib/fb_livestream_devices';
import type { DeviceGroupLookup, DeviceItem } from '@/types/devices';
import type {
  GridColumnDensity,
  GridFpsOption,
  RealtimeDeviceStatusPatch,
} from '@/types/streams';

function normalize_filter_text(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

function get_grid_columns_class(columns: GridColumnDensity): string {
  if (columns === 6) {
    return 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6';
  }
  if (columns === 10) {
    return 'grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10';
  }
  return 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8';
}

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
  const [columns, set_columns] = useState<GridColumnDensity>(8);
  const [fps, set_fps] = useState<GridFpsOption>(default_fps);
  const [is_paused, set_is_paused] = useState(false);
  const [is_scanning, set_is_scanning] = useState(false);
  const [guard_enabled, set_guard_enabled] = useState(initial_guard_enabled);
  const [is_toggling_guard, set_is_toggling_guard] = useState(false);

  useEffect(() => {
    set_devices(initial_devices);
  }, [initial_devices]);

  useEffect(() => {
    set_guard_enabled(initial_guard_enabled);
  }, [initial_guard_enabled]);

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

  const filtered_devices = useMemo(() => {
    const kw = normalize_filter_text(keyword);
    return devices.filter((dev) => {
      if (selected_group_id && dev.group_id !== selected_group_id) return false;
      if (online_only && dev.connection_status === 'offline') return false;
      if (kw) {
        const slot_str =
          dev.slot_number !== null ? String(dev.slot_number).padStart(2, '0') : '';
        const haystack = normalize_filter_text(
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

  const { conn_state, error_hint, stats, register_canvas_sink } =
    use_grid_stream_socket({
      visible_device_ids: streamable_device_ids,
      fps,
      max_size: default_max_size,
      is_paused,
      on_device_status_changed: handle_status_patch,
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <MonitorPlay className="h-6 w-6 shrink-0 text-primary" />
            <h1 className="text-xl font-bold text-white sm:text-2xl">
              Tường Màn hình BoxPhone (Live Grid Wall)
            </h1>
          </div>
          <p className="mt-0.5 text-xs text-secondary sm:text-sm">
            Truyền phát nhị phân WebSocket 2–5 FPS trực tiếp lên Canvas, tự khởi
            chạy ADB nền không cần mở Xiaowei.
          </p>
        </div>

        <Link
          href="/devices"
          className="inline-flex items-center gap-2 self-start rounded-lg border border-surface-border bg-surface-card px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-primary hover:text-white"
        >
          <Smartphone className="h-4 w-4 shrink-0 text-primary" />
          <span>Bảng quản lý thiết bị</span>
        </Link>
      </div>

      {guard_enabled ? (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-warning" />
          <span>
            Chế độ <strong>Cách ly 8 máy Livestream FB</strong> đang BẬT: 8 máy
            (01, 04, 07, 09, 15, 31, 32, 35) được bảo vệ không can thiệp. Bấm
            nút công tắc bên dưới nếu muốn xem đủ 38/38 máy ngoài giờ
            Livestream.
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
          <ShieldCheck className="h-4 w-4 shrink-0 text-success" />
          <span>
            Chế độ <strong>Xem toàn bộ dàn 38/38 máy</strong> đang hoạt động (đã
            tắt cách ly 8 máy FB). Hãy bấm <strong>Quét nhanh LAN (:5555)</strong>{' '}
            để nhận diện đủ toàn bộ máy đang Online!
          </span>
        </div>
      )}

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

      {filtered_devices.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-surface-border bg-surface-card px-6 py-16 text-center">
          <Smartphone className="h-10 w-10 shrink-0 text-secondary-muted" />
          <h3 className="mt-3 text-sm font-semibold text-white">
            {devices.length === 0
              ? 'Chưa có thiết bị BoxPhone nào trong danh sách'
              : 'Không có thiết bị nào khớp bộ lọc hiện tại'}
          </h3>
          <p className="mt-1 max-w-md text-xs text-secondary">
            {devices.length === 0
              ? 'Hãy bấm ngay nút xanh "Quét nhanh LAN (:5555)" trên thanh công cụ để nạp toàn bộ dàn máy lên Tường màn hình.'
              : 'Thử tắt bộ lọc Chỉ Online hoặc chọn Tất cả nhóm thiết bị.'}
          </p>
        </div>
      ) : (
        <div className={cn('grid gap-3', get_grid_columns_class(columns))}>
          {filtered_devices.map((dev) => (
            <DeviceScreenCard
              key={dev._id}
              device={dev}
              is_paused={is_paused}
              is_isolated_fb={guard_enabled && is_fb_livestream_device(dev)}
              compact_mode={columns === 10}
              register_canvas_sink={register_canvas_sink}
            />
          ))}
        </div>
      )}
    </div>
  );
}
