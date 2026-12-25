import { DevicesClient } from '@/components/devices/devices_client';
import { apiGet } from '@/lib/api';
import type { PaginatedData } from '@/types/api';
import type { SystemSettingItem } from '@/types/auth';
import type {
  DeviceGroupLookup,
  DeviceItem,
  DeviceStatistics,
} from '@/types/devices';

interface DevicesSearchParams {
  page?: string;
  limit?: string;
  keyword?: string;
  status?: string;
  group_id?: string;
  connection_status?: string;
  from_date?: string;
  to_date?: string;
}

export default async function DevicesPage({
  searchParams,
}: {
  searchParams: Promise<DevicesSearchParams>;
}) {
  const sp = await searchParams;

  const [devices_res, stats_res, groups_res, settings_res] = await Promise.all([
    apiGet<PaginatedData<DeviceItem>>('/devices', {
      query: {
        page: sp.page ?? '1',
        limit: sp.limit ?? '20',
        keyword: sp.keyword,
        status: sp.status,
        group_id: sp.group_id,
        connection_status: sp.connection_status,
        from_date: sp.from_date,
        to_date: sp.to_date,
      },
      tags: ['devices'],
    }),
    apiGet<DeviceStatistics>('/devices/statistics', {
      query: { group_id: sp.group_id },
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

  return (
    <DevicesClient
      paginated_devices={devices_res.data}
      stats={
        stats_res.success
          ? stats_res.data
          : { total: 0, online: 0, offline: 0, busy: 0 }
      }
      group_lookup={groups_res.success ? groups_res.data : []}
      guard_enabled={
        settings_res.success
          ? (settings_res.data.livestream_guard_enabled ?? true)
          : true
      }
    />
  );
}
