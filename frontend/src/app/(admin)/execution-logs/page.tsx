import { ExecutionLogsClient } from '@/components/execution_logs/execution_logs_client';
import { apiGet } from '@/lib/api';
import type { PaginatedData } from '@/types/api';
import type { DeviceLookupItem } from '@/types/devices';
import type { ExecutionLogItem, ScriptLookupOption } from '@/types/execution';

interface LogsPageSearchParams {
  page?: string;
  limit?: string;
  job_id?: string;
  device_id?: string;
  script_id?: string;
  log_status?: string;
  keyword?: string;
  from_date?: string;
  to_date?: string;
}

export default async function ExecutionLogsPage({
  searchParams,
}: {
  searchParams: Promise<LogsPageSearchParams>;
}) {
  const sp = await searchParams;

  const [logs_res, devices_res, scripts_res] = await Promise.all([
    apiGet<PaginatedData<ExecutionLogItem>>('/execution-logs', {
      query: {
        page: sp.page ?? '1',
        limit: sp.limit ?? '50',
        job_id: sp.job_id,
        device_id: sp.device_id,
        script_id: sp.script_id,
        log_status: sp.log_status,
        keyword: sp.keyword,
        from_date: sp.from_date,
        to_date: sp.to_date,
      },
      tags: ['execution-logs'],
    }),
    apiGet<DeviceLookupItem[]>('/devices/lookup', { tags: ['devices'] }),
    apiGet<ScriptLookupOption[]>('/scripts/lookup', { tags: ['scripts'] }),
  ]);

  if (!logs_res.success) {
    throw new Error(logs_res.message);
  }

  return (
    <ExecutionLogsClient
      paginated_logs={logs_res.data}
      device_lookup={devices_res.success ? devices_res.data : []}
      script_lookup={scripts_res.success ? scripts_res.data : []}
    />
  );
}
