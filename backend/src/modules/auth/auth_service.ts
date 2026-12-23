import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error_codes';
import { hash_sha512, verify_sha512 } from '../../common/helpers/sha512_helper';
import { AuthTokenService } from './auth_token_service';
import {
  LoginResponsePayload,
  TokenPairPayload,
  UserProfileResponse,
} from './auth_types';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { Role, RoleDocument } from './schemas/role_schema';
import { User, UserDocument } from './schemas/user_schema';

@Injectable()
export class AuthService {
  constructor(
    private readonly auth_token_service: AuthTokenService,
    @InjectModel(User.name) private readonly user_model: Model<UserDocument>,
    @InjectModel(Role.name) private readonly role_model: Model<RoleDocument>,
  ) {}

  async login(
    dto: LoginDto,
    ip_address: string | null,
    user_agent: string | null,
  ): Promise<LoginResponsePayload> {
    const normalized_username = dto.username.trim().toLowerCase();
    const user_doc = await this.user_model
      .findOne({ username: normalized_username })
      .select('+password _id username full_name role_id last_login_at status')
      .lean();

    if (!user_doc || !verify_sha512(dto.password, user_doc.password)) {
      throw new UnauthorizedException({
        code: ERROR_CODES.INVALID_CREDENTIALS,
        message: 'Tên đăng nhập hoặc mật khẩu không chính xác',
      });
    }

    if (user_doc.status !== 1) {
      throw new ForbiddenException({
        code: ERROR_CODES.ACCOUNT_LOCKED,
        message: 'Tài khoản của bạn đang bị khóa',
      });
    }

    const role_doc = await this.role_model
      .findById(user_doc.role_id)
      .select('_id name display_name permissions status')
      .lean();

    if (!role_doc || role_doc.status !== 1) {
      throw new ForbiddenException({
        code: ERROR_CODES.ACCOUNT_LOCKED,
        message: 'Vai trò của tài khoản hiện không khả dụng',
      });
    }

    const now = new Date();
    await this.user_model.updateOne(
      { _id: user_doc._id },
      { $set: { last_login_at: now } },
    );

    const tokens = await this.auth_token_service.issue_token_pair(
      user_doc._id,
      user_doc.username,
      user_doc.role_id,
      ip_address,
      user_agent,
    );

    return {
      ...tokens,
      user: {
        _id: String(user_doc._id),
        username: user_doc.username,
        full_name: user_doc.full_name,
        last_login_at: now,
        role: {
          _id: String(role_doc._id),
          name: role_doc.name,
          display_name: role_doc.display_name,
          permissions: role_doc.permissions,
        },
      },
    };
  }

  async refresh_tokens(
    dto: RefreshTokenDto,
    ip_address: string | null,
    user_agent: string | null,
  ): Promise<TokenPairPayload> {
    const owner_user_id = await this.auth_token_service.consume_refresh_token(
      dto.refresh_token,
    );

    const user_doc = await this.user_model
      .findById(owner_user_id)
      .select('_id username role_id status')
      .lean();

    if (!user_doc) {
      throw new UnauthorizedException({
        code: ERROR_CODES.INVALID_REFRESH_TOKEN,
        message: 'Tài khoản sở hữu phiên không còn tồn tại',
      });
    }

    if (user_doc.status !== 1) {
      throw new ForbiddenException({
        code: ERROR_CODES.ACCOUNT_LOCKED,
        message: 'Tài khoản đã bị khóa, không thể làm mới phiên',
      });
    }

    return this.auth_token_service.issue_token_pair(
      user_doc._id,
      user_doc.username,
      user_doc.role_id,
      ip_address,
      user_agent,
    );
  }

  async logout(
    user_id: string,
    dto: RefreshTokenDto,
  ): Promise<{ message: string }> {
    await this.auth_token_service.revoke_single_token(
      user_id,
      dto.refresh_token,
    );
    return { message: 'Đăng xuất thành công' };
  }

  async get_profile(user_id: string): Promise<UserProfileResponse> {
    const user_doc = await this.user_model
      .findById(user_id)
      .select('_id username full_name role_id last_login_at status')
      .lean();

    if (!user_doc) {
      throw new UnauthorizedException({
        code: ERROR_CODES.UNAUTHORIZED,
        message: 'Không tìm thấy thông tin người dùng',
      });
    }

    const role_doc = await this.role_model
      .findById(user_doc.role_id)
      .select('_id name display_name permissions')
      .lean();

    return {
      _id: String(user_doc._id),
      username: user_doc.username,
      full_name: user_doc.full_name,
      last_login_at: user_doc.last_login_at ?? null,
      role: {
        _id: role_doc ? String(role_doc._id) : '',
        name: role_doc?.name ?? 'admin',
        display_name: role_doc?.display_name ?? 'Quản trị viên',
        permissions: role_doc?.permissions ?? [],
      },
    };
  }

  async change_password(
    user_id: string,
    dto: ChangePasswordDto,
  ): Promise<{ _id: string; message: string }> {
    if (dto.old_password === dto.new_password) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Mật khẩu mới phải khác mật khẩu hiện tại',
        details: [
          {
            field: 'new_password',
            message: 'Mật khẩu mới không được trùng mật khẩu cũ',
          },
        ],
      });
    }

    const user_doc = await this.user_model
      .findById(user_id)
      .select('+password username')
      .lean();

    if (!user_doc || !verify_sha512(dto.old_password, user_doc.password)) {
      throw new UnauthorizedException({
        code: ERROR_CODES.WRONG_PASSWORD,
        message: 'Mật khẩu hiện tại không chính xác',
      });
    }

    const new_password_hash = hash_sha512(dto.new_password);
    await this.user_model.updateOne(
      { _id: user_doc._id },
      { $set: { password: new_password_hash } },
    );

    // Thu hồi toàn bộ Refresh Token đang hiệu lực của tài khoản khi đổi mật khẩu
    await this.auth_token_service.revoke_all_user_tokens(user_doc._id);

    return {
      _id: String(user_doc._id),
      message: 'Đổi mật khẩu thành công, vui lòng đăng nhập lại',
    };
  }
}
