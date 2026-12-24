export type DeviceConnectionStatus = 'online' | 'offline' | 'busy';

export interface DeviceStatistics {
  total: number;
  online: number;
  offline: number;
  busy: number;
}

export interface DeviceGroupLookup {
  _id: string;
  name: string;
  color: string;
  description: string | null;
}

export interface DeviceGroupItem extends DeviceGroupLookup {
  status: number;
  device_count: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDeviceGroupPayload {
  name: string;
  color: string;
  description: string | null;
}

export type UpdateDeviceGroupPayload = Partial<CreateDeviceGroupPayload>;

export interface DeviceLookupItem {
  _id: string;
  serial: string;
  slot_number: number | null;
  name: string;
  ip_address: string;
  model: string | null;
  screen_width: number;
  screen_height: number;
  connection_status: DeviceConnectionStatus;
  group_id: string | null;
}

export interface DeviceItem {
  _id: string;
  serial: string;
  mac_address: string | null;
  slot_number: number | null;
  name: string;
  ip_address: string;
  adb_port: number;
  model: string | null;
  android_version: string | null;
  sdk_int: number;
  cpu_abi: string | null;
  is_rooted: boolean;
  screen_width: number;
  screen_height: number;
  screen_density: number;
  battery_level: number;
  group_id: string | null;
  group: {
    _id: string;
    name: string;
    color: string;
  } | null;
  connection_status: DeviceConnectionStatus;
  current_job_id: string | null;
  last_seen_at: string | null;
  note: string | null;
  status: number;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateDevicePayload {
  slot_number: number | null;
  name: string;
  group_id: string | null;
  note: string | null;
}

export interface LanScanPayload {
  lan_subnet?: string;
  adb_port?: number;
}

export interface LanScanSummary {
  lan_subnet: string;
  scanned_ips: number;
  skipped_blacklisted: number;
  online_found: number;
  newly_added: number;
  matched_updated: number;
  offline_count: number;
}
