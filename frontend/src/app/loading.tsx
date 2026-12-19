import { Loader2 } from 'lucide-react';

export default function RootLoading() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-surface p-6">
      <Loader2 className="h-8 w-8 shrink-0 animate-spin text-primary" />
      <p className="text-sm font-medium text-secondary">
        Đang tải dữ liệu hệ thống BoxPhone...
      </p>
    </div>
  );
}
