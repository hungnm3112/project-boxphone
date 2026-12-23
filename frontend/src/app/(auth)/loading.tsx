import { Loader2 } from 'lucide-react';

export default function AuthLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface p-6">
      <div className="flex items-center gap-3 text-sm font-medium text-secondary">
        <Loader2 className="h-5 w-5 shrink-0 animate-spin text-primary" />
        <span>Đang tải cổng xác thực...</span>
      </div>
    </div>
  );
}
