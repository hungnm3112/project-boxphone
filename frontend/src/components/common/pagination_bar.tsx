'use client';

import { useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import type { PaginationMeta } from '@/types/api';

export function PaginationBar({ pagination }: { pagination: PaginationMeta }) {
  const router = useRouter();
  const pathname = usePathname();
  const search_params = useSearchParams();
  const [is_pending, start_transition] = useTransition();

  const navigate_to = (next_page: number, next_limit = pagination.limit) => {
    const params = new URLSearchParams(search_params.toString());
    params.set('page', String(next_page));
    params.set('limit', String(next_limit));
    start_transition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  };

  return (
    <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-surface-border bg-surface-card px-4 py-3 sm:flex-row">
      <div className="flex items-center gap-3 text-xs text-secondary">
        <span>
          Tổng cộng <strong className="text-white">{pagination.total}</strong>{' '}
          bản ghi • Trang{' '}
          <strong className="text-white">{pagination.page}</strong> /{' '}
          {pagination.total_pages}
        </span>

        <select
          aria-label="Số dòng mỗi trang"
          disabled={is_pending}
          value={pagination.limit}
          onChange={(e) => navigate_to(1, Number(e.target.value))}
          className="rounded-md border border-surface-border bg-surface px-2 py-1 text-xs text-white outline-none focus:border-primary"
        >
          <option value={10}>10 / trang</option>
          <option value={20}>20 / trang</option>
          <option value={50}>50 / trang</option>
        </select>
      </div>

      <div className="flex items-center gap-2">
        {is_pending && (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
        )}

        <button
          type="button"
          disabled={is_pending || pagination.page <= 1}
          onClick={() => navigate_to(pagination.page - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-surface-border bg-surface px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-primary hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
          <span>Trang trước</span>
        </button>

        <button
          type="button"
          disabled={is_pending || pagination.page >= pagination.total_pages}
          onClick={() => navigate_to(pagination.page + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-surface-border bg-surface px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-primary hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span>Trang sau</span>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        </button>
      </div>
    </div>
  );
}
