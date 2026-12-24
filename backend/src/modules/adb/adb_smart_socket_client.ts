import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Socket } from 'net';

export interface AdbTransportEntry {
  transport_serial: string;
  ip_address: string;
  adb_port: number;
  state: string;
  model_hint: string | null;
  adb_server_port: number;
}

function encode_adb_packet(payload: string): Buffer {
  const byte_len = Buffer.byteLength(payload, 'utf8');
  const hex_prefix = byte_len.toString(16).padStart(4, '0');
  return Buffer.from(`${hex_prefix}${payload}`, 'utf8');
}

/**
 * Non-intrusive ADB SmartSocket TCP client communicating directly with active local ADB daemons (5037/5038).
 * Tuyệt đối không gọi `adb kill-server` và không khởi chạy daemon xung đột với phần mềm hiện hữu.
 */
@Injectable()
export class AdbSmartSocketClient {
  private readonly server_ports: number[];

  constructor(private readonly config_service: ConfigService) {
    const raw_ports =
      this.config_service.get<string>('ADB_SERVER_PORTS') ?? '5037,5038';
    const parsed = raw_ports
      .split(',')
      .map((p) => Number(p.trim()))
      .filter((p) => !Number.isNaN(p) && p > 0 && p <= 65535);
    this.server_ports = parsed.length > 0 ? parsed : [5037, 5038];
  }

  get_primary_server_port(): number {
    return this.server_ports[0];
  }

