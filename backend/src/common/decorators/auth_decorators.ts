import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { Request } from 'express';
import { PermissionCode } from '../constants/permissions';

export const IS_PUBLIC_KEY = 'is_public_route';
export const PERMISSIONS_KEY = 'required_permissions';

export interface AuthenticatedUser {
  user_id: string;
  username: string;
  full_name: string;
  status: number;
  role: {
    _id: string;
    name: string;
    display_name: string;
    permissions: string[];
    status: number;
  };
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

/**
 * Mark an endpoint as publicly accessible without JWT authentication.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Require one or more RBAC `<resource>.<action>` permissions on an endpoint.
 */
export const Permissions = (...permissions: PermissionCode[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

/**
 * Extract the current authenticated user attached by JwtAuthGuard.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser | undefined => {
    const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    return request.user;
  },
);
