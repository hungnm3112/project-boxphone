import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error_codes';
import {
  BasePaginationQueryDto,
  build_date_range_filter,
  ensure_valid_object_id,
} from '../../common/dto/pagination_query.dto';
import { UpdateStatusDto } from '../../common/dto/update-status.dto';
import { generate_unsign_search } from '../../common/helpers/unsign_search_helper';
import {
  DeleteActionResult,
  DeviceGroupDetail,
  DeviceGroupItem,
  DeviceGroupLookupItem,
  PaginatedList,
  StatusUpdateResult,
} from '../../types/devices_types';
import { Device, DeviceDocument } from '../devices/schemas/device_schema';
import { AssignGroupDevicesDto } from './dto/assign-group-devices.dto';
import { CreateDeviceGroupDto } from './dto/create-device-group.dto';
import { UpdateDeviceGroupDto } from './dto/update-device-group.dto';
import {
  DeviceGroup,
  DeviceGroupDocument,
} from './schemas/device_group_schema';

const GROUP_PROJECTION = '_id name color description status createdAt updatedAt';

@Injectable()
export class DeviceGroupsService {
  constructor(
    @InjectConnection() private readonly mongo_connection: Connection,
    @InjectModel(DeviceGroup.name)
    private readonly group_model: Model<DeviceGroupDocument>,
    @InjectModel(Device.name)
    private readonly device_model: Model<DeviceDocument>,
  ) {}

  async lookup(): Promise<DeviceGroupLookupItem[]> {
    return this.group_model
      .find({ status: 1 })
      .select('_id name color description')
      .sort({ name: 1 })
      .lean();
  }

  async find_all(
    query: BasePaginationQueryDto,
  ): Promise<PaginatedList<DeviceGroupItem>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: Record<string, unknown> = {};

