import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ERROR_CODES } from '../../common/constants/error_codes';

/**
 * 8 thiết bị nhóm FB (8/8) phục vụ Livestream trên Xiaowei (Máy 01, 04, 07, 09, 15, 31, 32, 35).
 * Hệ thống khóa chặn cả 3 lớp (Serial + MAC OTG + IP) để không gửi bất kỳ gói tin nào chạm vào các máy này.
 */
export const DEFAULT_FB_LIVESTREAM_SERIALS = [
  'RF8NA0XYGWV', // Máy 01 - SM-N770F
  'RF8NA01K9EA', // Máy 04 - SM-N770F
  'RF8N10BW4KV', // Máy 07 - SM-N770F
  'RF8N71V469D', // Máy 09 - SM-N770F
  'ce11171b758e7e1503', // Máy 15 - SM-G950F
  'RF8N21EFE5E', // Máy 31 - SM-N770F
  '988a164143484c3037', // Máy 32 - SM-G950F
  'RF8N11ML2ME', // Máy 35 - SM-N770F
] as const;

export const DEFAULT_FB_LIVESTREAM_MACS = [
  '00:E0:9A:1C:67:F8', // Máy 01
  '00:E0:9A:1B:0A:F8', // Máy 04
  '00:E0:9A:1B:BD:96', // Máy 07
  '00:E0:9A:1B:69:22', // Máy 09
  '00:E0:9A:1C:8A:04', // Máy 15
  '00:E0:9A:1D:7F:75', // Máy 31
  '00:E0:9A:1D:6C:25', // Máy 32
  '00:E0:9A:1B:6F:76', // Máy 35
] as const;

export const DEFAULT_FB_LIVESTREAM_IPS = [
  '192.168.1.42', // Máy 01
  '192.168.1.82', // Máy 04
  '192.168.1.51', // Máy 07
  '192.168.1.76', // Máy 09
  '192.168.1.50', // Máy 15
  '192.168.1.57', // Máy 31
  '192.168.1.70', // Máy 32
  '192.168.1.83', // Máy 35
] as const;

export function normalize_mac_address(raw_mac?: string | null): string | null {
  if (!raw_mac) {
    return null;
  }
  const cleaned = raw_mac.trim().replace(/-/g, ':').toUpperCase();
  return /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(cleaned) ? cleaned : null;
}

function parse_csv_list(raw?: string): string[] {
  if (!raw) {
    return [];
  }
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export interface BlacklistCheckInput {
  serial?: string | null;
  mac_address?: string | null;
  ip_address?: string | null;
}

@Injectable()
export class AdbBlacklistGuard {
  private is_disabled: boolean;
  private readonly blocked_serials: Set<string>;
  private readonly blocked_macs: Set<string>;
  private readonly blocked_ips: Set<string>;

  constructor(private readonly config_service: ConfigService) {
    this.is_disabled =
      this.config_service.get<string>('ADB_BLACKLIST_DISABLED') === 'true';

    const env_serials = parse_csv_list(
      this.config_service.get<string>('ADB_BLACKLIST_SERIALS'),
    );
    const env_macs = parse_csv_list(
      this.config_service.get<string>('ADB_BLACKLIST_MACS'),
    );
    const env_ips = parse_csv_list(
      this.config_service.get<string>('ADB_BLACKLIST_IPS'),
    );

    const serial_list =
      env_serials.length > 0 ? env_serials : [...DEFAULT_FB_LIVESTREAM_SERIALS];
    const mac_list =
      env_macs.length > 0 ? env_macs : [...DEFAULT_FB_LIVESTREAM_MACS];
    const ip_list =
      env_ips.length > 0 ? env_ips : [...DEFAULT_FB_LIVESTREAM_IPS];

    this.blocked_serials = new Set(
      serial_list.map((s) => s.trim().toUpperCase()),
    );
    this.blocked_macs = new Set(
      mac_list
        .map((m) => normalize_mac_address(m))
        .filter((m): m is string => m !== null),
    );
    this.blocked_ips = new Set(
      ip_list.map((ip) => ip.trim().split(':')[0]),
    );
  }

  is_guard_enabled(): boolean {
    return !this.is_disabled;
  }

  set_guard_enabled(enabled: boolean): void {
    this.is_disabled = !enabled;
  }

  /**
   * Layer 1 Pre-scan Filter: Kiểm tra IP và địa chỉ MAC từ bảng ARP trước khi gửi bất kỳ gói TCP nào.
   */
  is_ip_or_mac_blacklisted(
    ip_address: string,
    arp_mac?: string | null,
  ): boolean {
    if (this.is_disabled) {
      return false;
    }
    const clean_ip = ip_address.trim().split(':')[0];
    if (this.blocked_ips.has(clean_ip)) {
      return true;
    }
    const norm_mac = normalize_mac_address(arp_mac);
    if (norm_mac && this.blocked_macs.has(norm_mac)) {
      return true;
    }
    return false;
  }

  /**
   * Layer 2 Core Device Check: Kiểm tra tổng hợp theo cả Serial phần cứng, MAC OTG và IP.
   */
  is_device_blacklisted(input: BlacklistCheckInput): boolean {
    if (this.is_disabled) {
      return false;
    }
    if (input.serial && this.blocked_serials.has(input.serial.trim().toUpperCase())) {
      return true;
    }
    const norm_mac = normalize_mac_address(input.mac_address);
    if (norm_mac && this.blocked_macs.has(norm_mac)) {
      return true;
    }
    if (input.ip_address) {
      const clean_ip = input.ip_address.trim().split(':')[0];
      if (this.blocked_ips.has(clean_ip)) {
        return true;
      }
    }
    return false;
  }

  assert_device_allowed(input: BlacklistCheckInput): void {
    if (this.is_device_blacklisted(input)) {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message:
          'Thiết bị thuộc danh sách Blacklist bảo vệ Livestream (FB), hệ thống không can thiệp kết nối',
      });
    }
  }
}
