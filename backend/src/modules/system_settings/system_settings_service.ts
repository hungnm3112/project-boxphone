import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error_codes';
import { RealtimeEventsBus } from '../../common/events/realtime_events_bus';
import { AdbBlacklistGuard } from '../adb/adb_blacklist_guard';
import { UpdateSystemSettingDto } from './dto/update-system-setting.dto';
import {
  SystemSetting,
  SystemSettingDocument,
} from './schemas/system_setting_schema';

const DEFAULT_SETTING_KEY = 'default';

const SETTING_PROJECTION =
  '_id setting_key lan_subnet adb_port grid_fps grid_max_size focus_fps focus_max_size focus_bitrate heartbeat_interval_sec livestream_guard_enabled status createdAt updatedAt';

@Injectable()
export class SystemSettingsService implements OnModuleInit {
  private readonly logger = new Logger(SystemSettingsService.name);

  constructor(
    @InjectModel(SystemSetting.name)
    private readonly system_setting_model: Model<SystemSettingDocument>,
    @Optional() private readonly blacklist_guard?: AdbBlacklistGuard,
    @Optional() private readonly realtime_events_bus?: RealtimeEventsBus,
  ) {}

  async onModuleInit(): Promise<void> {
    const existing = await this.system_setting_model
      .findOne({ setting_key: DEFAULT_SETTING_KEY })
      .select('_id livestream_guard_enabled')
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
        livestream_guard_enabled: true,
        status: 1,
      });
      this.blacklist_guard?.set_guard_enabled(true);
      this.logger.log(
        "Seeded default SystemSetting ('192.168.1.1-254:5555') successfully",
      );
      return;
    }

    if (typeof existing.livestream_guard_enabled !== 'boolean') {
      await this.system_setting_model.updateOne(
        { _id: existing._id },
        { $set: { livestream_guard_enabled: true } },
      );
      this.blacklist_guard?.set_guard_enabled(true);
    } else {
      this.blacklist_guard?.set_guard_enabled(existing.livestream_guard_enabled);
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

    return {
      ...setting_doc,
      livestream_guard_enabled: setting_doc.livestream_guard_enabled ?? true,
    };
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

    if (typeof dto.livestream_guard_enabled === 'boolean') {
      this.blacklist_guard?.set_guard_enabled(dto.livestream_guard_enabled);
      this.realtime_events_bus?.emit_livestream_guard_changed(
        dto.livestream_guard_enabled,
      );
    }

    return {
      ...updated_doc,
      livestream_guard_enabled: updated_doc.livestream_guard_enabled ?? true,
    };
  }
}