    if (query.status !== undefined) filter.status = query.status;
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
      this.group_model
        .find(filter)
        .select(GROUP_PROJECTION)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.group_model.countDocuments(filter),
    ]);

    const group_ids = items.map((g) => g._id);
    const counts =
      group_ids.length > 0
        ? await this.device_model
            .aggregate<{ _id: Types.ObjectId; count: number }>([
              { $match: { group_id: { $in: group_ids } } },
              { $group: { _id: '$group_id', count: { $sum: 1 } } },
            ])
            .allowDiskUse(true)
        : [];

    const count_map = new Map(counts.map((c) => [String(c._id), c.count]));
    return {
      items: items.map((item) => ({
        ...item,
        device_count: count_map.get(String(item._id)) ?? 0,
      })),
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async create(dto: CreateDeviceGroupDto): Promise<Record<string, unknown>> {
    const clean_name = dto.name.trim();
    const exists = await this.group_model
      .findOne({ name: clean_name })
      .select('_id')
      .lean();
    if (exists) {
      throw new ConflictException({
        code: ERROR_CODES.DUPLICATE_VALUE,
        message: `Tên nhóm '${clean_name}' đã tồn tại trong hệ thống`,
      });
    }

    const created = await this.group_model.create({
      name: clean_name,
      color: dto.color ?? '#10b981',
      description: dto.description?.trim() || null,
      unsign_search: generate_unsign_search([clean_name, dto.description]),
      status: 1,
    });
    return created.toObject() as unknown as Record<string, unknown>;
  }

  async find_one(id: string): Promise<DeviceGroupDetail> {
    const obj_id = ensure_valid_object_id(id);
    const group_doc = await this.group_model
      .findById(obj_id)
      .select(GROUP_PROJECTION)
      .lean();
    if (!group_doc) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy nhóm thiết bị',
      });
    }

    const devices = await this.device_model
      .find({ group_id: obj_id })
      .select('_id serial slot_number name ip_address model connection_status status')
      .sort({ slot_number: 1, name: 1 })
      .lean();

    return {
      ...group_doc,
      device_count: devices.length,
      devices: devices as unknown as Record<string, unknown>[],
    };
  }

  async update(
    id: string,
    dto: UpdateDeviceGroupDto,
  ): Promise<Record<string, unknown> | null> {
    const obj_id = ensure_valid_object_id(id);
    const current = await this.group_model
      .findById(obj_id)
      .select('_id name description')
      .lean();
    if (!current) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy nhóm thiết bị để cập nhật',
      });
    }

    const next_name = dto.name ? dto.name.trim() : current.name;
    if (dto.name && next_name !== current.name) {
      const dup = await this.group_model
        .findOne({ name: next_name, _id: { $ne: obj_id } })
        .select('_id')
        .lean();
      if (dup) {
        throw new ConflictException({
          code: ERROR_CODES.DUPLICATE_VALUE,
          message: `Tên nhóm '${next_name}' đã được sử dụng`,
        });
      }
    }

    const next_desc =
      dto.description !== undefined
        ? dto.description?.trim() || null
        : current.description;
    const update_payload: Record<string, unknown> = {
      name: next_name,
      description: next_desc,
      unsign_search: generate_unsign_search([next_name, next_desc]),
      ...(dto.color !== undefined ? { color: dto.color } : {}),
    };

    return (await this.group_model
      .findOneAndUpdate({ _id: obj_id }, { $set: update_payload }, { new: true })
      .select(GROUP_PROJECTION)
      .lean()) as unknown as Record<string, unknown> | null;
  }

  async assign_devices(
    id: string,
    dto: AssignGroupDevicesDto,
  ): Promise<{ _id: string; assigned_count: number }> {
    const group_obj_id = ensure_valid_object_id(id);
    const group_doc = await this.group_model
      .findById(group_obj_id)
      .select('_id status')
      .lean();
    if (!group_doc || group_doc.status !== 1) {
      throw new NotFoundException({
        code: ERROR_CODES.FOREIGN_KEY_NOT_FOUND,
        message: 'Nhóm thiết bị không tồn tại hoặc đang bị khóa',
      });
    }

    const unique_ids = Array.from(new Set(dto.device_ids)).map(
      (d_id) => new Types.ObjectId(d_id),
    );
    if (unique_ids.length > 0) {
      const found_count = await this.device_model.countDocuments({
        _id: { $in: unique_ids },
      });
      if (found_count !== unique_ids.length) {
        throw new NotFoundException({
          code: ERROR_CODES.FOREIGN_KEY_NOT_FOUND,
          message: 'Một hoặc nhiều thiết bị trong danh sách gán nhóm không tồn tại',
        });
      }
    }

    await this.device_model.updateMany(
      { group_id: group_obj_id, _id: { $nin: unique_ids } },
      { $set: { group_id: null } },
    );
    if (unique_ids.length > 0) {
      await this.device_model.updateMany(
        { _id: { $in: unique_ids } },
        { $set: { group_id: group_obj_id } },
      );
    }
    return { _id: String(group_obj_id), assigned_count: unique_ids.length };
  }

  async update_status(
    id: string,
    dto: UpdateStatusDto,
  ): Promise<StatusUpdateResult> {
    const obj_id = ensure_valid_object_id(id);
    const updated = await this.group_model
      .findOneAndUpdate({ _id: obj_id }, { $set: { status: dto.status } }, { new: true })
      .select('_id status')
      .lean();
    if (!updated) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy nhóm thiết bị',
      });
    }
    return updated;
  }

  async remove(id: string): Promise<DeleteActionResult> {
    const obj_id = ensure_valid_object_id(id);
    const existing = await this.group_model.findById(obj_id).select('_id').lean();
    if (!existing) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy nhóm thiết bị để xóa',
      });
    }

    const [device_ref_count, job_ref_count] = await Promise.all([
      this.device_model.countDocuments({ group_id: obj_id }),
      this.mongo_connection.collection('ExecutionJob').countDocuments({ group_id: obj_id }),
    ]);
    if (device_ref_count > 0 || job_ref_count > 0) {
      throw new ConflictException({
        code: ERROR_CODES.DEVICE_GROUP_IN_USE,
        message:
          'Nhóm đang chứa thiết bị hoặc đã gắn với phiên chạy, vui lòng gỡ máy hoặc chuyển sang khóa mềm',
      });
    }

    await this.group_model.deleteOne({ _id: obj_id });
    return { _id: String(obj_id), message: 'Xóa nhóm thiết bị thành công' };
  }
}
