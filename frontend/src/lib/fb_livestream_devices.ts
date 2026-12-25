import type { GridColumnDensity } from '@/types/streams';

const FB_LIVESTREAM_SERIALS = new Set([
  'RF8NA0XYGWV', // Máy 01
  'RF8NA01K9EA', // Máy 04
  'RF8N10BW4KV', // Máy 07
  'RF8N71V469D', // Máy 09
  'CE11171B758E7E1503', // Máy 15
  'RF8N21EFE5E', // Máy 31
  '988A164143484C3037', // Máy 32
  'RF8N11ML2ME', // Máy 35
]);

const FB_LIVESTREAM_MACS = new Set([
  '00:E0:9A:1C:67:F8',
  '00:E0:9A:1B:0A:F8',
  '00:E0:9A:1B:BD:96',
  '00:E0:9A:1B:69:22',
  '00:E0:9A:1C:8A:04',
  '00:E0:9A:1D:7F:75',
  '00:E0:9A:1D:6C:25',
  '00:E0:9A:1B:6F:76',
]);

const FB_LIVESTREAM_IPS = new Set([
  '192.168.1.42',
  '192.168.1.82',
  '192.168.1.51',
  '192.168.1.76',
  '192.168.1.50',
  '192.168.1.57',
  '192.168.1.70',
  '192.168.1.83',
]);

export function is_fb_livestream_device(dev: {
  serial: string;
  mac_address: string | null;
  ip_address: string;
}): boolean {
  if (dev.serial && FB_LIVESTREAM_SERIALS.has(dev.serial.trim().toUpperCase())) {
    return true;
  }
  if (
    dev.mac_address &&
    FB_LIVESTREAM_MACS.has(dev.mac_address.trim().toUpperCase())
  ) {
    return true;
  }
  if (dev.ip_address && FB_LIVESTREAM_IPS.has(dev.ip_address.trim())) {
    return true;
  }
  return false;
}

export function normalize_wall_filter_text(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

export function get_wall_grid_columns_class(
  columns: GridColumnDensity,
  has_side_dock = false,
): string {
  if (has_side_dock) {
    if (columns === 6) {
      return 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-4 2xl:grid-cols-5';
    }
    if (columns === 10) {
      return 'grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7';
    }
    return 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6';
  }

  if (columns === 6) {
    return 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6';
  }
  if (columns === 10) {
    return 'grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10';
  }
  return 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8';
}
