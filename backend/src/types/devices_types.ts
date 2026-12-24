import { DeviceConnectionStatus } from '../modules/devices/schemas/device_schema';

export interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface PaginatedList<T> {
  items: T[];
  pagination: PaginationInfo;
}

export interface DeviceGroupLookupItem {
  _id: unknown;
  name: string;
  color: string;
  description: string | null;
}

export interface DeviceGroupItem extends DeviceGroupLookupItem {
  status: number;
  device_count?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface DeviceGroupDetail extends DeviceGroupItem {
  devices: Record<string, unknown>[];
}

export interface DeviceStatisticsResponse {
  total: number;
  online: number;
  offline: number;
  busy: number;
}

export interface DeviceLookupItem {
  _id: unknown;
  serial: string;
  slot_number: number | null;
  name: string;
  ip_address: string;
  model: string | null;
  screen_width: number;
  screen_height: number;
  connection_status: DeviceConnectionStatus;
  group_id: unknown;
}

export interface StatusUpdateResult {
  _id: unknown;
  status: number;
}

export interface DeleteActionResult {
  _id: string;
  message: string;
}
