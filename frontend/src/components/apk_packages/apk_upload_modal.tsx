'use client';

import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { FileArchive, Loader2, Save, Upload, X } from 'lucide-react';
import { use_toast } from '@/components/common/toast_provider';
import { update_apk_package_action } from '@/lib/actions/apk_packages_actions';
import {
  type ApkPackageItem,
  format_bytes_mb,
  MAX_APK_UPLOAD_BYTES,
} from '@/types/automation';

function upload_apk_with_progress(
  form_data: FormData,
  on_progress: (pct: number) => void,
): Promise<{ ok: boolean; message: string }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/apk-packages/upload');

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        on_progress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText) as {
          error?: { message?: string };
        };
        if (xhr.status >= 200 && xhr.status < 300) {
          on_progress(100);
          resolve({ ok: true, message: 'Đã tải lên gói ứng dụng APK thành công' });
          return;
        }
        resolve({
          ok: false,
          message: parsed?.error?.message ?? 'Tải lên tệp .apk thất bại',
        });
      } catch {
        resolve({ ok: false, message: 'Phản hồi từ máy chủ không hợp lệ' });
      }
    };

    xhr.onerror = () =>
      resolve({ ok: false, message: 'Mất kết nối mạng LAN khi tải lên tệp .apk' });

    xhr.send(form_data);
  });
}

