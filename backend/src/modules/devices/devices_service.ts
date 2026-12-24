import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error_codes';
import {
  build_date_range_filter,
  ensure_valid_object_id,
} from '../../common/dto/pagination_query.dto';
import { UpdateStatusDto } from '../../common/dto/update-status.dto';
import { generate_unsign_search } from '../../common/helpers/unsign_search_helper';
import {
  DeleteActionResult,
  DeviceLookupItem,
  DeviceStatisticsResponse,
  PaginatedList,
  StatusUpdateResult,
} from '../../types/devices_types';
import { AdbBlacklistGuard } from '../adb/adb_blacklist_guard';
import {
  DeviceGroup,
  DeviceGroupDocument,
} from '../device_groups/schemas/device_group_schema';
import { QueryDevicesDto } from './dto/query-devices.dto';
import { UpdateDeviceDto } from './dto/update-device.dto';
import {
  Device,
  DeviceConnectionStatus,
  DeviceDocument,
} from './schemas/device_schema';

const DEVICE_PROJECTION =
  '_id serial mac_address slot_number name ip_address adb_port model android_version sdk_int cpu_abi is_rooted screen_width screen_height screen_density battery_level group_id connection_status current_job_id last_seen_at note status createdAt updatedAt';

@Injectable()
export class DevicesService {
  constructor(
    @InjectConnection() private readonly mongo_connection: Connection,
    private readonly blacklist_guard: AdbBlacklistGuard,
    @InjectModel(Device.name)
    private readonly device_model: Model<DeviceDocument>,
    @InjectModel(DeviceGroup.name)
    private readonly group_model: Model<DeviceGroupDocument>,
  ) {}

  async get_statistics(group_id?: string): Promise<DeviceStatisticsResponse> {
    const match_filter: Record<string, unknown> = { status: 1 };
    if (group_id) {
      match_filter.group_id = ensure_valid_object_id(group_id, 'group_id');
    }

    const rows = await this.device_model
      .aggregate<{ _id: DeviceConnectionStatus; count: number }>([
        { $match: match_filter },
        { $group: { _id: '$connection_status', count: { $sum: 1 } } },
      ])
      .allowDiskUse(true);

    let online = 0;
    let offline = 0;
    let busy = 0;
    for (const r of rows) {
      if (r._id === 'online') online = r.count;
      else if (r._id === 'offline') offline = r.count;
      else if (r._id === 'busy') busy = r.count;
    }
    return { total: online + offline + busy, online, offline, busy };
  }

  async lookup(
    group_id?: string,
    connection_status?: DeviceConnectionStatus,
  ): Promise<DeviceLookupItem[]> {
    const filter: Record<string, unknown> = { status: 1 };
    if (group_id) filter.group_id = ensure_valid_object_id(group_id, 'group_id');
    if (connection_status) filter.connection_status = connection_status;

    return this.device_model
      .find(filter)
      .select(
        '_id serial slot_number name ip_address model screen_width screen_height connection_status group_id',
      )
      .sort({ slot_number: 1, name: 1 })
      .lean();
  }

  async find_all(
    query: QueryDevicesDto,
  ): Promise<PaginatedList<Record<string, unknown>>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: Record<string, unknown> = {};

    if (query.status !== undefined) filter.status = query.status;
    if (query.group_id) {
      filter.group_id = ensure_valid_object_id(query.group_id, 'group_id');
    }
    if (query.connection_status) {
      filter.connection_status = query.connection_status;
    }
    if (query.keyword?.trim()) {
      const escaped = query.keyword
        .trim()
        .toLowerCase()
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.unsign_search = { $regex: escaped, $options: 'i' };
    }
    const date_range = build_date_range_filter(query.from_date, query.to_date);
    if (date_range) filter.createdAt = date_range;

