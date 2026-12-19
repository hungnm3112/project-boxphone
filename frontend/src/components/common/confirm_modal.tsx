'use client';

import { AlertTriangle, Check, Loader2, X } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface ConfirmModalProps {
  is_open: boolean;
  title: string;
  description: string;
  confirm_label?: string;
  cancel_label?: string;
  is_danger?: boolean;
  is_loading?: boolean;
  on_confirm: () => void;
  on_cancel: () => void;
}

export function ConfirmModal({
  is_open,
  title,
  description,
  confirm_label = 'Xác nhận',
  cancel_label = 'Hủy bỏ',
  is_danger = true,
  is_loading = false,
  on_confirm,
  on_cancel,
}: ConfirmModalProps) {
  if (!is_open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-surface-border bg-surface-card p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
              is_danger ? 'bg-danger-muted text-danger' : 'bg-primary/20 text-primary',
            )}
          >
            <AlertTriangle className="h-5 w-5 shrink-0" />
          </div>
          <div className="grow">
            <h3 className="text-base font-semibold text-white">{title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-secondary">
              {description}
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={is_loading}
            onClick={on_cancel}
            className="inline-flex items-center gap-2 rounded-lg border border-surface-border bg-surface px-4 py-2 text-sm font-medium text-secondary transition hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="h-4 w-4 shrink-0" />
            <span>{cancel_label}</span>
          </button>

          <button
            type="button"
            disabled={is_loading}
            onClick={on_confirm}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white transition disabled:cursor-not-allowed disabled:opacity-60',
              is_danger
                ? 'bg-danger hover:bg-danger-hover'
                : 'bg-primary hover:bg-primary-hover',
            )}
          >
            {is_loading ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <Check className="h-4 w-4 shrink-0" />
            )}
            <span>{confirm_label}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
