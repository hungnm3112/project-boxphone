import { Loader2 } from 'lucide-react';

export default function AdminLoading() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
      <Loader2 className="h-7 w-7 shrink-0 animate-spin text-primary" />
      <p className="text-sm font-medium text-secondary">
        Đang tải dữ liệu phân hệ quản trị...
      </p>
    </div>
  );
}
