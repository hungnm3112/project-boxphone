'use client';

import { AlertTriangle, RotateCcw } from 'lucide-react';

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl border border-surface-border bg-surface-card p-6 text-center shadow-xl">
        <AlertTriangle className="mx-auto h-8 w-8 shrink-0 text-danger" />
        <h2 className="mt-3 text-base font-semibold text-white">
          Không thể tải dữ liệu màn hình
        </h2>
        <p className="mt-1.5 text-sm text-secondary">
          {error.message || 'Kết nối tới máy chủ Backend bị gián đoạn.'}
        </p>
        <div className="mt-5 flex justify-center">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition hover:bg-primary-hover"
          >
            <RotateCcw className="h-4 w-4 shrink-0" />
            <span>Thử lại</span>
          </button>
        </div>
      </div>
    </div>
  );
}
