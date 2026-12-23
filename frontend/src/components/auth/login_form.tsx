'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Loader2, LogIn, User } from 'lucide-react';
import { use_toast } from '@/components/common/toast_provider';
import type { BffResult } from '@/types/api';
import type { AdminUserProfile } from '@/types/auth';

export function LoginForm() {
  const router = useRouter();
  const { show_success, show_error } = use_toast();

  const [username, set_username] = useState('admin');
  const [password, set_password] = useState('');
  const [is_submitting, set_is_submitting] = useState(false);

  const handle_submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (is_submitting) {
      return;
    }

    const trimmed_username = username.trim();
    if (!trimmed_username || !password) {
      show_error('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu');
      return;
    }

    set_is_submitting(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: trimmed_username, password }),
      });

      const result = (await response.json()) as BffResult<AdminUserProfile>;
      if (!result.success) {
        show_error(result.message || 'Đăng nhập thất bại');
        return;
      }

      show_success(`Xin chào ${result.data.full_name}`);
      router.push('/settings');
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
            type="password"
            autoComplete="current-password"
            required
            disabled={is_submitting}
            value={password}
            onChange={(e) => set_password(e.target.value)}
            placeholder="Nhập mật khẩu quản trị"
            className="w-full rounded-lg border border-surface-border bg-surface py-2.5 pl-10 pr-3 text-sm text-white placeholder-secondary-muted outline-none transition focus:border-primary disabled:opacity-60"
          />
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
