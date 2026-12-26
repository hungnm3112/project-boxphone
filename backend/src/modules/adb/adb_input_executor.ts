import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { execFile } from 'child_process';
import { existsSync } from 'fs';
import { promisify } from 'util';
import { AdbBlacklistGuard } from './adb_blacklist_guard';
import { check_tcp_port_open } from './adb_probe_parser';
import { AdbSmartSocketClient } from './adb_smart_socket_client';

const exec_file_async = promisify(execFile);
const DEFAULT_XIAOWEI_ADB_PATH =
  'C:\\Program Files (x86)\\xiaowei_android\\tools\\adb.exe';

export interface AdbTargetDeviceIdentity {
  serial: string;
  mac_address: string | null;
  ip_address: string;
  adb_port: number;
}

/**
 * Executes low-latency input/system shell commands & APK installs on physical BoxPhone
 * devices via SmartSocket (`5037/5038`) while strictly enforcing `AdbBlacklistGuard`.
 */
@Injectable()
export class AdbInputExecutor {
  private readonly adb_executable: string;
  private readonly port_cache = new Map<
    string,
    { server_port: number; expires_at: number }
  >();

  constructor(
    private readonly blacklist_guard: AdbBlacklistGuard,
    private readonly smart_socket: AdbSmartSocketClient,
    private readonly config_service?: ConfigService,
  ) {
    const cfg_adb =
      this.config_service?.get<string>('ADB_EXECUTABLE_PATH')?.trim() ??
      DEFAULT_XIAOWEI_ADB_PATH;
    this.adb_executable = existsSync(cfg_adb) ? cfg_adb : 'adb';
  }

  async execute_device_shell_output(
    device: AdbTargetDeviceIdentity,
    shell_cmd: string,
    timeout_ms = 5000,
  ): Promise<string | null> {
    if (this.blacklist_guard.is_device_blacklisted(device)) {
      return null;
    }

    const transport_key = `${device.ip_address}:${device.adb_port}`;
    const server_port = await this.resolve_server_port(
      device.ip_address,
      device.adb_port,
    );
    if (!server_port) {
      return null;
    }

    const out = await this.smart_socket.exec_device_shell(
      server_port,
      transport_key,
      shell_cmd,
      timeout_ms,
    );
    if (out === null) {
      this.port_cache.delete(transport_key);
      return null;
    }

    return out;
  }

  async execute_device_shell_command(
    device: AdbTargetDeviceIdentity,
    shell_cmd: string,
    timeout_ms = 3000,
  ): Promise<boolean> {
    const out = await this.execute_device_shell_output(
      device,
      shell_cmd,
      timeout_ms,
    );
    return out !== null;
  }

  async install_apk_on_device(
    device: AdbTargetDeviceIdentity,
    local_apk_abs_path: string,
    timeout_ms = 120_000,
  ): Promise<{ ok: boolean; detail: string }> {
    if (this.blacklist_guard.is_device_blacklisted(device)) {
      return {
        ok: false,
        detail: 'Thiết bị đang nằm trong danh sách cách ly bảo vệ Livestream FB',
      };
    }

    const transport_key = `${device.ip_address}:${device.adb_port}`;
    const server_port = await this.resolve_server_port(
      device.ip_address,
      device.adb_port,
    );
    if (!server_port) {
      return {
        ok: false,
        detail: `Không thể kết nối ADB TCP tới ${transport_key}`,
      };
    }

    try {
      const { stdout, stderr } = await exec_file_async(
        this.adb_executable,
        [
          '-P',
          String(server_port),
          '-s',
          transport_key,
          'install',
          '-r',
          '-g',
          local_apk_abs_path,
        ],
        { timeout: timeout_ms, windowsHide: true },
      );
      const combined = `${stdout ?? ''}\n${stderr ?? ''}`.trim();
      const is_success = /\bsuccess\b/i.test(combined);
      return {
        ok: is_success,
        detail: is_success
          ? 'Cài đặt gói APK thành công (Success)'
          : combined.slice(0, 300) || 'Lệnh adb install không trả về Success',
      };
    } catch (err: unknown) {
      return {
        ok: false,
        detail:
          err instanceof Error
            ? err.message.slice(0, 300)
            : 'Quá thời gian hoặc lỗi kết nối khi cài đặt APK',
      };
    }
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
