'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Loader2, Save, X } from 'lucide-react';
import { use_toast } from '@/components/common/toast_provider';
import type { BffResult } from '@/types/api';

export interface ChangePasswordModalProps {
  is_open: boolean;
  on_close: () => void;
}

export function ChangePasswordModal({
  is_open,
  on_close,
}: ChangePasswordModalProps) {
  const router = useRouter();
  const { show_success, show_error } = use_toast();

  const [old_password, set_old_password] = useState('');
  const [new_password, set_new_password] = useState('');
  const [confirm_password, set_confirm_password] = useState('');
  const [is_loading, set_is_loading] = useState(false);

  if (!is_open) {
    return null;
  }

  const handle_submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (is_loading) {
      return;
    }

    if (new_password.length < 8) {
      show_error('Mật khẩu mới phải có tối thiểu 8 ký tự');
      return;
    }
    if (new_password !== confirm_password) {
      show_error('Mật khẩu xác nhận không khớp với mật khẩu mới');
      return;
    }
    if (old_password === new_password) {
      show_error('Mật khẩu mới phải khác mật khẩu hiện tại');
      return;
    }

    set_is_loading(true);
    try {
      const response = await fetch('/api/auth/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ old_password, new_password }),
      });

      const result = (await response.json()) as BffResult<{
        _id: string;
        message: string;
      }>;

      if (!result.success) {
        show_error(result.message || 'Đổi mật khẩu thất bại');
        return;
      }

      show_success('Đổi mật khẩu thành công, vui lòng đăng nhập lại');
      set_old_password('');
      set_new_password('');
      set_confirm_password('');
      on_close();
      router.push('/login');
      router.refresh();
    } catch {
      show_error('Lỗi kết nối khi đổi mật khẩu');
    } finally {
      set_is_loading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-surface-border bg-surface-card p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 shrink-0 text-primary" />
            <h3 className="text-base font-semibold text-white">
              Đổi mật khẩu quản trị
            </h3>
          </div>
          <button
            type="button"
            disabled={is_loading}
            onClick={on_close}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-secondary hover:bg-surface hover:text-white"
          >
            <X className="h-4 w-4 shrink-0" />
            <span>Đóng</span>
          </button>
        </div>

        <form onSubmit={handle_submit} className="mt-5 flex flex-col gap-4">
          <div>
            <label className="block text-xs font-medium text-secondary">
              Mật khẩu hiện tại
            </label>
            <input
              type="password"
              required
              disabled={is_loading}
              value={old_password}
              onChange={(e) => set_old_password(e.target.value)}
              className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-secondary">
              Mật khẩu mới (tối thiểu 8 ký tự)
            </label>
            <input
              type="password"
              required
              minLength={8}
              disabled={is_loading}
              value={new_password}
              onChange={(e) => set_new_password(e.target.value)}
              className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-secondary">
              Nhập lại mật khẩu mới
            </label>
            <input
              type="password"
              required
              minLength={8}
              disabled={is_loading}
              value={confirm_password}
              onChange={(e) => set_confirm_password(e.target.value)}
              className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary"
            />
          </div>

          <div className="mt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={is_loading}
              onClick={on_close}
              className="inline-flex items-center gap-2 rounded-lg border border-surface-border bg-surface px-4 py-2 text-sm font-medium text-secondary hover:text-white disabled:opacity-50"
            >
              <X className="h-4 w-4 shrink-0" />
              <span>Hủy</span>
            </button>
            <button
              type="submit"
              disabled={is_loading}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {is_loading ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <Save className="h-4 w-4 shrink-0" />
              )}
              <span>Lưu mật khẩu</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
