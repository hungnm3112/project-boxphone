import Link from 'next/link';
import { ArrowLeft, SearchX } from 'lucide-react';

export default function AuthNotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface p-6">
      <div className="w-full max-w-md rounded-xl border border-surface-border bg-surface-card p-6 text-center shadow-xl">
        <SearchX className="mx-auto h-8 w-8 shrink-0 text-secondary" />
        <h2 className="mt-3 text-base font-semibold text-white">
          Không tìm thấy trang xác thực
        </h2>
        <div className="mt-5 flex justify-center">
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition hover:bg-primary-hover"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Về trang đăng nhập</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
