import { notFound } from 'next/navigation';
import { ScriptDesignerClient } from '@/components/scripts/script_designer_client';
import { apiGet } from '@/lib/api';
import type { ApkPackageLookup, ScriptDetailItem } from '@/types/automation';
import type { DeviceLookupItem } from '@/types/devices';

export default async function EditScriptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [script_res, apk_res, dev_res] = await Promise.all([
    apiGet<ScriptDetailItem>(`/scripts/${id}`, {
      tags: ['scripts'],
    }),
    apiGet<ApkPackageLookup[]>('/apk-packages/lookup', {
      tags: ['apk-packages'],
    }),
    apiGet<DeviceLookupItem[]>('/devices/lookup', {
      tags: ['devices'],
    }),
  ]);

  if (!script_res.success) {
    if (script_res.statusCode === 404 || script_res.statusCode === 400) {
      notFound();
    }
    throw new Error(script_res.message);
  }

  const online_devices = (dev_res.success ? dev_res.data : []).filter(
    (d) => d.connection_status !== 'offline',
  );

  return (
    <ScriptDesignerClient
      initial_script={script_res.data}
      apk_lookup={apk_res.success ? apk_res.data : []}
      online_devices={online_devices}
    />
  );
}
