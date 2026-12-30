'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Cpu,
  FileCode2,
  FolderKanban,
  History,
  KeyRound,
  LogOut,
  Menu,
  MonitorPlay,
  Package,
  PlaySquare,
  Settings,
  Smartphone,
  X,
} from 'lucide-react';
import { ChangePasswordModal } from '@/components/auth/change_password_modal';
import { ConfirmModal } from '@/components/common/confirm_modal';
import { use_toast } from '@/components/common/toast_provider';
import { cn } from '@/lib/cn';
import type { AdminUserProfile } from '@/types/auth';

interface NavMenuItem {
  href: string;
  label: string;
  icon: typeof MonitorPlay;
  phase_badge?: string;
}

const NAV_ITEMS: NavMenuItem[] = [
  { href: '/screen-wall', label: 'Tường màn hình 38+ máy', icon: MonitorPlay },
  { href: '/devices', label: 'Thiết bị BoxPhone', icon: Smartphone },
  { href: '/device-groups', label: 'Nhóm thiết bị', icon: FolderKanban },
  { href: '/apk-packages', label: 'Kho ứng dụng APK', icon: Package },
  { href: '/scripts', label: 'Kịch bản tự động', icon: FileCode2 },
  { href: '/execution-jobs', label: 'Phiên chạy tác vụ', icon: PlaySquare },
  { href: '/execution-logs', label: 'Nhật ký thực thi', icon: History },
  { href: '/settings', label: 'Cấu hình hệ thống', icon: Settings },
];

export function AdminShell({
  user,
  children,
}: {
  user: AdminUserProfile;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { show_success, show_error } = use_toast();

  const [is_mobile_open, set_is_mobile_open] = useState(false);
  const [is_pwd_modal_open, set_is_pwd_modal_open] = useState(false);
  const [is_logout_open, set_is_logout_open] = useState(false);
  const [is_logging_out, set_is_logging_out] = useState(false);

  const handle_logout = async () => {
    set_is_logging_out(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      show_success('Đã đăng xuất an toàn');
      set_is_logout_open(false);
      router.push('/login');
      router.refresh();
    } catch {
      show_error('Không thể đăng xuất lúc này, vui lòng thử lại');
    } finally {
      set_is_logging_out(false);
    }
  };

  const is_screen_wall = pathname === '/screen-wall';

  return (
    <div className="flex min-h-screen flex-col bg-surface lg:flex-row">
      {/* Sidebar Desktop & Mobile Drawer */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-surface-border bg-surface-card transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0',
          is_screen_wall && 'lg:w-72',
          is_mobile_open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-surface-border px-4">
          <Link href="/screen-wall" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-white">
              <Cpu className="h-5 w-5 shrink-0" />
            </div>
            <div>
              <span className="block text-sm font-bold text-white">
                BoxPhone LAN
              </span>
              <span className="block text-[11px] text-secondary">
                Control &amp; Automation
              </span>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => set_is_mobile_open(false)}
            className="inline-flex items-center gap-1 rounded-lg p-1.5 text-xs text-secondary hover:bg-surface hover:text-white lg:hidden"
          >
            <X className="h-4 w-4 shrink-0" />
            <span>Đóng</span>
          </button>
        </div>

        <nav className="shrink-0 space-y-0.5 overflow-y-auto p-2.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const is_active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => set_is_mobile_open(false)}
                className={cn(
                  'flex items-center justify-between rounded-lg px-3 py-2 text-[13px] font-medium transition',
                  is_active
                    ? 'bg-primary text-white'
                    : 'text-secondary hover:bg-surface hover:text-white',
                )}
              >
                <span className="flex items-center gap-2.5 overflow-hidden">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate text-ellipsis">{item.label}</span>
                </span>
                {item.phase_badge && !is_active && (
                  <span className="shrink-0 rounded bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-secondary-muted">
                    {item.phase_badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div
          id="screen-wall-sidebar-slot"
          className={cn(
            'min-h-0 grow overflow-y-auto px-2.5 pb-2.5',
            !is_screen_wall && 'hidden lg:block',
          )}
        />

        <div className="shrink-0 border-t border-surface-border p-2.5">
          <div className="rounded-lg bg-surface p-3">
            <p className="truncate text-ellipsis text-xs font-semibold text-white">
              {user.full_name}
            </p>
            <p className="mt-0.5 text-[11px] text-secondary">
              @{user.username} • {user.role.display_name}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => set_is_pwd_modal_open(true)}
                className="inline-flex grow items-center justify-center gap-1.5 rounded-md border border-surface-border bg-surface-card px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-primary hover:text-white"
              >
                <KeyRound className="h-3.5 w-3.5 shrink-0" />
                <span>Mật khẩu</span>
              </button>
              <button
                type="button"
                onClick={() => set_is_logout_open(true)}
                className="inline-flex grow items-center justify-center gap-1.5 rounded-md bg-danger-muted px-2.5 py-1.5 text-xs font-medium text-red-200 transition hover:bg-danger hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span>Thoát</span>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 grow flex-col">
        <header className="flex h-16 items-center justify-between border-b border-surface-border bg-surface-card px-4 sm:px-6 lg:hidden">
          <button
            type="button"
            onClick={() => set_is_mobile_open(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-surface-border bg-surface px-3 py-1.5 text-xs font-medium text-white"
          >
            <Menu className="h-4 w-4 shrink-0" />
            <span>Menu</span>
          </button>
          <span className="text-sm font-semibold text-white">
            BoxPhone LAN
          </span>
        </header>

        <main className={cn('grow', is_screen_wall ? 'p-2.5 sm:p-3' : 'p-4 sm:p-5')}>
          {children}
        </main>
      </div>

      <ChangePasswordModal
        is_open={is_pwd_modal_open}
        on_close={() => set_is_pwd_modal_open(false)}
      />

      <ConfirmModal
        is_open={is_logout_open}
        title="Đăng xuất khỏi hệ thống"
        description="Phiên làm việc hiện tại của bạn sẽ bị thu hồi ngay lập tức. Bạn có chắc chắn muốn đăng xuất?"
        confirm_label="Đăng xuất"
        cancel_label="Ở lại"
        is_danger={true}
        is_loading={is_logging_out}
        on_confirm={handle_logout}
        on_cancel={() => set_is_logout_open(false)}
      />
    </div>
  );
}
