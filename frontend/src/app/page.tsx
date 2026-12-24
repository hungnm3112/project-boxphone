import Link from 'next/link';
import { cookies } from 'next/headers';
import {
  ArrowRight,
  Cpu,
  LogIn,
  MonitorPlay,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import { apiGet } from '@/lib/api';
import { ACCESS_TOKEN_COOKIE } from '@/lib/auth_cookies';

interface HealthStatusPayload {
  service: string;
  status: 'ok' | 'degraded';
  database: 'connected' | 'disconnected';
  timestamp: string;
}

export default async function HomePage() {
  const [health_res, cookie_store] = await Promise.all([
    apiGet<HealthStatusPayload>('/health'),
    cookies(),
  ]);

  const is_backend_online =
    health_res.success && health_res.data.database === 'connected';
  const has_session = Boolean(cookie_store.get(ACCESS_TOKEN_COOKIE)?.value);

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-surface-border bg-surface-card p-6 shadow-xl sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-primary/20 px-3 py-1 text-xs font-semibold text-indigo-300">
              <Cpu className="h-3.5 w-3.5 shrink-0" />
              <span>On-Premise LAN Orchestrator</span>
            </span>
            <h1 className="mt-3 text-2xl font-bold text-white sm:text-3xl">
              Hệ thống Quản lý &amp; Điều khiển BoxPhone
            </h1>
            <p className="mt-1.5 text-sm text-secondary">
              Nền tảng Monorepo Next.js 16 BFF + NestJS 11 + MongoDB phục vụ dàn
              38+ thiết bị Android Ethernet OTG (:5555).
            </p>
          </div>

          <div className="flex flex-col items-start gap-3 sm:items-end">
            <div className="flex items-center gap-2 rounded-lg border border-surface-border bg-surface px-3.5 py-2 text-xs font-medium">
              <span
                className={
                  is_backend_online
                    ? 'h-2.5 w-2.5 shrink-0 rounded-full bg-success'
                    : 'h-2.5 w-2.5 shrink-0 rounded-full bg-warning'
                }
              />
              <span>
                {is_backend_online
                  ? 'Backend & MongoDB: Đã kết nối'
                  : 'Backend API: Chờ khởi chạy cổng 1860'}
              </span>
            </div>

            <Link
              href={has_session ? '/screen-wall' : '/login'}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-hover"
            >
              {has_session ? (
                <>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                  <span>Vào bảng điều khiển</span>
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4 shrink-0" />
                  <span>Đăng nhập quản trị</span>
                </>
              )}
            </Link>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-surface-border bg-surface p-4">
            <ShieldCheck className="h-5 w-5 shrink-0 text-success" />
            <h2 className="mt-3 text-sm font-semibold text-white">
              1 Đầu mối ADB &amp; Định danh Bền vững
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-secondary">
              Quét LAN :5555, khóa cố định vị trí máy theo Serial + MAC OTG
              00:E0:9A chống nhảy IP DHCP.
            </p>
          </div>

          <div className="rounded-xl border border-surface-border bg-surface p-4">
            <MonitorPlay className="h-5 w-5 shrink-0 text-primary" />
            <h2 className="mt-3 text-sm font-semibold text-white">
              Tường 38+ Màn hình &amp; Đồng bộ Tỷ lệ
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-secondary">
              Grid Wall 2–5 FPS tiết kiệm băng thông, Focus 30–60 FPS, nhập tiếng
              Việt Unicode &amp; chuẩn hóa tọa độ 0..1.
            </p>
          </div>

          <div className="rounded-xl border border-surface-border bg-surface p-4">
            <Workflow className="h-5 w-5 shrink-0 text-warning" />
            <h2 className="mt-3 text-sm font-semibold text-white">
              Kịch bản Lai &amp; Cô lập Lỗi Từng Máy
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-secondary">
              Kết hợp tỷ lệ tọa độ + UIAutomator XML + cài APK hàng loạt kèm sổ
              nhật ký ExecutionLog bất biến.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
