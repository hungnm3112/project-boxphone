import { ScriptDesignerClient } from '@/components/scripts/script_designer_client';
import { apiGet } from '@/lib/api';
import type { ApkPackageLookup } from '@/types/automation';
import type { DeviceLookupItem } from '@/types/devices';

export default async function NewScriptPage() {
  const [apk_res, dev_res] = await Promise.all([
    apiGet<ApkPackageLookup[]>('/apk-packages/lookup', {
      tags: ['apk-packages'],
    }),
    apiGet<DeviceLookupItem[]>('/devices/lookup', {
      tags: ['devices'],
    }),
  ]);

  const online_devices = (dev_res.success ? dev_res.data : []).filter(
    (d) => d.connection_status !== 'offline',
  );

  return (
    <ScriptDesignerClient
      initial_script={null}
      apk_lookup={apk_res.success ? apk_res.data : []}
      online_devices={online_devices}
    />
  );
}
