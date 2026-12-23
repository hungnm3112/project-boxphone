import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ERROR_CODES } from '../constants/error_codes';
import { PermissionCode } from '../constants/permissions';
import {
  AuthenticatedRequest,
  IS_PUBLIC_KEY,
  PERMISSIONS_KEY,
} from '../decorators/auth_decorators';

/**
 * Layer 2 Guard (403 FORBIDDEN): Enforces `<resource>.<action>` RBAC permissions.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const is_public = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (is_public) {
      return true;
    }

    const required_permissions = this.reflector.getAllAndOverride<
      PermissionCode[]
    >(PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);

    if (!required_permissions || required_permissions.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const current_user = request.user;

    if (!current_user) {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'Không xác định được quyền hạn của tài khoản',
      });
    }

    const user_perm_set = new Set(current_user.role.permissions);
    const has_all_permissions = required_permissions.every((perm) =>
      user_perm_set.has(perm),
    );

    if (!has_all_permissions) {
      throw new ForbiddenException({
        code: ERROR_CODES.FORBIDDEN,
        message: 'Bạn không có quyền thực hiện thao tác này',
      });
    }

    return true;
  }
}
