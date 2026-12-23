import { Settings } from 'lucide-react';
import { SystemSettingsForm } from '@/components/settings/system_settings_form';
import { apiGet } from '@/lib/api';
import type { SystemSettingItem } from '@/types/auth';

export default async function SystemSettingsPage() {
  const settings_res = await apiGet<SystemSettingItem>('/system-settings', {
    tags: ['system-settings'],
  });

  if (!settings_res.success) {
    throw new Error(settings_res.message);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <div className="flex items-center gap-2.5">
          <Settings className="h-6 w-6 shrink-0 text-primary" />
          <h1 className="text-xl font-bold text-white sm:text-2xl">
            Cấu hình Tham số Hệ thống
          </h1>
        </div>
        <p className="mt-1 text-sm text-secondary">
          Quản lý tập trung dải mạng LAN quét cổng ADB :5555, chu kỳ Watchdog và
          thông số truyền phát luồng màn hình cho toàn bộ dàn BoxPhone.
        </p>
      </div>

      <SystemSettingsForm initial_data={settings_res.data} />
    </div>
  );
}
