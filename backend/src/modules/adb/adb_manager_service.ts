import { Injectable } from '@nestjs/common';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { parse_lan_subnet_range } from '../system_settings/dto/create-system-setting.dto';
import {
  AdbBlacklistGuard,
  normalize_mac_address,
} from './adb_blacklist_guard';
import {
  check_tcp_port_open,
  DEVICE_PROBE_COMMAND,
  DiscoveredAdbDevice,
  parse_probe_output,
} from './adb_probe_parser';
import { AdbSmartSocketClient } from './adb_smart_socket_client';

const exec_file_async = promisify(execFile);
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

export type { DiscoveredAdbDevice };

export interface LanScanHardwareReport {
  scanned_ips: number;
  skipped_blacklisted: number;
  devices: DiscoveredAdbDevice[];
}

@Injectable()
export class AdbManagerService {
  private readonly transport_port_cache = new Map<
    string,
    { server_port: number; expires_at: number }
  >();

  constructor(
    private readonly blacklist_guard: AdbBlacklistGuard,
    private readonly smart_socket: AdbSmartSocketClient,
  ) {}

  /**
   * Read OS ARP cache passively (0 network packets) to map IPv4 -> MAC OTG (`00:E0:9A:...`).
   */
  async read_local_arp_table(): Promise<Map<string, string>> {
    const arp_map = new Map<string, string>();
    try {
      const { stdout } = await exec_file_async('arp', ['-a'], {
        timeout: 2500,
      });
      for (const line of stdout.split(/\r?\n/)) {
        const m = /(\d+\.\d+\.\d+\.\d+)\s+([0-9a-fA-F:-]{17})/.exec(line);
        if (m) {
          const norm_mac = normalize_mac_address(m[2]);
          if (norm_mac) {
            arp_map.set(m[1], norm_mac);
          }
        }
      }
    } catch {
      // Nếu lệnh arp không khả dụng, hệ thống vẫn lọc chặt theo IP & Serial
    }
    return arp_map;
  }

  /**
   * Scan LAN subnet for `:5555` BoxPhone devices while strictly skipping all Blacklisted IPs/MACs/Serials.
   */
  async scan_lan_devices(
    lan_subnet: string,
    adb_port: number,
  ): Promise<LanScanHardwareReport> {
    const parsed_range = parse_lan_subnet_range(lan_subnet);
    if (!parsed_range) {
      return { scanned_ips: 0, skipped_blacklisted: 0, devices: [] };
    }

    const [arp_map, existing_transports] = await Promise.all([
      this.read_local_arp_table(),
      this.smart_socket.list_connected_transports(),
    ]);

    const allowed_ips: string[] = [];
    let skipped_blacklisted = 0;
    const total_ips = parsed_range.end_host - parsed_range.start_host + 1;

    for (let h = parsed_range.start_host; h <= parsed_range.end_host; h++) {
      const ip = `${parsed_range.prefix}.${h}`;
      const arp_mac = arp_map.get(ip) ?? null;

      // Chốt chặn Tầng 1: Bỏ qua hoàn toàn không chạm TCP vào 8 máy Livestream
      if (this.blacklist_guard.is_ip_or_mac_blacklisted(ip, arp_mac)) {
        skipped_blacklisted++;
        continue;
      }
      allowed_ips.push(ip);
    }

    const discovered: DiscoveredAdbDevice[] = [];
    const batch_size = 32;

    for (let i = 0; i < allowed_ips.length; i += batch_size) {
      const slice = allowed_ips.slice(i, i + batch_size);
      const batch_results = await Promise.all(
        slice.map((ip) => {
          const entry = existing_transports.get(`${ip}:${adb_port}`);
          return this.inspect_single_allowed_ip(
            ip,
            adb_port,
            arp_map.get(ip) ?? null,
            entry?.adb_server_port ?? null,
            entry?.state ?? null,
          );
        }),
      );

      for (const item of batch_results) {
        if (item) {
          discovered.push(item);
        }
      }
    }

    return { scanned_ips: total_ips, skipped_blacklisted, devices: discovered };
  }

