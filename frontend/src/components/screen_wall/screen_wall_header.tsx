'use client';

import Link from 'next/link';
import { MonitorPlay, ShieldAlert, ShieldCheck, Smartphone } from 'lucide-react';

export function ScreenWallHeader({
  guard_enabled,
}: {
  guard_enabled: boolean;
}) {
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
            Click vào màn hình máy để mở cột điều khiển bên phải; tích nút{' '}
            <strong className="text-emerald-300">Sync</strong> trên các thẻ để
            đồng bộ viền xanh thời gian thực.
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
    </>
  );
}
