import { ExecutionJobsClient } from '@/components/execution_jobs/execution_jobs_client';
import { apiGet } from '@/lib/api';
import type { PaginatedData } from '@/types/api';
import type { ExecutionJobSummaryItem } from '@/types/execution';

interface JobsPageSearchParams {
  page?: string;
  limit?: string;
  keyword?: string;
  job_type?: string;
  job_status?: string;
  script_id?: string;
  from_date?: string;
  to_date?: string;
}

export default async function ExecutionJobsPage({
  searchParams,
}: {
  searchParams: Promise<JobsPageSearchParams>;
}) {
  const sp = await searchParams;

  const res = await apiGet<PaginatedData<ExecutionJobSummaryItem>>(
    '/execution-jobs',
    {
      query: {
        page: sp.page ?? '1',
        limit: sp.limit ?? '20',
        keyword: sp.keyword,
        job_type: sp.job_type,
        job_status: sp.job_status,
        script_id: sp.script_id,
        from_date: sp.from_date,
        to_date: sp.to_date,
      },
      tags: ['execution-jobs'],
    },
  );

  if (!res.success) {
    throw new Error(res.message);
  }

  return <ExecutionJobsClient paginated_jobs={res.data} />;
}
