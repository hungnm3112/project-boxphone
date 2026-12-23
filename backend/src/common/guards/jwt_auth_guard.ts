import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ERROR_CODES } from '../constants/error_codes';
import {
  AuthenticatedRequest,
  IS_PUBLIC_KEY,
} from '../decorators/auth_decorators';
import { Role, RoleDocument } from '../../modules/auth/schemas/role_schema';
import { User, UserDocument } from '../../modules/auth/schemas/user_schema';

export interface JwtAccessPayload {
  sub: string;
  username: string;
  role_id: string;
}

/**
 * Layer 1 Guard (401 UNAUTHORIZED) & Account Status check (403 ACCOUNT_LOCKED).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt_service: JwtService,
    private readonly config_service: ConfigService,
    @InjectModel(User.name) private readonly user_model: Model<UserDocument>,
    @InjectModel(Role.name) private readonly role_model: Model<RoleDocument>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const is_public = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (is_public) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const auth_header = request.headers.authorization;
    if (!auth_header || !auth_header.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: ERROR_CODES.UNAUTHORIZED,
        message: 'Thiếu thông tin xác thực Bearer Token',
      });
    }

    const raw_token = auth_header.slice('Bearer '.length).trim();
    if (!raw_token) {
      throw new UnauthorizedException({
        code: ERROR_CODES.UNAUTHORIZED,
        message: 'Access Token không hợp lệ',
      });
    }

    const jwt_secret =
      this.config_service.get<string>('JWT_ACCESS_SECRET') ??
      'dev_boxphone_jwt_secret_key_change_in_prod';

    let payload: JwtAccessPayload;
    try {
      payload = await this.jwt_service.verifyAsync<JwtAccessPayload>(
        raw_token,
        { secret: jwt_secret },
      );
    } catch (err: unknown) {
      const err_name = err instanceof Error ? err.name : '';
      if (err_name === 'TokenExpiredError') {
        throw new UnauthorizedException({
          code: ERROR_CODES.TOKEN_EXPIRED,
          message: 'Phiên đăng nhập đã hết hạn, vui lòng làm mới token',
        });
      }
      throw new UnauthorizedException({
        code: ERROR_CODES.UNAUTHORIZED,
        message: 'Access Token không hợp lệ hoặc đã bị giả mạo',
      });
    }

    if (!Types.ObjectId.isValid(payload.sub)) {
      throw new UnauthorizedException({
        code: ERROR_CODES.UNAUTHORIZED,
        message: 'Định danh người dùng trong token không hợp lệ',
      });
    }

    const user_doc = await this.user_model
      .findById(payload.sub)
      .select('_id username full_name role_id status')
      .lean();

    if (!user_doc) {
      throw new UnauthorizedException({
        code: ERROR_CODES.UNAUTHORIZED,
        message: 'Tài khoản người dùng không tồn tại',
      });
    }

    if (user_doc.status !== 1) {
      throw new ForbiddenException({
        code: ERROR_CODES.ACCOUNT_LOCKED,
        message: 'Tài khoản của bạn đã bị khóa, không thể truy cập hệ thống',
      });
    }

    const role_doc = await this.role_model
      .findById(user_doc.role_id)
      .select('_id name display_name permissions status')
      .lean();

    if (!role_doc || role_doc.status !== 1) {
      throw new ForbiddenException({
        code: ERROR_CODES.ACCOUNT_LOCKED,
        message: 'Vai trò của tài khoản hiện đang bị vô hiệu hóa',
      });
    }

    request.user = {
      user_id: String(user_doc._id),
      username: user_doc.username,
      full_name: user_doc.full_name,
      status: user_doc.status,
      role: {
        _id: String(role_doc._id),
        name: role_doc.name,
        display_name: role_doc.display_name,
        permissions: role_doc.permissions,
        status: role_doc.status,
      },
    };

    return true;
  }
}
