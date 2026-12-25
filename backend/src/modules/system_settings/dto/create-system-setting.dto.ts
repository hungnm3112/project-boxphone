import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';
import { NoHtml } from '../../../common/validators/no_html_validator';

export interface ParsedLanSubnetRange {
  prefix: string;
  start_host: number;
  end_host: number;
}

/**
 * Parse and validate an IPv4 LAN range formatted as `A.B.C.start-end` (e.g., `192.168.1.1-254`).
 */
export function parse_lan_subnet_range(
  lan_subnet: string,
): ParsedLanSubnetRange | null {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})-(\d{1,3})$/.exec(
    lan_subnet.trim(),
  );
  if (!match) {
    return null;
  }

  const octets = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (octets.some((o) => Number.isNaN(o) || o < 0 || o > 255)) {
    return null;
  }

  const start_host = Number(match[4]);
  const end_host = Number(match[5]);
  if (
    Number.isNaN(start_host) ||
    Number.isNaN(end_host) ||
    start_host < 1 ||
    end_host > 254 ||
    start_host > end_host
  ) {
    return null;
  }

  return {
    prefix: `${octets[0]}.${octets[1]}.${octets[2]}`,
    start_host,
    end_host,
  };
}

function IsValidLanSubnet(validation_options?: ValidationOptions) {
  return function (target: object, property_name: string): void {
    registerDecorator({
      name: 'isValidLanSubnet',
      target: target.constructor,
      propertyName: property_name,
      options: validation_options,
      validator: {
        validate(value: unknown): boolean {
          if (typeof value !== 'string') {
            return false;
          }
          return parse_lan_subnet_range(value) !== null;
        },
        defaultMessage(_args: ValidationArguments): string {
          return 'Dải IP LAN phải theo định dạng A.B.C.start-end (ví dụ: 192.168.1.1-254, 1 <= start <= end <= 254)';
        },
      },
    });
  };
}

export class CreateSystemSettingDto {
  @IsString({ message: 'Dải mạng LAN phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Dải mạng LAN không được để trống' })
  @NoHtml()
  @IsValidLanSubnet()
  lan_subnet!: string;

  @IsInt({ message: 'Cổng ADB phải là số nguyên' })
  @Min(1, { message: 'Cổng ADB tối thiểu là 1' })
  @Max(65535, { message: 'Cổng ADB tối đa là 65535' })
  adb_port!: number;

  @IsInt({ message: 'Grid FPS phải là số nguyên' })
  @Min(1, { message: 'Grid FPS tối thiểu là 1' })
  @Max(10, { message: 'Grid FPS tối đa là 10' })
  grid_fps!: number;

  @IsInt({ message: 'Kích thước khung hình Grid phải là số nguyên' })
  @Min(160, { message: 'Kích thước Grid tối thiểu 160px' })
  @Max(640, { message: 'Kích thước Grid tối đa 640px' })
  grid_max_size!: number;

  @IsInt({ message: 'Focus FPS phải là số nguyên' })
  @Min(15, { message: 'Focus FPS tối thiểu là 15' })
  @Max(60, { message: 'Focus FPS tối đa là 60' })
  focus_fps!: number;

  @IsInt({ message: 'Kích thước khung hình Focus phải là số nguyên' })
  @Min(480, { message: 'Kích thước Focus tối thiểu 480px' })
  @Max(1440, { message: 'Kích thước Focus tối đa 1440px' })
  focus_max_size!: number;

  @IsInt({ message: 'Bitrate Focus phải là số nguyên' })
  @Min(500000, { message: 'Bitrate Focus tối thiểu 500,000 bps (0.5 Mbps)' })
  @Max(16000000, { message: 'Bitrate Focus tối đa 16,000,000 bps (16 Mbps)' })
  focus_bitrate!: number;

  @IsInt({ message: 'Chu kỳ kiểm tra kết nối phải là số nguyên (giây)' })
  @Min(10, { message: 'Chu kỳ Watchdog tối thiểu 10 giây' })
  @Max(300, { message: 'Chu kỳ Watchdog tối đa 300 giây' })
  heartbeat_interval_sec!: number;

  @IsOptional()
  @IsBoolean({ message: 'Cờ cách ly bảo vệ Livestream FB phải là kiểu boolean' })
  livestream_guard_enabled?: boolean;
}
