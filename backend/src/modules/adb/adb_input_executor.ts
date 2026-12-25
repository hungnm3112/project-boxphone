import { Injectable } from '@nestjs/common';
import { AdbBlacklistGuard } from './adb_blacklist_guard';
import { check_tcp_port_open } from './adb_probe_parser';
import { AdbSmartSocketClient } from './adb_smart_socket_client';

export interface AdbTargetDeviceIdentity {
  serial: string;
  mac_address: string | null;
  ip_address: string;
  adb_port: number;
}

/**
 * Executes low-latency input/system shell commands on physical BoxPhone devices
 * via SmartSocket (`5037/5038`) while strictly enforcing `AdbBlacklistGuard`.
 */
@Injectable()
export class AdbInputExecutor {
  private readonly port_cache = new Map<
    string,
    { server_port: number; expires_at: number }
  >();

  constructor(
    private readonly blacklist_guard: AdbBlacklistGuard,
    private readonly smart_socket: AdbSmartSocketClient,
  ) {}

  async execute_device_shell_command(
    device: AdbTargetDeviceIdentity,
    shell_cmd: string,
    timeout_ms = 3000,
  ): Promise<boolean> {
    if (this.blacklist_guard.is_device_blacklisted(device)) {
      return false;
    }

    const transport_key = `${device.ip_address}:${device.adb_port}`;
    const server_port = await this.resolve_server_port(
      device.ip_address,
      device.adb_port,
    );
    if (!server_port) {
      return false;
    }

    const out = await this.smart_socket.exec_device_shell(
      server_port,
      transport_key,
      shell_cmd,
      timeout_ms,
    );
    if (out === null) {
      this.port_cache.delete(transport_key);
      return false;
    }

    return true;
  }

  private async resolve_server_port(
    ip_address: string,
    adb_port: number,
  ): Promise<number | null> {
    const transport_key = `${ip_address}:${adb_port}`;
    const cached = this.port_cache.get(transport_key);
    if (cached && Date.now() < cached.expires_at) {
      return cached.server_port;
    }

    const transports = await this.smart_socket.list_connected_transports();
    const existing = transports.get(transport_key);
    if (existing && existing.state === 'device') {
      this.port_cache.set(transport_key, {
        server_port: existing.adb_server_port,
        expires_at: Date.now() + 15_000,
      });
      return existing.adb_server_port;
    }

    const is_open = await check_tcp_port_open(ip_address, adb_port, 900);
    if (!is_open) {
      return null;
    }

    const primary = this.smart_socket.get_primary_server_port();
    const conn = await this.smart_socket.send_host_command(
      primary,
      `host:connect:${transport_key}`,
      1800,
    );
    if (!conn || !conn.toLowerCase().includes('connected')) {
      return null;
    }

    this.port_cache.set(transport_key, {
      server_port: primary,
      expires_at: Date.now() + 15_000,
    });
    return primary;
  }
}
