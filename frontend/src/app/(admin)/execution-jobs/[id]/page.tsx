import { notFound } from 'next/navigation';
import { ExecutionJobDetailClient } from '@/components/execution_jobs/execution_job_detail_client';
import { apiGet } from '@/lib/api';
import type { ExecutionJobDetailItem } from '@/types/execution';

export default async function ExecutionJobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const res = await apiGet<ExecutionJobDetailItem>(`/execution-jobs/${id}`, {
    tags: ['execution-jobs'],
  });

  if (!res.success) {
    if (res.statusCode === 404 || res.statusCode === 400) {
      notFound();
    }
    throw new Error(res.message);
  }

  return <ExecutionJobDetailClient initial_job={res.data} />;
}
