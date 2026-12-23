import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error_codes';
import { UpdateSystemSettingDto } from './dto/update-system-setting.dto';
import {
  SystemSetting,
  SystemSettingDocument,
} from './schemas/system_setting_schema';

const DEFAULT_SETTING_KEY = 'default';

const SETTING_PROJECTION =
  '_id setting_key lan_subnet adb_port grid_fps grid_max_size focus_fps focus_max_size focus_bitrate heartbeat_interval_sec status createdAt updatedAt';

@Injectable()
export class SystemSettingsService implements OnModuleInit {
  private readonly logger = new Logger(SystemSettingsService.name);

  constructor(
    @InjectModel(SystemSetting.name)
    private readonly system_setting_model: Model<SystemSettingDocument>,
  ) {}

  async onModuleInit(): Promise<void> {
    const existing = await this.system_setting_model
      .findOne({ setting_key: DEFAULT_SETTING_KEY })
      .select('_id')
      .lean();

    if (!existing) {
      await this.system_setting_model.create({
        setting_key: DEFAULT_SETTING_KEY,
        lan_subnet: '192.168.1.1-254',
        adb_port: 5555,
        grid_fps: 3,
        grid_max_size: 320,
        focus_fps: 30,
        focus_max_size: 1080,
        focus_bitrate: 4000000,
        heartbeat_interval_sec: 20,
        status: 1,
      });
      this.logger.log(
        "Seeded default SystemSetting ('192.168.1.1-254:5555') successfully",
      );
    }
  }

  async get_default_settings(): Promise<SystemSetting> {
    const setting_doc = await this.system_setting_model
      .findOne({ setting_key: DEFAULT_SETTING_KEY })
      .select(SETTING_PROJECTION)
      .lean();

    if (!setting_doc) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy bản ghi cấu hình hệ thống mặc định',
      });
    }

    return setting_doc;
  }

  async update_default_settings(
    dto: UpdateSystemSettingDto,
  ): Promise<SystemSetting> {
    const update_fields: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(dto)) {
      if (val !== undefined) {
        update_fields[key] = val;
      }
    }

    const updated_doc = await this.system_setting_model
      .findOneAndUpdate(
        { setting_key: DEFAULT_SETTING_KEY },
        { $set: update_fields },
        { new: true },
      )
      .select(SETTING_PROJECTION)
      .lean();

    if (!updated_doc) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy bản ghi cấu hình hệ thống để cập nhật',
      });
    }

    return updated_doc;
  }
}
