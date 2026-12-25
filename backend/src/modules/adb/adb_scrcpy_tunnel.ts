import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { execFile } from 'child_process';
import { existsSync } from 'fs';
import { Socket } from 'net';
import { join } from 'path';
import { promisify } from 'util';
import { AdbBlacklistGuard } from './adb_blacklist_guard';
import { check_tcp_port_open } from './adb_probe_parser';
import { AdbSmartSocketClient } from './adb_smart_socket_client';

const exec_file_async = promisify(execFile);
const DEFAULT_XIAOWEI_ADB_PATH =
  'C:\\Program Files (x86)\\xiaowei_android\\tools\\adb.exe';
export const REMOTE_SCRCPY_JAR_PATH =
  '/data/local/tmp/boxphone-scrcpy-v125.jar';

function encode_adb_pkt(payload: string): Buffer {
  const hex = Buffer.byteLength(payload, 'utf8').toString(16).padStart(4, '0');
  return Buffer.from(`${hex}${payload}`, 'utf8');
}

export interface AdbRawStreamConnection {
  socket: Socket;
  remainder: Buffer;
}

/**
 * Deploys `scrcpy-server-v1.25.jar` once per device and opens persistent raw SmartSocket
 * tunnels (`shell:app_process...` & `localabstract:scrcpy`) across ports `5037/5038`.
 */
@Injectable()
export class AdbScrcpyTunnel {
  private readonly logger = new Logger(AdbScrcpyTunnel.name);
  private readonly adb_executable: string;
  private readonly local_jar_path: string;
  private readonly pushed_transports = new Set<string>();

  constructor(
    private readonly config_service: ConfigService,
    private readonly blacklist_guard: AdbBlacklistGuard,
    private readonly smart_socket: AdbSmartSocketClient,
  ) {
    const cfg_adb =
      this.config_service.get<string>('ADB_EXECUTABLE_PATH')?.trim() ??
      DEFAULT_XIAOWEI_ADB_PATH;
    this.adb_executable = existsSync(cfg_adb) ? cfg_adb : 'adb';

    const dist_candidate = join(process.cwd(), 'assets', 'scrcpy-server-v1.25.jar');
    const monorepo_candidate = join(
      process.cwd(),
      'backend',
      'assets',
      'scrcpy-server-v1.25.jar',
    );
    this.local_jar_path = existsSync(dist_candidate)
      ? dist_candidate
      : monorepo_candidate;
  }

  async resolve_device_server_port(params: {
    serial: string;
    mac_address: string | null;
    ip_address: string;
    adb_port: number;
  }): Promise<number | null> {
    if (this.blacklist_guard.is_device_blacklisted(params)) {
      return null;
    }
    const transport_key = `${params.ip_address}:${params.adb_port}`;
    const transports = await this.smart_socket.list_connected_transports();
    const entry = transports.get(transport_key);
    if (entry && entry.state === 'device') {
      return entry.adb_server_port;
    }

    const open = await check_tcp_port_open(params.ip_address, params.adb_port, 900);
    if (!open) return null;

    const primary = this.smart_socket.get_primary_server_port();
    const res = await this.smart_socket.send_host_command(
      primary,
      `host:connect:${transport_key}`,
      1800,
    );
    return res && res.toLowerCase().includes('connected') ? primary : null;
  }

  async ensure_scrcpy_jar_pushed(
    server_port: number,
    transport_serial: string,
  ): Promise<boolean> {
    if (this.pushed_transports.has(transport_serial)) {
      return true;
    }
    const check = await this.smart_socket.exec_device_shell(
      server_port,
      transport_serial,
      `[ -s ${REMOTE_SCRCPY_JAR_PATH} ] && echo READY`,
      2000,
    );
    if (check && check.includes('READY')) {
      this.pushed_transports.add(transport_serial);
      return true;
    }

    if (!existsSync(this.local_jar_path)) {
      this.logger.warn(`Missing scrcpy-server jar at ${this.local_jar_path}`);
      return false;
    }

    try {
      await exec_file_async(
        this.adb_executable,
        [
          '-P',
          String(server_port),
          '-s',
          transport_serial,
          'push',
          this.local_jar_path,
          REMOTE_SCRCPY_JAR_PATH,
        ],
        { timeout: 6000, windowsHide: true },
      );
      this.pushed_transports.add(transport_serial);
      return true;
    } catch (err: unknown) {
      this.logger.warn(
        {
          transport_serial,
          err: err instanceof Error ? err.message : 'push failed',
        },
        'Failed to push scrcpy-server jar to device',
      );
      return false;
    }
  }

  async kill_stale_boxphone_scrcpy(
    server_port: number,
    transport_serial: string,
  ): Promise<void> {
    await this.smart_socket
      .exec_device_shell(
        server_port,
        transport_serial,
        'pkill -9 -f "com.genymobile.scrcpy.Server 1.25" >/dev/null 2>&1 || true',
        1500,
      )
      .catch(() => undefined);
  }

  open_raw_device_service(
    server_port: number,
    transport_serial: string,
    service_cmd: string,
    timeout_ms = 2500,
  ): Promise<AdbRawStreamConnection> {
    return new Promise((resolve, reject) => {
      const socket = new Socket();
      let buf = Buffer.alloc(0);
      let phase: 'transport' | 'service' = 'transport';
      let settled = false;

      const fail = (reason: string) => {
        if (!settled) {
          settled = true;
          socket.destroy();
          reject(new Error(reason));
        }
      };

      socket.setTimeout(timeout_ms);
      socket.on('timeout', () => fail('ADB raw service handshake timeout'));
      socket.on('error', (e) => fail(e.message));

      socket.connect(server_port, '127.0.0.1', () => {
        socket.write(encode_adb_pkt(`host:transport:${transport_serial}`));
      });

      const on_data = (chunk: Buffer) => {
        buf = Buffer.concat([buf, chunk]);

        if (phase === 'transport' && buf.length >= 4) {
          const ack = buf.subarray(0, 4).toString('ascii');
          buf = buf.subarray(4);
          if (ack !== 'OKAY') {
            fail(`Transport rejected: ${ack}`);
            return;
          }
          phase = 'service';
          socket.write(encode_adb_pkt(service_cmd));
        }

        if (phase === 'service' && buf.length >= 4) {
          const ack = buf.subarray(0, 4).toString('ascii');
          const remainder = buf.subarray(4);
          if (ack !== 'OKAY') {
            fail(`Service rejected (${service_cmd}): ${ack}`);
            return;
          }
          settled = true;
          socket.off('data', on_data);
          socket.setTimeout(0);
          socket.setNoDelay(true);
          resolve({ socket, remainder });
        }
      };

      socket.on('data', on_data);
    });
  }
}
