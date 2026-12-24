'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, KeyRound, Loader2, LogIn, User } from 'lucide-react';
import { use_toast } from '@/components/common/toast_provider';
import type { BffResult } from '@/types/api';
import type { AdminUserProfile } from '@/types/auth';

export function LoginForm() {
  const router = useRouter();
  const { show_success, show_error } = use_toast();

  const [username, set_username] = useState('admin');
  const [password, set_password] = useState('');
  const [show_password, set_show_password] = useState(false);
  const [is_submitting, set_is_submitting] = useState(false);

  const handle_submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (is_submitting) {
      return;
    }

    const trimmed_username = username.trim();
    const clean_password = password.trim();
    if (!trimmed_username || !clean_password) {
      show_error('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu');
      return;
    }

    set_is_submitting(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: trimmed_username,
          password: clean_password,
        }),
      });

      const result = (await response.json()) as BffResult<AdminUserProfile>;
      if (!result.success) {
        show_error(result.message || 'Đăng nhập thất bại');
        return;
      }

      show_success(`Xin chào ${result.data.full_name}`);
      router.push('/screen-wall');
      router.refresh();
    } catch {
      show_error('Không thể kết nối tới máy chủ, vui lòng kiểm tra mạng LAN');
    } finally {
      set_is_submitting(false);
    }
  };

  return (
    <form onSubmit={handle_submit} className="mt-6 flex flex-col gap-4">
      <div>
        <label
          htmlFor="username"
          className="block text-xs font-medium text-secondary"
        >
          Tên đăng nhập
        </label>
        <div className="relative mt-1.5">
          <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            required
            disabled={is_submitting}
            value={username}
            onChange={(e) => set_username(e.target.value)}
            placeholder="admin"
            className="w-full rounded-lg border border-surface-border bg-surface py-2.5 pl-10 pr-3 text-sm text-white placeholder-secondary-muted outline-none transition focus:border-primary disabled:opacity-60"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="password"
          className="block text-xs font-medium text-secondary"
        >
          Mật khẩu
        </label>
        <div className="relative mt-1.5">
          <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
          <input
            id="password"
            name="password"
            type={show_password ? 'text' : 'password'}
            autoComplete="current-password"
            required
            disabled={is_submitting}
            value={password}
            onChange={(e) => set_password(e.target.value)}
            placeholder="Nhập mật khẩu quản trị"
            className="w-full rounded-lg border border-surface-border bg-surface py-2.5 pl-10 pr-20 text-sm text-white placeholder-secondary-muted outline-none transition focus:border-primary disabled:opacity-60"
          />
          <button
            type="button"
            tabIndex={-1}
            onClick={() => set_show_password((prev) => !prev)}
            className="absolute right-2 top-1/2 inline-flex -translate-y-1/2 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-secondary transition hover:bg-surface-card hover:text-white"
          >
            {show_password ? (
              <>
                <EyeOff className="h-3.5 w-3.5 shrink-0" />
                <span>Ẩn</span>
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5 shrink-0" />
                <span>Hiện</span>
              </>
            )}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={is_submitting}
        className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {is_submitting ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
        ) : (
          <LogIn className="h-4 w-4 shrink-0" />
        )}
        <span>{is_submitting ? 'Đang xác thực...' : 'Đăng nhập hệ thống'}</span>
      </button>
    </form>
  );
}
