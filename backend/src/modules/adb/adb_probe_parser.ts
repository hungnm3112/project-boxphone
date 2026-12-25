import { Socket } from 'net';
import { normalize_mac_address } from './adb_blacklist_guard';

export interface DiscoveredAdbDevice {
  serial: string;
  mac_address: string | null;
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
}

export const DEVICE_PROBE_COMMAND =
  'echo SERIAL=$(getprop ro.boot.serialno); echo SERIAL_FB=$(getprop ro.serialno); echo MODEL=$(getprop ro.product.model); echo ANDROID=$(getprop ro.build.version.release); echo SDK=$(getprop ro.build.version.sdk); echo ABI=$(getprop ro.product.cpu.abi); echo MAC=$(cat /sys/class/net/eth0/address 2>/dev/null); wm size; wm density; which su 2>/dev/null; dumpsys battery | grep level';

export function check_tcp_port_open(
  ip: string,
  port: number,
  timeout_ms = 1100,
): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = new Socket();
    let done = false;
    const finish = (open: boolean) => {
      if (!done) {
        done = true;
        sock.destroy();
        resolve(open);
      }
    };
    sock.setTimeout(timeout_ms);
    sock.on('connect', () => finish(true));
    sock.on('timeout', () => finish(false));
    sock.on('error', () => finish(false));
    sock.connect(port, ip);
  });
}

export function parse_probe_output(
  raw: string,
  ip_address: string,
  adb_port: number,
  arp_mac: string | null,
): DiscoveredAdbDevice | null {
  const get_val = (key: string): string | null => {
    const reg = new RegExp(`^${key}=(.*)$`, 'm');
    const m = reg.exec(raw);
    return m && m[1].trim().length > 0 ? m[1].trim() : null;
  };

  const serial = get_val('SERIAL') ?? get_val('SERIAL_FB');
  if (!serial) {
    return null;
  }

  const override_size = /Override size:\s*(\d+)x(\d+)/.exec(raw);
  const physical_size = /Physical size:\s*(\d+)x(\d+)/.exec(raw);
  const size_match = override_size ?? physical_size;

  const density_match = /(?:Override|Physical) density:\s*(\d+)/.exec(raw);
  const battery_match = /level:\s*(\d+)/.exec(raw);
  const shell_mac = normalize_mac_address(get_val('MAC'));

  return {
    serial,
    mac_address: shell_mac ?? arp_mac,
    ip_address,
    adb_port,
    model: get_val('MODEL'),
    android_version: get_val('ANDROID'),
    sdk_int: Number(get_val('SDK') ?? '0') || 0,
    cpu_abi: get_val('ABI'),
    is_rooted: raw.includes('/su'),
    screen_width: size_match ? Number(size_match[1]) : 1080,
    screen_height: size_match ? Number(size_match[2]) : 2220,
    screen_density: density_match ? Number(density_match[1]) : 420,
    battery_level: battery_match
      ? Math.min(100, Math.max(0, Number(battery_match[1])))
      : 100,
  };
}

export interface ParsedTransportLine {
  transport_serial: string;
  ip_address: string;
  adb_port: number;
  state: string;
  model_hint: string | null;
}

export function parse_adb_devices_lines(raw_list: string): ParsedTransportLine[] {
  const results: ParsedTransportLine[] = [];
  for (const line of raw_list.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = /^(\d+\.\d+\.\d+\.\d+):(\d+)\s+(\S+)(.*)$/.exec(trimmed);
    if (!match) continue;
    const ip_address = match[1];
    const adb_port = Number(match[2]);
    const model_match = /model:(\S+)/.exec(match[4] ?? '');
    results.push({
      transport_serial: `${ip_address}:${adb_port}`,
      ip_address,
      adb_port,
      state: match[3],
      model_hint: model_match ? model_match[1].replace(/_/g, '-') : null,
    });
  }
  return results;
}
