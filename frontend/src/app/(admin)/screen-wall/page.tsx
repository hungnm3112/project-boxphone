import { ScreenWallClient } from '@/components/screen_wall/screen_wall_client';
import { apiGet } from '@/lib/api';
import type { PaginatedData } from '@/types/api';
import type { SystemSettingItem } from '@/types/auth';
import type { DeviceGroupLookup, DeviceItem } from '@/types/devices';
import type { GridFpsOption } from '@/types/streams';

function normalize_default_fps(raw_fps: number | undefined): GridFpsOption {
  if (raw_fps === 2 || raw_fps === 5) {
    return raw_fps;
  }
  return 3;
}

export default async function ScreenWallPage() {
  const [devices_res, groups_res, settings_res] = await Promise.all([
    apiGet<PaginatedData<DeviceItem>>('/devices', {
      query: { page: '1', limit: '100', status: '1' },
      tags: ['devices'],
    }),
    apiGet<DeviceGroupLookup[]>('/device-groups/lookup', {
      tags: ['device-groups'],
    }),
    apiGet<SystemSettingItem>('/system-settings', {
      tags: ['system-settings'],
    }),
  ]);

  if (!devices_res.success) {
    throw new Error(devices_res.message);
  }

  // Sắp xếp ổn định theo Số ô tăng dần (máy chưa gán ô xuống cuối)
  const sorted_items = [...devices_res.data.items].sort((a, b) => {
    const sa = a.slot_number ?? 9999;
    const sb = b.slot_number ?? 9999;
    if (sa !== sb) return sa - sb;
    return a.name.localeCompare(b.name, 'vi');
  });

  const default_fps = normalize_default_fps(
    settings_res.success ? settings_res.data.grid_fps : 3,
  );
  const default_max_size = settings_res.success
    ? settings_res.data.grid_max_size
    : 320;
  const initial_guard_enabled = settings_res.success
    ? (settings_res.data.livestream_guard_enabled ?? true)
    : true;

  return (
    <ScreenWallClient
      initial_devices={sorted_items}
      groups={groups_res.success ? groups_res.data : []}
      default_fps={default_fps}
      default_max_size={default_max_size}
      initial_guard_enabled={initial_guard_enabled}
    />
  );
}
