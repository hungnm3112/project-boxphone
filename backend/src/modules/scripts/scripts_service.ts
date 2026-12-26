import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error_codes';
import {
  BasePaginationQueryDto,
  build_date_range_filter,
  ensure_valid_object_id,
} from '../../common/dto/pagination_query.dto';
import { UpdateStatusDto } from '../../common/dto/update-status.dto';
import { generate_unsign_search } from '../../common/helpers/unsign_search_helper';
import {
  ScriptLookupItem,
  ScriptSummaryItem,
} from '../../types/automation_types';
import {
  DeleteActionResult,
  PaginatedList,
  StatusUpdateResult,
} from '../../types/devices_types';
import {
  ApkPackage,
  ApkPackageDocument,
} from '../apk_packages/schemas/apk_package_schema';
import { CreateScriptDto } from './dto/create-script.dto';
import { UpdateScriptDto } from './dto/update-script.dto';
import { Script, ScriptDocument } from './schemas/script_schema';
import { validate_and_normalize_script_steps } from './script_step_normalizer';

const SCRIPT_LIST_PROJECTION =
  '_id name description loop_count total_steps status createdAt updatedAt';
const SCRIPT_DETAIL_PROJECTION =
  '_id name description loop_count steps total_steps status createdAt updatedAt';

@Injectable()
export class ScriptsService {
  constructor(
    @InjectConnection() private readonly mongo_connection: Connection,
    @InjectModel(Script.name)
    private readonly script_model: Model<ScriptDocument>,
    @InjectModel(ApkPackage.name)
    private readonly apk_model: Model<ApkPackageDocument>,
  ) {}

  async lookup(): Promise<ScriptLookupItem[]> {
    return this.script_model
      .find({ status: 1 })
      .select('_id name description loop_count total_steps')
      .sort({ name: 1 })
      .lean();
  }

  async find_all(
    query: BasePaginationQueryDto,
  ): Promise<PaginatedList<ScriptSummaryItem>> {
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
      this.script_model
        .find(filter)
        .select(SCRIPT_LIST_PROJECTION)
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.script_model.countDocuments(filter),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async create(dto: CreateScriptDto): Promise<Record<string, unknown>> {
    const clean_name = dto.name.trim();
    const dup = await this.script_model
      .findOne({ name: clean_name })
      .select('_id')
      .lean();
    if (dup) {
      throw new ConflictException({
        code: ERROR_CODES.DUPLICATE_SCRIPT_NAME,
        message: `Tên kịch bản '${clean_name}' đã tồn tại trong hệ thống`,
      });
    }

    const normalized_steps = await validate_and_normalize_script_steps(
      dto.steps,
      this.apk_model,
    );
    const clean_desc = dto.description?.trim() || null;

    const created = await this.script_model.create({
      name: clean_name,
      description: clean_desc,
      loop_count: dto.loop_count,
      steps: normalized_steps,
      total_steps: normalized_steps.length,
      unsign_search: generate_unsign_search([clean_name, clean_desc]),
      status: 1,
    });

    return created.toObject() as unknown as Record<string, unknown>;
  }

  async find_one(id: string): Promise<Record<string, unknown>> {
    const obj_id = ensure_valid_object_id(id);
    const doc = await this.script_model
      .findById(obj_id)
      .select(SCRIPT_DETAIL_PROJECTION)
      .lean();
    if (!doc) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy kịch bản tự động',
      });
    }
    return doc as unknown as Record<string, unknown>;
  }

  async clone_script(id: string): Promise<Record<string, unknown>> {
    const obj_id = ensure_valid_object_id(id);
    const source = await this.script_model
      .findById(obj_id)
      .select(SCRIPT_DETAIL_PROJECTION)
      .lean();
    if (!source) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy kịch bản gốc để nhân bản',
      });
    }

    const base_name = source.name.slice(0, 115).trim();
    const cloned_name = `${base_name} (Bản sao ${Date.now()})`;

    const cloned = await this.script_model.create({
      name: cloned_name,
      description: source.description,
      loop_count: source.loop_count,
      steps: source.steps,
      total_steps: source.steps.length,
      unsign_search: generate_unsign_search([cloned_name, source.description]),
      status: 1,
    });

    return cloned.toObject() as unknown as Record<string, unknown>;
  }

  async update(
    id: string,
    dto: UpdateScriptDto,
  ): Promise<Record<string, unknown>> {
    const obj_id = ensure_valid_object_id(id);
    const current = await this.script_model
      .findById(obj_id)
      .select('_id name description loop_count')
      .lean();
    if (!current) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy kịch bản tự động để cập nhật',
      });
    }

    const next_name = dto.name ? dto.name.trim() : current.name;
    if (dto.name && next_name !== current.name) {
      const dup = await this.script_model
        .findOne({ name: next_name, _id: { $ne: obj_id } })
        .select('_id')
        .lean();
      if (dup) {
        throw new ConflictException({
          code: ERROR_CODES.DUPLICATE_SCRIPT_NAME,
          message: `Tên kịch bản '${next_name}' đã được sử dụng`,
        });
      }
    }

    const next_desc =
      dto.description !== undefined
        ? dto.description?.trim() || null
        : current.description;

    const set_fields: Record<string, unknown> = {
      name: next_name,
      description: next_desc,
      unsign_search: generate_unsign_search([next_name, next_desc]),
      ...(dto.loop_count !== undefined ? { loop_count: dto.loop_count } : {}),
    };

    if (dto.steps !== undefined) {
      const normalized_steps = await validate_and_normalize_script_steps(
        dto.steps,
        this.apk_model,
      );
      set_fields.steps = normalized_steps;
      set_fields.total_steps = normalized_steps.length;
    }

    const updated = await this.script_model
      .findOneAndUpdate({ _id: obj_id }, { $set: set_fields }, { new: true })
      .select(SCRIPT_DETAIL_PROJECTION)
      .lean();

    if (!updated) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy kịch bản tự động',
      });
    }
    return updated as unknown as Record<string, unknown>;
  }

  async update_status(
    id: string,
    dto: UpdateStatusDto,
  ): Promise<StatusUpdateResult> {
    const obj_id = ensure_valid_object_id(id);
    const updated = await this.script_model
      .findOneAndUpdate(
        { _id: obj_id },
        { $set: { status: dto.status } },
        { new: true },
      )
      .select('_id status')
      .lean();
    if (!updated) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy kịch bản tự động',
      });
    }
    return updated;
  }

  async remove(id: string): Promise<DeleteActionResult> {
    const obj_id = ensure_valid_object_id(id);
    const existing = await this.script_model
      .findById(obj_id)
      .select('_id')
      .lean();
    if (!existing) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy kịch bản tự động để xóa',
      });
    }

    const ref_candidates = [obj_id, String(obj_id)];
    const [job_ref_count, log_ref_count] = await Promise.all([
      this.mongo_connection
        .collection('ExecutionJob')
        .countDocuments({ script_id: { $in: ref_candidates } }),
      this.mongo_connection
        .collection('ExecutionLog')
        .countDocuments({ script_id: { $in: ref_candidates } }),
    ]);

    if (job_ref_count > 0 || log_ref_count > 0) {
      throw new ConflictException({
        code: ERROR_CODES.SCRIPT_IN_USE,
        message:
          'Kịch bản đã phát sinh lịch sử thực thi, vui lòng chuyển sang khóa mềm',
      });
    }

    await this.script_model.deleteOne({ _id: obj_id });
    return { _id: String(obj_id), message: 'Xóa kịch bản tự động thành công' };
  }
}
