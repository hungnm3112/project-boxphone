import { ScriptsListClient } from '@/components/scripts/scripts_list_client';
import { apiGet } from '@/lib/api';
import type { PaginatedData } from '@/types/api';
import type { ScriptSummaryItem } from '@/types/automation';

interface ScriptsPageSearchParams {
  page?: string;
  limit?: string;
  keyword?: string;
  status?: string;
  from_date?: string;
  to_date?: string;
}

export default async function ScriptsPage({
  searchParams,
}: {
  searchParams: Promise<ScriptsPageSearchParams>;
}) {
  const sp = await searchParams;

  const res = await apiGet<PaginatedData<ScriptSummaryItem>>('/scripts', {
    query: {
      page: sp.page ?? '1',
      limit: sp.limit ?? '20',
      keyword: sp.keyword,
      status: sp.status,
      from_date: sp.from_date,
      to_date: sp.to_date,
    },
    tags: ['scripts'],
  });

  if (!res.success) {
    throw new Error(res.message);
  }

  return <ScriptsListClient paginated_scripts={res.data} />;
}
