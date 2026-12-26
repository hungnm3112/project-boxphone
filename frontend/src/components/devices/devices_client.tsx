'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  BatteryCharging, Loader2, Radar, ShieldAlert, ShieldCheck, Smartphone,
} from 'lucide-react';
import { ConfirmModal } from '@/components/common/confirm_modal';
import { ListFilterBar } from '@/components/common/list_filter_bar';
import { PaginationBar } from '@/components/common/pagination_bar';
import { use_toast } from '@/components/common/toast_provider';
import { DeviceEditModal } from '@/components/devices/device_edit_modal';
import { DeviceStatsCards } from '@/components/devices/device_stats_cards';
import { DevicesTable } from '@/components/devices/devices_table';
import {
  delete_device_action, scan_lan_devices_action, toggle_device_status_action,
} from '@/lib/actions/devices_actions';
import { execute_batch_device_command_action } from '@/lib/actions/streams_actions';
import type { PaginatedData } from '@/types/api';
import type { DeviceGroupLookup, DeviceItem, DeviceStatistics } from '@/types/devices';

export function DevicesClient({
  paginated_devices,
  stats,
  group_lookup,
  guard_enabled = true,
}: {
  paginated_devices: PaginatedData<DeviceItem>;
  stats: DeviceStatistics;
  group_lookup: DeviceGroupLookup[];
  guard_enabled?: boolean;
}) {
  const search_params = useSearchParams();
  const { show_success, show_error } = use_toast();

  const [filter_group_id, set_filter_group_id] = useState(
    search_params.get('group_id') ?? '',
  );
  const [filter_conn, set_filter_conn] = useState(
    search_params.get('connection_status') ?? '',
  );
  const [is_scanning, set_is_scanning] = useState(false);
  const [is_boosting_battery, set_is_boosting_battery] = useState(false);
  const [editing_device, set_editing_device] = useState<DeviceItem | null>(null);
  const [confirm_target, set_confirm_target] = useState<{
    mode: 'delete' | 'toggle_status';
    device: DeviceItem;
  } | null>(null);
  const [is_processing, set_is_processing] = useState(false);

  const handle_scan_lan = async () => {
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
        `Quét ${d.lan_subnet}: Online ${d.online_found} máy (Mới: ${d.newly_added}, Khớp Serial: ${d.matched_updated}, Đã bảo vệ Blacklist: ${d.skipped_blacklisted} máy)`,
      );
    } catch {
      show_error('Lỗi kết nối khi quét mạng LAN');
    } finally {
      set_is_scanning(false);
    }
  };

  const online_page_ids = paginated_devices.items
    .filter((d) => d.connection_status !== 'offline' && d.status === 1)
    .map((d) => d._id);

  const handle_boost_battery = async () => {
    if (is_boosting_battery || online_page_ids.length === 0) return;
    set_is_boosting_battery(true);
    try {
      const res = await execute_batch_device_command_action({
        device_ids: online_page_ids,
        command_type: 'mock_battery_full',
      });
      if (!res.success) {
        show_error(res.message);
        return;
      }
      show_success(`Đã kích 100% Pin & Đang sạc cho ${res.data.succeeded}/${res.data.total} máy`);
    } catch {
      show_error('Lỗi kết nối khi gửi lệnh kích 100% Pin');
    } finally {
      set_is_boosting_battery(false);
    }
  };

  const handle_confirm_action = async () => {
    if (!confirm_target || is_processing) return;
    set_is_processing(true);
    try {
      const { mode, device } = confirm_target;
      if (mode === 'delete') {
        const res = await delete_device_action(device._id);
        if (!res.success) {
          show_error(res.message);
          return;
        }
        show_success(res.data.message);
      } else {
        const next_status: 0 | 1 = device.status === 1 ? 0 : 1;
        const res = await toggle_device_status_action(device._id, next_status);
        if (!res.success) {
          show_error(res.message);
          return;
        }
        show_success(
          next_status === 1
            ? `Đã mở khóa thiết bị '${device.name}'`
            : `Đã khóa mềm thiết bị '${device.name}'`,
        );
      }
      set_confirm_target(null);
    } catch {
      show_error('Không thể thực hiện thao tác trên thiết bị');
    } finally {
      set_is_processing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-6 w-6 shrink-0 text-primary" />
            <h1 className="text-xl font-bold text-white sm:text-2xl">
              Danh sách Thiết bị BoxPhone
            </h1>
          </div>
          <p className="mt-1 text-sm text-secondary">
            Định danh cố định theo Serial + MAC OTG (00:E0:9A), giữ nguyên số ô
            và nhóm máy khi đổi IP DHCP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          {online_page_ids.length > 0 && (
            <button
              type="button"
              disabled={is_boosting_battery}
              onClick={handle_boost_battery}
              className="inline-flex items-center gap-2 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3.5 py-2.5 text-sm font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {is_boosting_battery ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <BatteryCharging className="h-4 w-4 shrink-0 text-cyan-300" />
              )}
              <span>
                {is_boosting_battery
                  ? 'Đang kích pin...'
                  : `Kích Pin 100% & Sạc (${online_page_ids.length})`}
              </span>
            </button>
          )}
          <button
            type="button"
            disabled={is_scanning}
            onClick={handle_scan_lan}
            className="inline-flex items-center gap-2 rounded-lg bg-success px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {is_scanning ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <Radar className="h-4 w-4 shrink-0" />
            )}
            <span>
              {is_scanning ? 'Đang quét mạng LAN...' : 'Quét mạng LAN (:5555)'}
            </span>
          </button>
        </div>
      </div>

      {guard_enabled ? (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-warning" />
          <span>
            Chế độ Bảo vệ Livestream (Blacklist 3 tầng) đang BẬT: Tự động bỏ qua
            không can thiệp 8 máy nhóm FB (01, 04, 07, 09, 15, 31, 32, 35).
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
          <ShieldCheck className="h-4 w-4 shrink-0 text-success" />
          <span>
            Chế độ Cách ly 8 máy FB đang TẮT: Quét mạng LAN sẽ nhận diện đầy đủ
            toàn bộ 38/38 máy trong dàn BoxPhone.
          </span>
        </div>
      )}

      <DeviceStatsCards stats={stats} />

      <ListFilterBar
        placeholder="Tìm theo số ô, tên máy, Serial, MAC, IP, dòng máy..."
        extra_params={{
          group_id: filter_group_id,
          connection_status: filter_conn,
        }}
        on_reset_extra={() => {
          set_filter_group_id('');
          set_filter_conn('');
        }}
        extra_filters={
          <>
            <div>
              <label className="block text-xs font-medium text-secondary">
                Nhóm thiết bị
              </label>
              <select
                value={filter_group_id}
                onChange={(e) => set_filter_group_id(e.target.value)}
                className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary"
              >
                <option value="">Tất cả nhóm máy</option>
                {group_lookup.map((g) => (
                  <option key={g._id} value={g._id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary">
                Trạng thái kết nối
              </label>
              <select
                value={filter_conn}
                onChange={(e) => set_filter_conn(e.target.value)}
                className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary"
              >
                <option value="">Tất cả kết nối</option>
                <option value="online">Đang Online</option>
                <option value="offline">Mất kết nối (Offline)</option>
                <option value="busy">Đang Bận (Busy)</option>
              </select>
            </div>
          </>
        }
      />

      <DevicesTable
        items={paginated_devices.items}
        on_edit={(dev) => set_editing_device(dev)}
        on_toggle_status={(dev) => set_confirm_target({ mode: 'toggle_status', device: dev })}
        on_delete={(dev) => set_confirm_target({ mode: 'delete', device: dev })}
      />

      <PaginationBar pagination={paginated_devices.pagination} />

      <DeviceEditModal
        device={editing_device}
        groups={group_lookup}
        on_close={() => set_editing_device(null)}
      />

      <ConfirmModal
        is_open={confirm_target !== null}
        title={confirm_target?.mode === 'delete' ? 'Xóa cứng thiết bị' : confirm_target?.device.status === 1 ? 'Khóa mềm thiết bị' : 'Mở khóa thiết bị'}
        description={
          confirm_target?.mode === 'delete'
            ? `Xác nhận xóa thiết bị '${confirm_target.device.name}' (${confirm_target.device.serial})? Nếu máy đã có lịch sử chạy kịch bản, hệ thống sẽ chặn xóa (409).`
            : `Thay đổi trạng thái quản lý của thiết bị '${confirm_target?.device.name ?? ''}'?`
        }
        confirm_label={confirm_target?.mode === 'delete' ? 'Xóa máy' : 'Xác nhận'}
        is_danger={confirm_target?.mode === 'delete' || confirm_target?.device.status === 1}
        is_loading={is_processing}
        on_confirm={handle_confirm_action}
        on_cancel={() => set_confirm_target(null)}
      />
    </div>
  );
}
