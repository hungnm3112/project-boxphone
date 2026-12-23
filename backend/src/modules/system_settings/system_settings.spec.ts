import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS } from '../../common/constants/permissions';
import { RolesGuard } from '../../common/guards/roles_guard';
import { parse_lan_subnet_range } from './dto/create-system-setting.dto';

describe('SystemSettings LAN Parser & RolesGuard RBAC (Phase 1A Unit Tests)', () => {
  describe('parse_lan_subnet_range', () => {
    it('should parse valid IPv4 host ranges accurately', () => {
      expect(parse_lan_subnet_range('192.168.1.1-254')).toEqual({
        prefix: '192.168.1',
        start_host: 1,
        end_host: 254,
      });
      expect(parse_lan_subnet_range('10.0.0.15-85')).toEqual({
        prefix: '10.0.0',
        start_host: 15,
        end_host: 85,
      });
    });

    it('should reject reversed, out-of-range, or malformed LAN subnets', () => {
      expect(parse_lan_subnet_range('192.168.1.200-50')).toBeNull();
      expect(parse_lan_subnet_range('192.168.1.0-254')).toBeNull();
      expect(parse_lan_subnet_range('192.168.1.1-255')).toBeNull();
      expect(parse_lan_subnet_range('300.168.1.1-100')).toBeNull();
      expect(parse_lan_subnet_range('invalid-subnet')).toBeNull();
    });
  });

  describe('RolesGuard', () => {
    const make_mock_context = (permissions: string[]): ExecutionContext =>
      ({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({
            user: {
              user_id: '6760a1000000000000000002',
              username: 'admin',
              full_name: 'Admin',
              status: 1,
              role: {
                _id: '6760a1000000000000000001',
                name: 'admin',
                display_name: 'Admin',
                permissions,
                status: 1,
              },
            },
          }),
        }),
      }) as unknown as ExecutionContext;

    it('should grant access when user role includes required permission', () => {
      const reflector = {
        getAllAndOverride: jest
          .fn()
          .mockReturnValueOnce(false) // is_public
          .mockReturnValueOnce([PERMISSIONS.SETTINGS_WRITE]), // required_permissions
      } as unknown as Reflector;

      const guard = new RolesGuard(reflector);
      expect(
        guard.canActivate(
          make_mock_context([
            PERMISSIONS.SETTINGS_READ,
            PERMISSIONS.SETTINGS_WRITE,
          ]),
        ),
      ).toBe(true);
    });

    it('should throw 403 FORBIDDEN when user lacks required permission', () => {
      const reflector = {
        getAllAndOverride: jest
          .fn()
          .mockReturnValueOnce(false)
          .mockReturnValueOnce([PERMISSIONS.SETTINGS_WRITE]),
      } as unknown as Reflector;

      const guard = new RolesGuard(reflector);
      expect(() =>
        guard.canActivate(make_mock_context([PERMISSIONS.SETTINGS_READ])),
      ).toThrow(ForbiddenException);
    });
  });
});
