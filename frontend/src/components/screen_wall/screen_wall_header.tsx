'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  BatteryCharging, CheckSquare, Loader2, MonitorPlay, MousePointerClick,
  Play, ShieldAlert, ShieldCheck, Smartphone, Square,
} from 'lucide-react';
import { LaunchJobModal } from '@/components/execution_jobs/launch_job_modal';

export function ScreenWallHeader({
  guard_enabled,
  has_master = false,
  selected_slave_count = 0,
  selectable_count = 0,
  battery_boost_target_count = 0,
  launch_target_device_ids = [],
  is_boosting_battery = false,
  on_boost_battery_full,
  on_select_all_visible,
  on_clear_slaves,
}: {
  guard_enabled: boolean;
  has_master?: boolean;
  selected_slave_count?: number;
  selectable_count?: number;
  battery_boost_target_count?: number;
  launch_target_device_ids?: string[];
  is_boosting_battery?: boolean;
  on_boost_battery_full?: () => void;
  on_select_all_visible?: () => void;
  on_clear_slaves?: () => void;
}) {
  const [is_launch_open, set_is_launch_open] = useState(false);
  return (
    <>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <MonitorPlay className="h-6 w-6 shrink-0 text-primary" />
            <h1 className="text-xl font-bold text-white sm:text-2xl">
              Tường Màn hình BoxPhone (Live Grid Wall)
            </h1>
          </div>
          <p className="mt-0.5 text-xs text-secondary sm:text-sm">
            <strong className="text-indigo-300">Nhấp đúp (Double-click)</strong>{' '}
            vào màn hình máy để chọn <strong>Master</strong> •{' '}
            <strong className="text-emerald-300">Click đơn</strong> vào các máy
            khác hoặc <strong className="text-emerald-300">giữ chuột trái kéo quét vùng</strong>{' '}
            để chọn đồng bộ hàng loạt.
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

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-surface-border bg-surface-card/80 px-3.5 py-2 text-xs">
        <div className="flex items-center gap-2 text-slate-200">
          <MousePointerClick className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>
            {has_master ? (
              <>
                Đang điều khiển đồng bộ{' '}
                <strong className="text-emerald-300">
                  {1 + selected_slave_count} máy
                </strong>{' '}
                (1 Master + {selected_slave_count} máy phụ Sync)
              </>
            ) : selected_slave_count > 0 ? (
              <>
                Đã quét chọn{' '}
                <strong className="text-emerald-300">
                  {selected_slave_count} máy phụ
                </strong>{' '}
                — Hãy <strong>nhấp đúp (Double-click)</strong> vào 1 máy bất kỳ
                để mở Master điều khiển tất cả!
              </>
            ) : (
              <>
                Mẹo giống Xiaowei: Nhấp đúp mở máy chính, sau đó click hoặc giữ
                chuột kéo khung chọn các máy muốn đồng bộ thao tác.
              </>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {launch_target_device_ids.length > 0 && (
            <button
              type="button"
              onClick={() => set_is_launch_open(true)}
              className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-primary-hover"
            >
              <Play className="h-3.5 w-3.5 shrink-0" />
              <span>Chạy Kịch bản / APK ({launch_target_device_ids.length} máy)</span>
            </button>
          )}
          {on_boost_battery_full && battery_boost_target_count > 0 && (
            <button
              type="button"
              disabled={is_boosting_battery}
              onClick={on_boost_battery_full}
              title="Chạy lệnh ADB giả lập 100% Pin và trạng thái đang sạc AC/USB để chống sập nguồn & tắt cảnh báo pin yếu"
              className="inline-flex items-center gap-1 rounded-md border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {is_boosting_battery ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              ) : (
                <BatteryCharging className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
              )}
              <span>
                {is_boosting_battery
                  ? 'Đang kích pin...'
                  : `Kích Pin 100% & Sạc (${battery_boost_target_count} máy)`}
              </span>
            </button>
          )}
          {on_select_all_visible && selectable_count > 0 && (
            <button
              type="button"
              onClick={on_select_all_visible}
              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
            >
              <CheckSquare className="h-3.5 w-3.5 shrink-0" />
              <span>Chọn tất cả ({selectable_count})</span>
            </button>
          )}
          {on_clear_slaves && selected_slave_count > 0 && (
            <button
              type="button"
              onClick={on_clear_slaves}
              className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-danger hover:text-white"
            >
              <Square className="h-3.5 w-3.5 shrink-0" />
              <span>Bỏ chọn Sync ({selected_slave_count})</span>
            </button>
          )}
        </div>
      </div>

      {guard_enabled ? (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-warning" />
          <span>
            Chế độ <strong>Cách ly 8 máy Livestream FB</strong> đang BẬT: 8 máy
            (01, 04, 07, 09, 15, 31, 32, 35) được bảo vệ không can thiệp.
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
          <ShieldCheck className="h-4 w-4 shrink-0 text-success" />
          <span>
            Chế độ <strong>Xem &amp; Điều khiển đủ 38/38 máy</strong> đang hoạt
            động (đã tắt cách ly 8 máy FB).
          </span>
        </div>
      )}

      <LaunchJobModal
        is_open={is_launch_open}
        default_device_ids={launch_target_device_ids}
        on_close={() => set_is_launch_open(false)}
      />
    </>
  );
}