  /**
   * Execute a host-level SmartSocket command (e.g., `host:devices-l` or `host:connect:ip:port`).
   */
  send_host_command(
    server_port: number,
    command: string,
    timeout_ms = 2500,
  ): Promise<string | null> {
    return new Promise((resolve) => {
      const socket = new Socket();
      const chunks: Buffer[] = [];
      let settled = false;

      const finish = (val: string | null) => {
        if (!settled) {
          settled = true;
          socket.destroy();
          resolve(val);
        }
      };

      socket.setTimeout(timeout_ms);
      socket.on('timeout', () => finish(null));
      socket.on('error', () => finish(null));

      socket.connect(server_port, '127.0.0.1', () => {
        socket.write(encode_adb_packet(command));
      });

      socket.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
      });

      socket.on('end', () => {
        const full = Buffer.concat(chunks).toString('utf8');
        if (!full.startsWith('OKAY')) {
          finish(null);
          return;
        }
        // Định dạng phản hồi: OKAY + 4 byte hex length + nội dung
        const body = full.length >= 8 ? full.slice(8) : '';
        finish(body);
      });
    });
  }

  /**
   * List all currently connected TCP `:5555` devices across configured local ADB server ports.
   */
  async list_connected_transports(): Promise<Map<string, AdbTransportEntry>> {
    const transport_map = new Map<string, AdbTransportEntry>();

    for (const server_port of this.server_ports) {
      const raw_list = await this.send_host_command(
        server_port,
        'host:devices-l',
        1500,
      );
      if (!raw_list) {
        continue;
      }

      const lines = raw_list.split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
          continue;
        }
        const match = /^(\d+\.\d+\.\d+\.\d+):(\d+)\s+(\S+)(.*)$/.exec(trimmed);
        if (!match) {
          continue;
        }

        const ip_address = match[1];
        const adb_port = Number(match[2]);
        const state = match[3];
        const meta = match[4] ?? '';
        const model_match = /model:(\S+)/.exec(meta);
        const transport_serial = `${ip_address}:${adb_port}`;

        if (
          !transport_map.has(transport_serial) ||
          state === 'device'
        ) {
          transport_map.set(transport_serial, {
            transport_serial,
            ip_address,
            adb_port,
            state,
            model_hint: model_match
              ? model_match[1].replace(/_/g, '-')
              : null,
            adb_server_port: server_port,
          });
        }
      }
    }

    return transport_map;
  }

  /**
   * Execute a read-only shell command on a specific transport (`host:transport:<serial>` -> `shell:<cmd>`).
   */
  exec_device_shell(
    server_port: number,
    transport_serial: string,
    shell_cmd: string,
    timeout_ms = 3500,
  ): Promise<string | null> {
    return new Promise((resolve) => {
      const socket = new Socket();
      let buffer = Buffer.alloc(0);
      let phase: 'transport_ack' | 'shell_ack' | 'streaming' = 'transport_ack';
      let settled = false;

      const finish = (val: string | null) => {
        if (!settled) {
          settled = true;
          socket.destroy();
          resolve(val);
        }
      };

      socket.setTimeout(timeout_ms);
      socket.on('timeout', () => finish(null));
      socket.on('error', () => finish(null));

      socket.connect(server_port, '127.0.0.1', () => {
        socket.write(encode_adb_packet(`host:transport:${transport_serial}`));
      });

      socket.on('data', (chunk: Buffer) => {
        buffer = Buffer.concat([buffer, chunk]);

        if (phase === 'transport_ack' && buffer.length >= 4) {
          const ack = buffer.subarray(0, 4).toString('ascii');
          buffer = buffer.subarray(4);
          if (ack !== 'OKAY') {
            finish(null);
            return;
          }
          phase = 'shell_ack';
          socket.write(encode_adb_packet(`shell:${shell_cmd}`));
        }

        if (phase === 'shell_ack' && buffer.length >= 4) {
          const ack = buffer.subarray(0, 4).toString('ascii');
          buffer = buffer.subarray(4);
          if (ack !== 'OKAY') {
            finish(null);
            return;
          }
          phase = 'streaming';
        }
      });

      socket.on('end', () => {
        if (phase !== 'streaming') {
          finish(null);
          return;
        }
        finish(buffer.toString('utf8'));
      });
    });
  }

  /**
   * Execute a raw binary `exec:<cmd>` stream on a device without PTY `\r\n` translation
   * (e.g., `exec:screencap -p` returning raw PNG bytes directly from SurfaceFlinger).
   */
  exec_device_binary(
    server_port: number,
    transport_serial: string,
    exec_cmd: string,
    timeout_ms = 4000,
    max_bytes = 8 * 1024 * 1024,
  ): Promise<Buffer | null> {
    return new Promise((resolve) => {
      const socket = new Socket();
      let handshake_buf = Buffer.alloc(0);
      const body_chunks: Buffer[] = [];
      let total_body_bytes = 0;
      let phase: 'transport_ack' | 'exec_ack' | 'streaming' = 'transport_ack';
      let settled = false;

      const finish = (val: Buffer | null) => {
        if (!settled) {
          settled = true;
          socket.destroy();
          resolve(val);
        }
      };

      socket.setTimeout(timeout_ms);
      socket.on('timeout', () => finish(null));
      socket.on('error', () => finish(null));

      socket.connect(server_port, '127.0.0.1', () => {
        socket.write(encode_adb_packet(`host:transport:${transport_serial}`));
      });

      socket.on('data', (chunk: Buffer) => {
        if (phase === 'streaming') {
          total_body_bytes += chunk.length;
          if (total_body_bytes > max_bytes) {
            finish(null);
            return;
          }
          body_chunks.push(chunk);
          return;
        }

        handshake_buf = Buffer.concat([handshake_buf, chunk]);

        if (phase === 'transport_ack' && handshake_buf.length >= 4) {
          const ack = handshake_buf.subarray(0, 4).toString('ascii');
          handshake_buf = handshake_buf.subarray(4);
          if (ack !== 'OKAY') {
            finish(null);
            return;
          }
          phase = 'exec_ack';
          socket.write(encode_adb_packet(`exec:${exec_cmd}`));
        }

        if (phase === 'exec_ack' && handshake_buf.length >= 4) {
          const ack = handshake_buf.subarray(0, 4).toString('ascii');
          const remainder = handshake_buf.subarray(4);
          handshake_buf = Buffer.alloc(0);
          if (ack !== 'OKAY') {
            finish(null);
            return;
          }
          phase = 'streaming';
          if (remainder.length > 0) {
            total_body_bytes += remainder.length;
            body_chunks.push(remainder);
          }
        }
      });

      socket.on('end', () => {
        if (phase !== 'streaming' || total_body_bytes === 0) {
          finish(null);
          return;
        }
        finish(Buffer.concat(body_chunks, total_body_bytes));
      });
    });
  }
}
