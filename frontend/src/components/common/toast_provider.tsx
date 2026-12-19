'use client';

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import { cn } from '@/lib/cn';

export type ToastVariant = 'success' | 'error';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  message: string;
}

interface ToastContextValue {
  show_success: (message: string) => void;
  show_error: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const SUCCESS_AUTO_HIDE_MS = 3000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, set_toasts] = useState<ToastItem[]>([]);

  const dismiss_toast = useCallback((toast_id: string) => {
    set_toasts((prev) => prev.filter((item) => item.id !== toast_id));
  }, []);

  const show_success = useCallback(
    (message: string) => {
      const toast_id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      set_toasts((prev) => [...prev, { id: toast_id, variant: 'success', message }]);
      // Toast xanh tự động ẩn sau 3 giây theo quy chuẩn UI/UX
      window.setTimeout(() => {
        dismiss_toast(toast_id);
      }, SUCCESS_AUTO_HIDE_MS);
    },
    [dismiss_toast],
  );

  const show_error = useCallback((message: string) => {
    const toast_id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    set_toasts((prev) => [...prev, { id: toast_id, variant: 'error', message }]);
  }, []);

  return (
    <ToastContext.Provider value={{ show_success, show_error }}>
      {children}
      <div
        aria-live="polite"
        className="fixed right-4 top-4 z-50 flex w-full max-w-sm flex-col gap-2 pointer-events-none"
      >
        {toasts.map((toast) => {
          const is_success = toast.variant === 'success';
          return (
            <div
              key={toast.id}
              className={cn(
                'pointer-events-auto flex items-start gap-3 rounded-lg border px-4 py-3 shadow-lg transition-all',
                is_success
                  ? 'border-success bg-success-muted text-white'
                  : 'border-danger bg-danger-muted text-white',
              )}
            >
              {is_success ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
              ) : (
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
              )}
              <p className="grow text-sm font-medium leading-relaxed">
                {toast.message}
              </p>
              {!is_success && (
                <button
                  type="button"
                  onClick={() => dismiss_toast(toast.id)}
                  className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-white/90 hover:bg-white/10"
                >
                  <X className="h-4 w-4 shrink-0" />
                  <span>Đóng</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function use_toast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('use_toast must be used inside ToastProvider');
  }
  return ctx;
}
