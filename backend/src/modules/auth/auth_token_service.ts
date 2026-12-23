import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error_codes';
import {
  generate_secure_token,
  hash_sha512,
} from '../../common/helpers/sha512_helper';
import { TokenPairPayload } from './auth_types';
import {
  RefreshToken,
  RefreshTokenDocument,
} from './schemas/refresh_token_schema';

/**
 * Dedicated Token Lifecycle Service handling JWT signing, SHA-512 Refresh Token Rotation, and Revocation.
 */
@Injectable()
export class AuthTokenService {
  constructor(
    private readonly config_service: ConfigService,
    private readonly jwt_service: JwtService,
    @InjectModel(RefreshToken.name)
    private readonly refresh_token_model: Model<RefreshTokenDocument>,
  ) {}

  async issue_token_pair(
    user_id: Types.ObjectId,
    username: string,
    role_id: Types.ObjectId,
    ip_address: string | null,
    user_agent: string | null,
  ): Promise<TokenPairPayload> {
    const jwt_secret =
      this.config_service.get<string>('JWT_ACCESS_SECRET') ??
      'dev_boxphone_jwt_secret_key_change_in_prod';
    const expires_in_str =
      this.config_service.get<string>('JWT_ACCESS_EXPIRES_IN') ?? '15m';
    const refresh_ttl_days = Number(
      this.config_service.get<string>('REFRESH_TOKEN_TTL_DAYS') ?? '7',
    );

    const access_token = await this.jwt_service.signAsync(
      {
        sub: String(user_id),
        username,
        role_id: String(role_id),
      },
      {
        secret: jwt_secret,
        expiresIn: expires_in_str as `${number}${'s' | 'm' | 'h' | 'd'}`,
      },
    );

    const raw_refresh_token = generate_secure_token(48);
    const hashed_refresh_token = hash_sha512(raw_refresh_token);
    const expired_at = new Date(
      Date.now() + refresh_ttl_days * 24 * 60 * 60 * 1000,
    );

    await this.refresh_token_model.create({
      user_id,
      token: hashed_refresh_token,
      ip_address,
      user_agent,
      expired_at,
      revoked_at: null,
      status: 1,
    });

    return {
      access_token,
      refresh_token: raw_refresh_token,
    };
  }

  /**
   * Atomically consume an active refresh token (`status: 1 -> 0`) and return its owner `user_id`.
   */
  async consume_refresh_token(raw_refresh_token: string): Promise<Types.ObjectId> {
    const token_hash = hash_sha512(raw_refresh_token);
    const now = new Date();

    const consumed_token = await this.refresh_token_model
      .findOneAndUpdate(
        {
          token: token_hash,
          status: 1,
          expired_at: { $gt: now },
        },
        {
          $set: {
            status: 0,
            revoked_at: now,
          },
        },
        { new: false },
      )
      .select('_id user_id')
      .lean();

    if (!consumed_token) {
      throw new UnauthorizedException({
        code: ERROR_CODES.INVALID_REFRESH_TOKEN,
        message: 'Refresh Token không hợp lệ, đã hết hạn hoặc đã được sử dụng',
      });
    }

    return consumed_token.user_id;
  }

  async revoke_single_token(
    user_id: string,
    raw_refresh_token: string,
  ): Promise<void> {
    const token_hash = hash_sha512(raw_refresh_token);
    await this.refresh_token_model.updateOne(
      {
        token: token_hash,
        user_id: new Types.ObjectId(user_id),
        status: 1,
      },
      {
        $set: {
          status: 0,
          revoked_at: new Date(),
        },
      },
    );
  }

  async revoke_all_user_tokens(user_id: Types.ObjectId): Promise<void> {
    await this.refresh_token_model.updateMany(
      { user_id, status: 1 },
      { $set: { status: 0, revoked_at: new Date() } },
    );
  }
}
