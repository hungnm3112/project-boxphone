'use client';

import { useState, useTransition, type FormEvent, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Calendar, Loader2, RotateCcw, Search } from 'lucide-react';

export interface ListFilterBarProps {
  placeholder?: string;
  extra_filters?: ReactNode;
  on_reset_extra?: () => void;
  extra_params?: Record<string, string>;
}

/**
 * Standardized Filter Bar required on all list screens (keyword + ISO 8601 from_date..to_date + status).
 */
export function ListFilterBar({
  placeholder = 'Tìm kiếm theo tên, mã...',
  extra_filters,
  on_reset_extra,
  extra_params = {},
}: ListFilterBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const search_params = useSearchParams();
  const [is_pending, start_transition] = useTransition();

  const [keyword, set_keyword] = useState(search_params.get('keyword') ?? '');
  const [status, set_status] = useState(search_params.get('status') ?? '');
  const [from_date, set_from_date] = useState(
    search_params.get('from_date') ?? '',
  );
  const [to_date, set_to_date] = useState(search_params.get('to_date') ?? '');

  const handle_apply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = new URLSearchParams();
    next.set('page', '1');
    const current_limit = search_params.get('limit');
    if (current_limit) {
      next.set('limit', current_limit);
    }
    if (keyword.trim()) next.set('keyword', keyword.trim());
    if (status !== '') next.set('status', status);
    if (from_date) next.set('from_date', from_date);
    if (to_date) next.set('to_date', to_date);

    for (const [k, v] of Object.entries(extra_params)) {
      if (v) {
        next.set(k, v);
      }
    }

    start_transition(() => {
      router.push(`${pathname}?${next.toString()}`);
    });
  };

  const handle_reset = () => {
    set_keyword('');
    set_status('');
    set_from_date('');
    set_to_date('');
    on_reset_extra?.();
    start_transition(() => {
      router.push(pathname);
    });
  };

  return (
    <form
      onSubmit={handle_apply}
      className="rounded-xl border border-surface-border bg-surface-card p-4"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-secondary">
            Từ khóa tìm kiếm
          </label>
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => set_keyword(e.target.value)}
              placeholder={placeholder}
              className="w-full rounded-lg border border-surface-border bg-surface py-2 pl-9 pr-3 text-sm text-white placeholder-secondary-muted outline-none focus:border-primary"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-secondary">
            Từ ngày
          </label>
          <div className="relative mt-1">
            <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
            <input
              type="date"
              value={from_date}
              onChange={(e) => set_from_date(e.target.value)}
              className="w-full rounded-lg border border-surface-border bg-surface py-2 pl-9 pr-2 text-sm text-white outline-none focus:border-primary"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-secondary">
            Đến ngày
          </label>
          <div className="relative mt-1">
            <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
            <input
              type="date"
              value={to_date}
              onChange={(e) => set_to_date(e.target.value)}
              className="w-full rounded-lg border border-surface-border bg-surface py-2 pl-9 pr-2 text-sm text-white outline-none focus:border-primary"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-secondary">
            Trạng thái quản lý
          </label>
          <select
            value={status}
            onChange={(e) => set_status(e.target.value)}
            className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="1">Đang hoạt động</option>
            <option value="0">Đã khóa mềm</option>
          </select>
        </div>
      </div>

      {extra_filters && (
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {extra_filters}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2.5 border-t border-surface-border pt-3">
        <button
          type="button"
          disabled={is_pending}
          onClick={handle_reset}
          className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface px-3.5 py-1.5 text-xs font-medium text-secondary transition hover:text-white disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5 shrink-0" />
          <span>Đặt lại bộ lọc</span>
        </button>

        <button
          type="submit"
          disabled={is_pending}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-primary-hover disabled:opacity-60"
        >
          {is_pending ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          ) : (
            <Search className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>Lọc kết quả</span>
        </button>
      </div>
    </form>
  );
}
