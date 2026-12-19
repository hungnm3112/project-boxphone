import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ToastProvider } from '@/components/common/toast_provider';
import './globals.css';

export const metadata: Metadata = {
  title: 'BoxPhone Control & Automation Platform',
  description:
    'Hệ thống quản lý tập trung, truyền phát màn hình thời gian thực & tự động hóa kịch bản dàn 38+ Android BoxPhone',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body className="min-h-screen bg-surface text-slate-100">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