export function ApkUploadModal({
  is_open,
  editing_apk,
  on_close,
}: {
  is_open: boolean;
  editing_apk: ApkPackageItem | null;
  on_close: () => void;
}) {
  const router = useRouter();
  const { show_success, show_error } = use_toast();

  const [name, set_name] = useState('');
  const [package_name, set_package_name] = useState('');
  const [version_name, set_version_name] = useState('');
  const [description, set_description] = useState('');
  const [apk_file, set_apk_file] = useState<File | null>(null);
  const [upload_pct, set_upload_pct] = useState(0);
  const [is_submitting, set_is_submitting] = useState(false);

  useEffect(() => {
    if (editing_apk) {
      set_name(editing_apk.name);
      set_package_name(editing_apk.package_name);
      set_version_name(editing_apk.version_name);
      set_description(editing_apk.description ?? '');
    } else {
      set_name('');
      set_package_name('');
      set_version_name('1.0.0');
      set_description('');
    }
    set_apk_file(null);
    set_upload_pct(0);
  }, [editing_apk, is_open]);

  if (!is_open) return null;

  const handle_file_change = (evt: ChangeEvent<HTMLInputElement>) => {
    const picked = evt.target.files?.[0] ?? null;
    if (!picked) return;
    if (!picked.name.toLowerCase().endsWith('.apk')) {
      show_error('Chỉ cho phép chọn tệp cài đặt có đuôi .apk');
      evt.target.value = '';
      return;
    }
    if (picked.size > MAX_APK_UPLOAD_BYTES) {
      show_error('Kích thước tệp .apk vượt quá giới hạn tối đa 300MB');
      evt.target.value = '';
      return;
    }
    set_apk_file(picked);
    if (!name.trim()) {
      set_name(picked.name.replace(/\.apk$/i, ''));
    }
  };

  const handle_submit = async (evt: FormEvent) => {
    evt.preventDefault();
    if (is_submitting) return;

    if (!editing_apk && !apk_file) {
      show_error('Vui lòng chọn tệp .apk cần tải lên kho lưu trữ');
      return;
    }

    set_is_submitting(true);
    set_upload_pct(0);

    try {
      if (editing_apk) {
        const res = await update_apk_package_action(editing_apk._id, {
          name: name.trim(),
          package_name: package_name.trim(),
          version_name: version_name.trim(),
          description: description.trim() || null,
        });
        if (!res.success) {
          show_error(res.message);
          return;
        }
        show_success(`Đã cập nhật thông tin gói '${res.data.name}'`);
      } else if (apk_file) {
        const fd = new FormData();
        fd.append('file', apk_file);
        fd.append('name', name.trim());
        fd.append('package_name', package_name.trim());
        fd.append('version_name', version_name.trim());
        if (description.trim()) fd.append('description', description.trim());

        const res = await upload_apk_with_progress(fd, set_upload_pct);
        if (!res.ok) {
          show_error(res.message);
          return;
        }
        show_success(res.message);
      }
      router.refresh();
      on_close();
    } finally {
      set_is_submitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="w-full max-w-lg rounded-xl border border-surface-border bg-surface-card p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-surface-border pb-3">
          <h3 className="text-base font-semibold text-white">
            {editing_apk ? 'Cập nhật thông tin Gói APK' : 'Tải lên Gói ứng dụng APK mới'}
          </h3>
          <button
            type="button"
            disabled={is_submitting}
            onClick={on_close}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-secondary hover:bg-surface hover:text-white"
          >
            <X className="h-4 w-4 shrink-0" />
            <span>Đóng</span>
          </button>
        </div>

        <form onSubmit={handle_submit} className="mt-4 space-y-3.5">
          {!editing_apk && (
            <div>
              <label className="block text-xs font-medium text-slate-200">
                Tệp cài đặt Android (.apk, tối đa 300MB) *
              </label>
              <label className="mt-1 flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-dashed border-primary/50 bg-surface px-3.5 py-3 text-xs transition hover:border-primary">
                <span className="flex min-w-0 items-center gap-2 text-slate-200">
                  <FileArchive className="h-4 w-4 shrink-0 text-primary" />
                  <span className="truncate text-ellipsis">
                    {apk_file
                      ? `${apk_file.name} (${format_bytes_mb(apk_file.size)})`
                      : 'Nhấp để chọn tệp .apk từ máy tính...'}
                  </span>
                </span>
                <span className="shrink-0 rounded bg-primary/20 px-2 py-1 font-semibold text-indigo-200">
                  Chọn tệp
                </span>
                <input
                  type="file"
                  accept=".apk"
                  onChange={handle_file_change}
                  className="hidden"
                />
              </label>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-200">Tên hiển thị ứng dụng *</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={150}
              value={name}
              onChange={(e) => set_name(e.target.value)}
              placeholder="Ví dụ: TikTok Quốc tế 35.1"
              className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-200">Android Package Name *</label>
              <input
                type="text"
                required
                maxLength={180}
                value={package_name}
                onChange={(e) => set_package_name(e.target.value)}
                placeholder="com.ss.android.ugc.trill"
                className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 font-mono text-xs text-emerald-300 outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-200">Phiên bản *</label>
              <input
                type="text"
                required
                maxLength={60}
                value={version_name}
                onChange={(e) => set_version_name(e.target.value)}
                placeholder="35.1.4"
                className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none focus:border-primary"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-200">Ghi chú bản cài đặt</label>
            <textarea
              rows={2}
              maxLength={500}
              value={description}
              onChange={(e) => set_description(e.target.value)}
              placeholder="Ghi chú kiến trúc arm64-v8a hoặc lưu ý cấu hình..."
              className="mt-1 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-xs text-white outline-none focus:border-primary"
            />
          </div>

          {is_submitting && !editing_apk && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-emerald-300">
                <span>Đang truyền tệp .apk lên máy chủ LAN...</span>
                <strong>{upload_pct}%</strong>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
                <div
                  className="h-full bg-emerald-500 transition-all"
                  style={{ width: `${upload_pct}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-surface-border pt-4">
            <button
              type="button"
              disabled={is_submitting}
              onClick={on_close}
              className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface px-3.5 py-2 text-xs font-medium text-slate-200 hover:text-white disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5 shrink-0" />
              <span>Hủy bỏ</span>
            </button>
            <button
              type="submit"
              disabled={is_submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
            >
              {is_submitting ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              ) : editing_apk ? (
                <Save className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Upload className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{editing_apk ? 'Lưu cập nhật' : 'Tải lên Kho APK'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