    const [items, total] = await Promise.all([
      this.device_model
        .find(filter)
        .select(DEVICE_PROJECTION)
        .populate({ path: 'group_id', select: '_id name color' })
        .sort({ slot_number: 1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.device_model.countDocuments(filter),
    ]);

    const mapped_items = items.map((item) => {
      const raw_group = item.group_id as unknown as
        | { _id: Types.ObjectId; name: string; color: string }
        | Types.ObjectId
        | null;
      const is_pop =
        raw_group !== null && typeof raw_group === 'object' && 'name' in raw_group;
      return {
        ...item,
        group_id: is_pop ? String(raw_group._id) : raw_group ? String(raw_group) : null,
        group: is_pop
          ? { _id: String(raw_group._id), name: raw_group.name, color: raw_group.color }
          : null,
      };
    });

    return {
      items: mapped_items,
      pagination: { page, limit, total, total_pages: Math.ceil(total / limit) || 1 },
    };
  }

  async find_one(id: string): Promise<Record<string, unknown>> {
    const obj_id = ensure_valid_object_id(id);
    const device_doc = await this.device_model
      .findById(obj_id)
      .select(DEVICE_PROJECTION)
      .populate({ path: 'group_id', select: '_id name color' })
      .lean();
    if (!device_doc) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy thiết bị theo định danh yêu cầu',
      });
    }
    return device_doc as unknown as Record<string, unknown>;
  }

  async update(
    id: string,
    dto: UpdateDeviceDto,
  ): Promise<Record<string, unknown> | null> {
    const obj_id = ensure_valid_object_id(id);
    const current = await this.device_model
      .findById(obj_id)
      .select(DEVICE_PROJECTION)
      .lean();
    if (!current) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy thiết bị để cập nhật',
      });
    }
    this.blacklist_guard.assert_device_allowed(current);

    if (dto.slot_number !== undefined && dto.slot_number !== null) {
      const slot_dup = await this.device_model
        .findOne({ slot_number: dto.slot_number, _id: { $ne: obj_id } })
        .select('_id')
        .lean();
      if (slot_dup) {
        throw new ConflictException({
          code: ERROR_CODES.DUPLICATE_VALUE,
          message: `Số thứ tự ô máy #${dto.slot_number} đã được gán cho thiết bị khác`,
        });
      }
    }

    let next_group_id: Types.ObjectId | null = current.group_id;
    if (dto.group_id !== undefined) {
      if (dto.group_id === null) {
        next_group_id = null;
      } else {
        const g_id = ensure_valid_object_id(dto.group_id, 'group_id');
        const group_doc = await this.group_model.findById(g_id).select('_id status').lean();
        if (!group_doc || group_doc.status !== 1) {
          throw new NotFoundException({
            code: ERROR_CODES.FOREIGN_KEY_NOT_FOUND,
            message: 'Nhóm thiết bị gán vào không tồn tại hoặc đã bị khóa',
          });
        }
        next_group_id = g_id;
      }
    }

    const next_slot = dto.slot_number !== undefined ? dto.slot_number : current.slot_number;
    const next_name = dto.name ? dto.name.trim() : current.name;
    const next_note = dto.note !== undefined ? dto.note?.trim() || null : current.note;

    return (await this.device_model
      .findOneAndUpdate(
        { _id: obj_id },
        {
          $set: {
            slot_number: next_slot,
            name: next_name,
            group_id: next_group_id,
            note: next_note,
            unsign_search: generate_unsign_search([
              current.serial,
              current.mac_address,
              next_slot,
              next_name,
              current.ip_address,
              current.model,
              next_note,
            ]),
          },
        },
        { new: true },
      )
      .select(DEVICE_PROJECTION)
      .lean()) as unknown as Record<string, unknown> | null;
  }

  async update_status(
    id: string,
    dto: UpdateStatusDto,
  ): Promise<StatusUpdateResult | null> {
    const obj_id = ensure_valid_object_id(id);
    const current = await this.device_model
      .findById(obj_id)
      .select('_id connection_status')
      .lean();
    if (!current) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy thiết bị',
      });
    }
    if (dto.status === 0 && current.connection_status === 'busy') {
      throw new ConflictException({
        code: ERROR_CODES.DEVICE_ALREADY_BUSY,
        message: 'Thiết bị đang thực thi tác vụ, không thể khóa lúc này',
      });
    }
    return this.device_model
      .findOneAndUpdate({ _id: obj_id }, { $set: { status: dto.status } }, { new: true })
      .select('_id status')
      .lean();
  }

  async remove(id: string): Promise<DeleteActionResult> {
    const obj_id = ensure_valid_object_id(id);
    const current = await this.device_model
      .findById(obj_id)
      .select('_id connection_status')
      .lean();
    if (!current) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy thiết bị để xóa',
      });
    }

    const [job_refs, log_refs] = await Promise.all([
      this.mongo_connection.collection('ExecutionJob').countDocuments({ target_device_ids: obj_id }),
      this.mongo_connection.collection('ExecutionLog').countDocuments({ device_id: obj_id }),
    ]);
    if (current.connection_status === 'busy' || job_refs > 0 || log_refs > 0) {
      throw new ConflictException({
        code: ERROR_CODES.DEVICE_IN_USE,
        message: 'Thiết bị đang bận hoặc đã có lịch sử thực thi, vui lòng chuyển sang khóa mềm',
      });
    }

    await this.device_model.deleteOne({ _id: obj_id });
    return { _id: String(obj_id), message: 'Xóa thiết bị thành công' };
  }
}
