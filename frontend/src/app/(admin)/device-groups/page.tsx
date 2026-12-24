import { DeviceGroupsClient } from '@/components/device_groups/device_groups_client';
import { apiGet } from '@/lib/api';
import type { PaginatedData } from '@/types/api';
import type { DeviceGroupItem, DeviceLookupItem } from '@/types/devices';

interface PageSearchParams {
  page?: string;
  limit?: string;
  keyword?: string;
  status?: string;
  from_date?: string;
  to_date?: string;
}

export default async function DeviceGroupsPage({
  searchParams,
}: {
  searchParams: Promise<PageSearchParams>;
}) {
  const sp = await searchParams;

  const [groups_res, lookup_res] = await Promise.all([
    apiGet<PaginatedData<DeviceGroupItem>>('/device-groups', {
      query: {
        page: sp.page ?? '1',
        limit: sp.limit ?? '20',
        keyword: sp.keyword,
        status: sp.status,
        from_date: sp.from_date,
        to_date: sp.to_date,
      },
      tags: ['device-groups'],
    }),
    apiGet<DeviceLookupItem[]>('/devices/lookup', {
      tags: ['devices'],
    }),
  ]);

  if (!groups_res.success) {
    throw new Error(groups_res.message);
  }

  return (
    <DeviceGroupsClient
      paginated_groups={groups_res.data}
      device_lookup={lookup_res.success ? lookup_res.data : []}
    />
  );
}
