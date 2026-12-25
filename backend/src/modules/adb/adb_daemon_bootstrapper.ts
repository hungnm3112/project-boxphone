import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { execFile } from 'child_process';
import { existsSync } from 'fs';
import { promisify } from 'util';
import { check_tcp_port_open } from './adb_probe_parser';

const exec_file_async = promisify(execFile);
const DEFAULT_XIAOWEI_ADB_PATH =
  'C:\\Program Files (x86)\\xiaowei_android\\tools\\adb.exe';

/**
 * Ensures a local ADB SmartSocket daemon (`127.0.0.1:5037`) is alive even when
 * Xiaowei is NOT open. Prefers Xiaowei's own `adb.exe` (protocol `0029`) so opening
 * Xiaowei later never causes an ADB version mismatch or `kill-server` reset.
 */
@Injectable()
export class AdbDaemonBootstrapper implements OnModuleInit {
  private readonly logger = new Logger(AdbDaemonBootstrapper.name);
  private readonly primary_port: number;
  private readonly adb_executable: string;
  private readonly is_test_env: boolean;
  private boot_in_flight: Promise<boolean> | null = null;

  constructor(private readonly config_service: ConfigService) {
    this.is_test_env = this.config_service.get<string>('NODE_ENV') === 'test';

    const raw_ports =
      this.config_service.get<string>('ADB_SERVER_PORTS') ?? '5037,5038';
    const first_port = Number(raw_ports.split(',')[0]?.trim() ?? '5037');
    this.primary_port =
      !Number.isNaN(first_port) && first_port > 0 ? first_port : 5037;

    const configured_path =
      this.config_service.get<string>('ADB_EXECUTABLE_PATH')?.trim() ??
      DEFAULT_XIAOWEI_ADB_PATH;
    this.adb_executable = existsSync(configured_path) ? configured_path : 'adb';
  }

  onModuleInit(): void {
    if (this.is_test_env) {
      return;
    }
    void this.ensure_primary_daemon();
  }

  async ensure_primary_daemon(): Promise<boolean> {
    const already_open = await check_tcp_port_open(
      '127.0.0.1',
      this.primary_port,
      250,
    );
    if (already_open) {
      return true;
    }
    if (this.is_test_env) {
      return false;
    }
    if (this.boot_in_flight) {
      return this.boot_in_flight;
    }

    this.boot_in_flight = this.spawn_adb_daemon().finally(() => {
      this.boot_in_flight = null;
    });
    return this.boot_in_flight;
  }

  private async spawn_adb_daemon(): Promise<boolean> {
    try {
      await exec_file_async(
        this.adb_executable,
        ['-P', String(this.primary_port), 'start-server'],
        { timeout: 7000, windowsHide: true },
      );
      const is_ready = await check_tcp_port_open(
        '127.0.0.1',
        this.primary_port,
        800,
      );
      if (is_ready) {
        this.logger.log(
          `Auto-started local ADB daemon on 127.0.0.1:${this.primary_port} (${this.adb_executable})`,
        );
      }
      return is_ready;
    } catch (err: unknown) {
      this.logger.warn(
        {
          adb_executable: this.adb_executable,
          err: err instanceof Error ? err.message : 'start-server failed',
        },
        'Could not auto-start local ADB daemon; verify ADB_EXECUTABLE_PATH',
      );
      return false;
    }
  }
}
