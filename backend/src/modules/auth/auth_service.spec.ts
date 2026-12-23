import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Types } from 'mongoose';
import { hash_sha512 } from '../../common/helpers/sha512_helper';
import { AuthService } from './auth_service';
import { AuthTokenService } from './auth_token_service';

function make_lean_query<T>(result: T) {
  return {
    select: jest.fn().mockReturnValue({
      lean: jest.fn().mockResolvedValue(result),
    }),
  };
}

describe('AuthService & AuthTokenService (Phase 1A Unit Tests)', () => {
  const role_id = new Types.ObjectId();
  const user_id = new Types.ObjectId();
  const plain_password = 'ChangeMe@2026';
  const hashed_password = hash_sha512(plain_password);

  let auth_service: AuthService;
  let mock_user_model: {
    findOne: jest.Mock;
    findById: jest.Mock;
    updateOne: jest.Mock;
  };
  let mock_role_model: {
    findById: jest.Mock;
  };
  let mock_refresh_token_model: {
    create: jest.Mock;
    findOneAndUpdate: jest.Mock;
    updateOne: jest.Mock;
    updateMany: jest.Mock;
  };

  beforeEach(() => {
    mock_user_model = {
      findOne: jest.fn(),
      findById: jest.fn(),
      updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    };
    mock_role_model = {
      findById: jest.fn().mockReturnValue(
        make_lean_query({
          _id: role_id,
          name: 'admin',
          display_name: 'Quản trị viên hệ thống',
          permissions: ['settings.read', 'settings.write'],
          status: 1,
        }),
      ),
    };
    mock_refresh_token_model = {
      create: jest.fn().mockResolvedValue({}),
      findOneAndUpdate: jest.fn(),
      updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
      updateMany: jest.fn().mockResolvedValue({ modifiedCount: 2 }),
    };

    const config_service = {
      get: jest.fn((key: string) => {
        if (key === 'JWT_ACCESS_SECRET') return 'unit_test_secret_key';
        if (key === 'JWT_ACCESS_EXPIRES_IN') return '15m';
        if (key === 'REFRESH_TOKEN_TTL_DAYS') return '7';
        return undefined;
      }),
    } as unknown as ConfigService;

    const jwt_service = new JwtService({});
    const auth_token_service = new AuthTokenService(
      config_service,
      jwt_service,
      mock_refresh_token_model as never,
    );

    auth_service = new AuthService(
      auth_token_service,
      mock_user_model as never,
      mock_role_model as never,
    );
  });

  it('should issue access_token & sha512-hashed refresh_token on valid login', async () => {
    mock_user_model.findOne.mockReturnValue(
      make_lean_query({
        _id: user_id,
        username: 'admin',
        password: hashed_password,
        full_name: 'Quản trị viên BoxPhone',
        role_id,
        status: 1,
      }),
    );

    const result = await auth_service.login(
      { username: 'admin', password: plain_password },
      '192.168.1.71',
      'JestTestAgent',
    );

    expect(result.access_token).toBeDefined();
    expect(result.refresh_token).toHaveLength(96);
    expect(result.user.username).toBe('admin');

    const saved_arg = mock_refresh_token_model.create.mock.calls[0][0] as {
      token: string;
    };
    expect(saved_arg.token).toBe(hash_sha512(result.refresh_token));
  });

  it('should throw 401 INVALID_CREDENTIALS when password does not match', async () => {
    mock_user_model.findOne.mockReturnValue(
      make_lean_query({
        _id: user_id,
        username: 'admin',
        password: hashed_password,
        full_name: 'Quản trị viên BoxPhone',
        role_id,
        status: 1,
      }),
    );

    await expect(
      auth_service.login(
        { username: 'admin', password: 'WrongPassword123' },
        null,
        null,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('should throw 403 ACCOUNT_LOCKED when user status is 0', async () => {
    mock_user_model.findOne.mockReturnValue(
      make_lean_query({
        _id: user_id,
        username: 'admin',
        password: hashed_password,
        full_name: 'Quản trị viên BoxPhone',
        role_id,
        status: 0,
      }),
    );

    await expect(
      auth_service.login(
        { username: 'admin', password: plain_password },
        null,
        null,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('should rotate valid refresh_token once and reject replay of rotated token (401)', async () => {
    const raw_token = 'a'.repeat(96);

    mock_refresh_token_model.findOneAndUpdate.mockReturnValueOnce(
      make_lean_query({ _id: new Types.ObjectId(), user_id }),
    );
    mock_user_model.findById.mockReturnValueOnce(
      make_lean_query({
        _id: user_id,
        username: 'admin',
        role_id,
        status: 1,
      }),
    );

    const rotated = await auth_service.refresh_tokens(
      { refresh_token: raw_token },
      '192.168.1.71',
      null,
    );
    expect(rotated.refresh_token).not.toBe(raw_token);

    mock_refresh_token_model.findOneAndUpdate.mockReturnValueOnce(
      make_lean_query(null),
    );
    await expect(
      auth_service.refresh_tokens({ refresh_token: raw_token }, null, null),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('should revoke all active refresh tokens when changing password and block same password', async () => {
    await expect(
      auth_service.change_password(String(user_id), {
        old_password: plain_password,
        new_password: plain_password,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    mock_user_model.findById.mockReturnValueOnce(
      make_lean_query({
        _id: user_id,
        password: hashed_password,
      }),
    );

    const res = await auth_service.change_password(String(user_id), {
      old_password: plain_password,
      new_password: 'NewSecurePassword@2027',
    });

    expect(res._id).toBe(String(user_id));
    expect(mock_user_model.updateOne).toHaveBeenCalledWith(
      { _id: user_id },
      { $set: { password: hash_sha512('NewSecurePassword@2027') } },
    );
    expect(mock_refresh_token_model.updateMany).toHaveBeenCalledWith(
      { user_id, status: 1 },
      expect.objectContaining({
        $set: expect.objectContaining({ status: 0 }),
      }),
    );
  });
});
