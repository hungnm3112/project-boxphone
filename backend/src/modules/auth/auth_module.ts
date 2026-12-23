import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthController } from './auth_controller';
import { AuthSeederService } from './auth_seeder_service';
import { AuthService } from './auth_service';
import { AuthTokenService } from './auth_token_service';
import {
  RefreshToken,
  RefreshTokenSchema,
} from './schemas/refresh_token_schema';
import { Role, RoleSchema } from './schemas/role_schema';
import { User, UserSchema } from './schemas/user_schema';

@Module({
  imports: [
    JwtModule.register({}),
    MongooseModule.forFeature([
      { name: Role.name, schema: RoleSchema },
      { name: User.name, schema: UserSchema },
      { name: RefreshToken.name, schema: RefreshTokenSchema },
    ]),
  ],
  controllers: [AuthController],
  providers: [AuthTokenService, AuthService, AuthSeederService],
  exports: [JwtModule, MongooseModule, AuthService, AuthTokenService],
})
export class AuthModule {}