  private async inspect_single_allowed_ip(
    ip: string,
    adb_port: number,
    arp_mac: string | null,
    known_server_port: number | null,
    known_state: string | null,
  ): Promise<DiscoveredAdbDevice | null> {
    const transport_serial = `${ip}:${adb_port}`;
    let target_server_port =
      known_server_port ?? this.smart_socket.get_primary_server_port();

    if (known_state !== 'device') {
      const is_open = await check_tcp_port_open(ip, adb_port, 1100);
      if (!is_open) {
        return null;
      }
      target_server_port = this.smart_socket.get_primary_server_port();
      await this.smart_socket.send_host_command(
        target_server_port,
        `host:connect:${transport_serial}`,
        2000,
      );
    }

    const shell_out = await this.smart_socket.exec_device_shell(
      target_server_port,
      transport_serial,
      DEVICE_PROBE_COMMAND,
      3000,
    );
    if (!shell_out) {
      return null;
    }

    const parsed = parse_probe_output(shell_out, ip, adb_port, arp_mac);
    if (!parsed || this.blacklist_guard.is_device_blacklisted(parsed)) {
      return null;
    }
    return parsed;
  }

  async check_device_online(params: {
    serial: string;
    mac_address: string | null;
    ip_address: string;
    adb_port: number;
  }): Promise<{ is_online: boolean; battery_level?: number }> {
    if (this.blacklist_guard.is_device_blacklisted(params)) {
      return { is_online: false };
    }

    const transport_key = `${params.ip_address}:${params.adb_port}`;
    const transports = await this.smart_socket.list_connected_transports();
    const entry = transports.get(transport_key);

    if (entry && entry.state === 'device') {
      const out = await this.smart_socket.exec_device_shell(
        entry.adb_server_port,
        transport_key,
        'dumpsys battery | grep level',
        2000,
      );
      const match = out ? /level:\s*(\d+)/.exec(out) : null;
      return {
        is_online: true,
        battery_level: match ? Number(match[1]) : undefined,
      };
    }

    const is_tcp_open = await check_tcp_port_open(
      params.ip_address,
      params.adb_port,
      1000,
    );
    if (!is_tcp_open) {
      return { is_online: false };
    }

    const conn_res = await this.smart_socket.send_host_command(
      this.smart_socket.get_primary_server_port(),
      `host:connect:${transport_key}`,
      2000,
    );
    return {
      is_online: Boolean(
        conn_res && conn_res.toLowerCase().includes('connected'),
      ),
    };
  }

  /**
   * Capture a single lossless raw PNG buffer from a device via `exec:screencap -p`.
   * Chặn tuyệt đối 3 tầng nếu thiết bị nằm trong Blacklist bảo vệ Livestream.
   */
  async capture_device_png_frame(params: {
    serial: string;
    mac_address: string | null;
    ip_address: string;
    adb_port: number;
  }): Promise<Buffer | null> {
    if (this.blacklist_guard.is_device_blacklisted(params)) {
      return null;
    }

    const transport_key = `${params.ip_address}:${params.adb_port}`;
    const server_port = await this.resolve_transport_server_port(
      params.ip_address,
      params.adb_port,
    );
    if (!server_port) {
      return null;
    }

    const raw_buf = await this.smart_socket.exec_device_binary(
      server_port,
      transport_key,
      'screencap -p',
      3500,
    );
    if (
      !raw_buf ||
      raw_buf.length <= PNG_SIGNATURE.length ||
      !raw_buf.subarray(0, 8).equals(PNG_SIGNATURE)
    ) {
      this.transport_port_cache.delete(transport_key);
      return null;
    }

    return raw_buf;
  }

  private async resolve_transport_server_port(
    ip_address: string,
    adb_port: number,
  ): Promise<number | null> {
    const transport_key = `${ip_address}:${adb_port}`;
    const cached = this.transport_port_cache.get(transport_key);
    if (cached && Date.now() < cached.expires_at) {
      return cached.server_port;
    }

    const transports = await this.smart_socket.list_connected_transports();
    const existing = transports.get(transport_key);
    if (existing && existing.state === 'device') {
      this.transport_port_cache.set(transport_key, {
        server_port: existing.adb_server_port,
        expires_at: Date.now() + 15_000,
      });
      return existing.adb_server_port;
    }

    const is_open = await check_tcp_port_open(ip_address, adb_port, 900);
    if (!is_open) {
      return null;
    }

    const primary_port = this.smart_socket.get_primary_server_port();
    const conn = await this.smart_socket.send_host_command(
      primary_port,
      `host:connect:${transport_key}`,
      1800,
    );
    if (!conn || !conn.toLowerCase().includes('connected')) {
      return null;
    }

    this.transport_port_cache.set(transport_key, {
      server_port: primary_port,
      expires_at: Date.now() + 15_000,
    });
    return primary_port;
  }
}
