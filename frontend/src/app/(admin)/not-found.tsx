import Link from 'next/link';
import { ArrowLeft, Compass } from 'lucide-react';

export default function AdminNotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl border border-surface-border bg-surface-card p-6 text-center shadow-xl">
        <Compass className="mx-auto h-8 w-8 shrink-0 text-secondary" />
        <h2 className="mt-3 text-base font-semibold text-white">
          Phân hệ chưa tồn tại hoặc đang theo lộ trình phát triển
        </h2>
        <p className="mt-1.5 text-sm text-secondary">
          Vui lòng quay về trang Cấu hình hệ thống hoặc chọn chức năng đã kích hoạt.
        </p>
        <div className="mt-5 flex justify-center">
          <Link
            href="/settings"
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition hover:bg-primary-hover"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Về Cấu hình hệ thống</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
