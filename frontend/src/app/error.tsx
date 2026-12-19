'use client';

import { AlertTriangle, RotateCcw } from 'lucide-react';

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface p-6">
      <div className="w-full max-w-md rounded-xl border border-surface-border bg-surface-card p-6 text-center shadow-xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger-muted text-danger">
          <AlertTriangle className="h-6 w-6 shrink-0" />
        </div>
        <h2 className="mt-4 text-lg font-semibold text-white">
          Đã xảy ra sự cố khi tải trang
        </h2>
        <p className="mt-2 text-sm text-secondary">
          {error.message || 'Không thể xử lý yêu cầu lúc này, vui lòng thử lại.'}
        </p>
        <div className="mt-6 flex justify-center">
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
