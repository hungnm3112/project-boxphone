import Link from 'next/link';
import { ArrowLeft, SearchX } from 'lucide-react';

export default function RootNotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface p-6">
      <div className="w-full max-w-md rounded-xl border border-surface-border bg-surface-card p-6 text-center shadow-xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-surface text-secondary">
          <SearchX className="h-6 w-6 shrink-0" />
        </div>
        <h2 className="mt-4 text-lg font-semibold text-white">
          Không tìm thấy trang yêu cầu (404)
        </h2>
        <p className="mt-2 text-sm text-secondary">
          Đường dẫn bạn truy cập không tồn tại hoặc đã được thay đổi.
        </p>
        <div className="mt-6 flex justify-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition hover:bg-primary-hover"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Quay lại trang chính</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
