import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ALL_ADMIN_PERMISSIONS } from '../../common/constants/permissions';
import { hash_sha512 } from '../../common/helpers/sha512_helper';
import { generate_unsign_search } from '../../common/helpers/unsign_search_helper';
import { Role, RoleDocument } from './schemas/role_schema';
import { User, UserDocument } from './schemas/user_schema';

/**
 * Idempotent bootstrap seeder ensuring Role 'admin' and default Owner account exist on startup.
 */
@Injectable()
export class AuthSeederService implements OnModuleInit {
  private readonly logger = new Logger(AuthSeederService.name);

  constructor(
    private readonly config_service: ConfigService,
    @InjectModel(Role.name) private readonly role_model: Model<RoleDocument>,
    @InjectModel(User.name) private readonly user_model: Model<UserDocument>,
  ) {}

  async onModuleInit(): Promise<void> {
    // Khởi tạo hoặc đồng bộ đầy đủ danh mục quyền chuẩn cho vai trò admin
    const admin_role = await this.role_model
      .findOneAndUpdate(
        { name: 'admin' },
        {
          $setOnInsert: {
            name: 'admin',
            display_name: 'Quản trị viên hệ thống',
            description: 'Toàn quyền quản trị và điều khiển cụm BoxPhone',
            status: 1,
          },
          $set: {
            permissions: ALL_ADMIN_PERMISSIONS,
          },
        },
        { upsert: true, new: true },
      )
      .select('_id name')
      .lean();

    const default_username = (
      this.config_service.get<string>('DEFAULT_ADMIN_USERNAME') ?? 'admin'
    )
      .trim()
      .toLowerCase();
    const default_password =
      this.config_service.get<string>('DEFAULT_ADMIN_PASSWORD') ??
      'ChangeMe@2026';

    const existing_admin = await this.user_model
      .findOne({ username: default_username })
      .select('_id username')
      .lean();

    if (!existing_admin) {
      const full_name = 'Quản trị viên BoxPhone';
      await this.user_model.create({
        username: default_username,
        password: hash_sha512(default_password),
        full_name,
        role_id: admin_role._id,
        unsign_search: generate_unsign_search([default_username, full_name]),
        status: 1,
      });
      this.logger.log(
        `Seeded default admin account '${default_username}' successfully`,
      );
    }
  }
}
