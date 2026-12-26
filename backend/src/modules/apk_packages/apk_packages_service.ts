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
  ApkPackageItem,
  ApkPackageLookupItem,
  UploadedDiskFile,
} from '../../types/automation_types';
import {
  DeleteActionResult,
  PaginatedList,
  StatusUpdateResult,
} from '../../types/devices_types';
import { FilesService } from '../files/files_service';
import { CreateApkPackageDto } from './dto/create-apk-package.dto';
import { UpdateApkPackageDto } from './dto/update-apk-package.dto';
import { ApkPackage, ApkPackageDocument } from './schemas/apk_package_schema';

const APK_PROJECTION =
  '_id name package_name version_name file_name file_path file_size description status createdAt updatedAt';

@Injectable()
export class ApkPackagesService {
  constructor(
    @InjectConnection() private readonly mongo_connection: Connection,
    @InjectModel(ApkPackage.name)
    private readonly apk_model: Model<ApkPackageDocument>,
    private readonly files_service: FilesService,
  ) {}

  async lookup(): Promise<ApkPackageLookupItem[]> {
    return this.apk_model
      .find({ status: 1 })
      .select('_id name package_name version_name file_name file_size')
      .sort({ name: 1, createdAt: -1 })
      .lean();
  }

  async find_all(
    query: BasePaginationQueryDto,
  ): Promise<PaginatedList<ApkPackageItem>> {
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
      this.apk_model
        .find(filter)
        .select(APK_PROJECTION)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.apk_model.countDocuments(filter),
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

  async create(
    dto: CreateApkPackageDto,
    uploaded_file: UploadedDiskFile | undefined,
  ): Promise<ApkPackageItem> {
    const clean_name = dto.name.trim();
    const clean_pkg = dto.package_name.trim();
    const clean_ver = dto.version_name.trim();
    const clean_desc = dto.description?.trim() || null;

    const stored = await this.files_service.finalize_uploaded_apk(
      uploaded_file,
      `${clean_name}-${clean_ver}`,
    );

    try {
      const created = await this.apk_model.create({
        name: clean_name,
        package_name: clean_pkg,
        version_name: clean_ver,
        file_name: stored.file_name,
        file_path: stored.file_path,
        file_size: stored.file_size,
        description: clean_desc,
        unsign_search: generate_unsign_search([
          clean_name,
          clean_pkg,
          clean_ver,
          clean_desc,
        ]),
        status: 1,
      });

      return {
        _id: created._id,
        name: created.name,
        package_name: created.package_name,
        version_name: created.version_name,
        file_name: created.file_name,
        file_path: created.file_path,
        file_size: created.file_size,
        description: created.description,
        status: created.status,
        createdAt: created.createdAt,
        updatedAt: created.updatedAt,
      };
    } catch (err: unknown) {
      await this.files_service.delete_stored_apk(stored.file_path);
      throw err;
    }
  }

  async find_one(id: string): Promise<ApkPackageItem> {
    const obj_id = ensure_valid_object_id(id);
    const doc = await this.apk_model
      .findById(obj_id)
      .select(APK_PROJECTION)
      .lean();
    if (!doc) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy gói ứng dụng APK',
      });
    }
    return doc;
  }

  async update(id: string, dto: UpdateApkPackageDto): Promise<ApkPackageItem> {
    const obj_id = ensure_valid_object_id(id);
    const current = await this.apk_model
      .findById(obj_id)
      .select('_id name package_name version_name description')
      .lean();
    if (!current) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy gói ứng dụng APK để cập nhật',
      });
    }

    const next_name = dto.name ? dto.name.trim() : current.name;
    const next_pkg = dto.package_name ? dto.package_name.trim() : current.package_name;
    const next_ver = dto.version_name ? dto.version_name.trim() : current.version_name;
    const next_desc =
      dto.description !== undefined
        ? dto.description?.trim() || null
        : current.description;

    const updated = await this.apk_model
      .findOneAndUpdate(
        { _id: obj_id },
        {
          $set: {
            name: next_name,
            package_name: next_pkg,
            version_name: next_ver,
            description: next_desc,
            unsign_search: generate_unsign_search([
              next_name,
              next_pkg,
              next_ver,
              next_desc,
            ]),
          },
        },
        { new: true },
      )
      .select(APK_PROJECTION)
      .lean();

    if (!updated) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy gói ứng dụng APK',
      });
    }
    return updated;
  }

  async update_status(
    id: string,
    dto: UpdateStatusDto,
  ): Promise<StatusUpdateResult> {
    const obj_id = ensure_valid_object_id(id);
    const updated = await this.apk_model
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
        message: 'Không tìm thấy gói ứng dụng APK',
      });
    }
    return updated;
  }

  async remove(id: string): Promise<DeleteActionResult> {
    const obj_id = ensure_valid_object_id(id);
    const existing = await this.apk_model
      .findById(obj_id)
      .select('_id file_path')
      .lean();
    if (!existing) {
      throw new NotFoundException({
        code: ERROR_CODES.NOT_FOUND,
        message: 'Không tìm thấy gói ứng dụng APK để xóa',
      });
    }

    const ref_candidates = [obj_id, String(obj_id)];
    const [script_ref_count, job_ref_count] = await Promise.all([
      this.mongo_connection
        .collection('Script')
        .countDocuments({ 'steps.apk_id': { $in: ref_candidates } }),
      this.mongo_connection
        .collection('ExecutionJob')
        .countDocuments({ apk_id: { $in: ref_candidates } }),
    ]);

    if (script_ref_count > 0 || job_ref_count > 0) {
      throw new ConflictException({
        code: ERROR_CODES.APK_PACKAGE_IN_USE,
        message:
          'Gói APK đang được kịch bản hoặc phiên cài đặt tham chiếu, vui lòng khóa mềm',
      });
    }

    await this.apk_model.deleteOne({ _id: obj_id });
    await this.files_service.delete_stored_apk(existing.file_path);
    return { _id: String(obj_id), message: 'Xóa gói ứng dụng APK thành công' };
  }
}
