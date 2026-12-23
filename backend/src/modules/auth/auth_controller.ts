import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
} from '../../common/decorators/auth_decorators';
import { AuthService } from './auth_service';
import {
  LoginResponsePayload,
  TokenPairPayload,
  UserProfileResponse,
} from './auth_types';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth_service: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
  ): Promise<LoginResponsePayload> {
    const ip_address = req.ip ?? null;
    const user_agent = req.headers['user-agent'] ?? null;
    return this.auth_service.login(dto, ip_address, user_agent);
  }

  @Public()
  @Post('refresh-token')
  @HttpCode(HttpStatus.OK)
  async refresh_token(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
  ): Promise<TokenPairPayload> {
    const ip_address = req.ip ?? null;
    const user_agent = req.headers['user-agent'] ?? null;
    return this.auth_service.refresh_tokens(dto, ip_address, user_agent);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @CurrentUser() current_user: AuthenticatedUser,
    @Body() dto: RefreshTokenDto,
  ): Promise<{ message: string }> {
    return this.auth_service.logout(current_user.user_id, dto);
  }

  @Get('profile')
  async get_profile(
    @CurrentUser() current_user: AuthenticatedUser,
  ): Promise<UserProfileResponse> {
    return this.auth_service.get_profile(current_user.user_id);
  }

  @Put('password')
  async change_password(
    @CurrentUser() current_user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
  ): Promise<{ _id: string; message: string }> {
    return this.auth_service.change_password(current_user.user_id, dto);
  }
}
