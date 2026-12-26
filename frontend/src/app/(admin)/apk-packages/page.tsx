import { ApkPackagesClient } from '@/components/apk_packages/apk_packages_client';
import { apiGet } from '@/lib/api';
import type { PaginatedData } from '@/types/api';
import type { ApkPackageItem } from '@/types/automation';

interface ApkPageSearchParams {
  page?: string;
  limit?: string;
  keyword?: string;
  status?: string;
  from_date?: string;
  to_date?: string;
}

export default async function ApkPackagesPage({
  searchParams,
}: {
  searchParams: Promise<ApkPageSearchParams>;
}) {
  const sp = await searchParams;

  const res = await apiGet<PaginatedData<ApkPackageItem>>('/apk-packages', {
    query: {
      page: sp.page ?? '1',
      limit: sp.limit ?? '20',
      keyword: sp.keyword,
      status: sp.status,
      from_date: sp.from_date,
      to_date: sp.to_date,
    },
    tags: ['apk-packages'],
  });

  if (!res.success) {
    throw new Error(res.message);
  }

  return <ApkPackagesClient paginated_apks={res.data} />;
}
