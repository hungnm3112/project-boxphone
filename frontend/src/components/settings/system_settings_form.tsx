'use client';

import { useState, type FormEvent } from 'react';
import {
  Activity,
  Loader2,
  Monitor,
  Network,
  RotateCcw,
  Save,
  Sliders,
} from 'lucide-react';
import { use_toast } from '@/components/common/toast_provider';
import { SettingsNumberField } from '@/components/settings/settings_field';
import { update_system_settings_action } from '@/lib/actions/system_settings_actions';
import type {
  SystemSettingItem,
  UpdateSystemSettingPayload,
} from '@/types/auth';

function to_form_payload(data: SystemSettingItem): UpdateSystemSettingPayload {
  return {
    lan_subnet: data.lan_subnet,
    adb_port: data.adb_port,
    grid_fps: data.grid_fps,
    grid_max_size: data.grid_max_size,
    focus_fps: data.focus_fps,
    focus_max_size: data.focus_max_size,
    focus_bitrate: data.focus_bitrate,
    heartbeat_interval_sec: data.heartbeat_interval_sec,
  };
}

export function SystemSettingsForm({
  initial_data,
}: {
  initial_data: SystemSettingItem;
}) {
  const { show_success, show_error } = use_toast();

  const [form_state, set_form_state] = useState<UpdateSystemSettingPayload>(() =>
    to_form_payload(initial_data),
  );
  const [is_saving, set_is_saving] = useState(false);

  const handle_reset = () => {
    set_form_state(to_form_payload(initial_data));
  };

  const handle_submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (is_saving) {
      return;
    }

    set_is_saving(true);
    try {
      const result = await update_system_settings_action({
        ...form_state,
        lan_subnet: form_state.lan_subnet.trim(),
      });

      if (!result.success) {
        const first_detail = result.details?.[0]?.message;
        show_error(first_detail ?? result.message);
        return;
      }

      show_success('Đã lưu cấu hình tham số hệ thống thành công');
    } catch {
      show_error('Không thể lưu cấu hình hệ thống, vui lòng thử lại');
    } finally {
      set_is_saving(false);
    }
  };

  return (
    <form onSubmit={handle_submit} className="space-y-6">
      {/* Khối 1: Mạng LAN & Watchdog ADB */}
      <section className="rounded-xl border border-surface-border bg-surface-card p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <Network className="h-5 w-5 shrink-0 text-success" />
          <h2 className="text-base font-semibold text-white">
            1. Cấu hình Quét Mạng LAN &amp; Watchdog Kết nối ADB
          </h2>
        </div>
        <p className="mt-1 text-xs text-secondary">
          Thông số mặc định dùng khi quét dàn 38+ thiết bị Ethernet OTG (00:E0:9A) và kiểm tra sức khỏe định kỳ.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-secondary">
              Dải IPv4 Mạng LAN (A.B.C.start-end)
            </label>
            <input
              type="text"
              required
              disabled={is_saving}
              value={form_state.lan_subnet}
              onChange={(e) =>
                set_form_state((s) => ({ ...s, lan_subnet: e.target.value }))
              }
              placeholder="192.168.1.1-254"
              className="mt-1.5 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none transition focus:border-primary disabled:opacity-60"
            />
          </div>

          <SettingsNumberField
            label="Cổng ADB TCP Mặc định (1..65535)"
            min={1}
            max={65535}
            disabled={is_saving}
            value={form_state.adb_port}
            on_change={(v) => set_form_state((s) => ({ ...s, adb_port: v }))}
          />

          <SettingsNumberField
            label="Chu kỳ Watchdog Kiểm tra Kết nối (10..300 giây)"
            min={10}
            max={300}
            disabled={is_saving}
            value={form_state.heartbeat_interval_sec}
            on_change={(v) =>
              set_form_state((s) => ({ ...s, heartbeat_interval_sec: v }))
            }
          />
        </div>
      </section>

      {/* Khối 2: Tường màn hình Grid Wall */}
      <section className="rounded-xl border border-surface-border bg-surface-card p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <Monitor className="h-5 w-5 shrink-0 text-primary" />
          <h2 className="text-base font-semibold text-white">
            2. Chế độ Tường Màn hình Hàng loạt (Live Grid Wall)
          </h2>
        </div>
        <p className="mt-1 text-xs text-secondary">
          Giữ mức FPS thấp và kích thước thu nhỏ hợp lý giúp hiển thị mượt đồng thời 38+ máy chỉ dưới 10 Mbps LAN.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SettingsNumberField
            label="Tốc độ khung hình Grid FPS (1..10 FPS)"
            min={1}
            max={10}
            disabled={is_saving}
            value={form_state.grid_fps}
            on_change={(v) => set_form_state((s) => ({ ...s, grid_fps: v }))}
          />

          <SettingsNumberField
            label="Kích thước cạnh tối đa Grid (160..640 px)"
            min={160}
            max={640}
            disabled={is_saving}
            value={form_state.grid_max_size}
            on_change={(v) =>
              set_form_state((s) => ({ ...s, grid_max_size: v }))
            }
          />
        </div>
      </section>

      {/* Khối 3: Phóng to & Điều khiển Đồng bộ */}
      <section className="rounded-xl border border-surface-border bg-surface-card p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <Sliders className="h-5 w-5 shrink-0 text-warning" />
          <h2 className="text-base font-semibold text-white">
            3. Chế độ Phóng to Điều khiển &amp; Máy Chính Đồng bộ (Focus / Master)
          </h2>
        </div>
        <p className="mt-1 text-xs text-secondary">
          Áp dụng khi mở điều khiển trực tiếp 1 máy hoặc chọn máy Master để đồng bộ thao tác sang nhóm máy Slave.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <SettingsNumberField
            label="Tốc độ khung hình Focus FPS (15..60 FPS)"
            min={15}
            max={60}
            disabled={is_saving}
            value={form_state.focus_fps}
            on_change={(v) => set_form_state((s) => ({ ...s, focus_fps: v }))}
          />

          <SettingsNumberField
            label="Kích thước cạnh tối đa Focus (480..1440 px)"
            min={480}
            max={1440}
            disabled={is_saving}
            value={form_state.focus_max_size}
            on_change={(v) =>
              set_form_state((s) => ({ ...s, focus_max_size: v }))
            }
          />

          <SettingsNumberField
            label="Bitrate Luồng H.264 (500,000..16,000,000 bps)"
            min={500000}
            max={16000000}
            step={500000}
            disabled={is_saving}
            value={form_state.focus_bitrate}
            on_change={(v) =>
              set_form_state((s) => ({ ...s, focus_bitrate: v }))
            }
          />
        </div>
      </section>

      {/* Thanh hành động Lưu / Hoàn tác */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-surface-border bg-surface-card px-5 py-4">
        <div className="flex items-center gap-2 text-xs text-secondary">
          <Activity className="h-4 w-4 shrink-0 text-success" />
          <span>
            Cập nhật lần cuối:{' '}
            {new Date(initial_data.updatedAt).toLocaleString('vi-VN')}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={is_saving}
            onClick={handle_reset}
            className="inline-flex items-center gap-2 rounded-lg border border-surface-border bg-surface px-4 py-2 text-sm font-medium text-secondary transition hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4 shrink-0" />
            <span>Hoàn tác</span>
          </button>

          <button
            type="submit"
            disabled={is_saving}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-white transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {is_saving ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <Save className="h-4 w-4 shrink-0" />
            )}
            <span>{is_saving ? 'Đang lưu...' : 'Lưu cấu hình'}</span>
          </button>
        </div>
      </div>
    </form>
  );
}
