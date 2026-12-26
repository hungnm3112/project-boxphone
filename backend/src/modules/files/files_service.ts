import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { existsSync, mkdirSync } from 'fs';
import { open, rename, stat, unlink } from 'fs/promises';
import { basename, extname, join, normalize, resolve, sep } from 'path';
import { ERROR_CODES } from '../../common/constants/error_codes';
import { generateSlug } from '../../common/helpers/unsign_search_helper';
import {
  MAX_APK_FILE_SIZE_BYTES,
  StoredApkFileMeta,
  UploadedDiskFile,
} from '../../types/automation_types';

// ZIP / Android APK Local File Header Magic Bytes: "PK\x03\x04" (0x50 0x4B 0x03 0x04)
const APK_ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

export function resolve_apk_storage_root(): string {
  const root_dir = resolve(process.cwd(), 'uploads', 'apks');
  if (!existsSync(root_dir)) {
    mkdirSync(root_dir, { recursive: true });
  }
  return root_dir;
}

export async function verify_apk_magic_bytes(abs_path: string): Promise<boolean> {
  const handle = await open(abs_path, 'r');
  try {
    const header = Buffer.alloc(4);
    const { bytesRead } = await handle.read(header, 0, 4, 0);
    return bytesRead === 4 && header.equals(APK_ZIP_MAGIC);
  } finally {
    await handle.close();
  }
}

@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);
  private readonly apk_root_dir: string;

  constructor() {
    this.apk_root_dir = resolve_apk_storage_root();
  }

  get_apk_root_dir(): string {
    return this.apk_root_dir;
  }

  /**
   * Validates physical size (<= 300MB), extension (.apk), and ZIP/APK magic bytes (`PK\x03\x04`),
   * then renames the uploaded temp file to standardized `{slug}-{timestamp}.apk`.
   */
  async finalize_uploaded_apk(
    uploaded: UploadedDiskFile | undefined,
    preferred_label: string,
  ): Promise<StoredApkFileMeta> {
    if (!uploaded || !uploaded.path) {
      throw new BadRequestException({
        code: ERROR_CODES.INVALID_APK_FILE,
        message: 'Vui lòng đính kèm tệp cài đặt ứng dụng (.apk) trong trường file',
        details: [{ field: 'file', message: 'Thiếu tệp .apk tải lên' }],
      });
    }

    const orig_ext = extname(uploaded.originalname || '').toLowerCase();
    if (orig_ext !== '.apk') {
      await this.delete_file_quietly(uploaded.path);
      throw new BadRequestException({
        code: ERROR_CODES.INVALID_APK_FILE,
        message: 'Chỉ chấp nhận tệp định dạng .apk hợp lệ',
        details: [{ field: 'file', message: 'Phần mở rộng tệp phải là .apk' }],
      });
    }

    try {
      const file_stat = await stat(uploaded.path);
      if (file_stat.size <= 4 || file_stat.size > MAX_APK_FILE_SIZE_BYTES) {
        await this.delete_file_quietly(uploaded.path);
        throw new BadRequestException({
          code: ERROR_CODES.INVALID_APK_FILE,
          message: 'Kích thước tệp .apk không hợp lệ (tối đa 300MB)',
          details: [{ field: 'file', message: 'Kích thước vượt quá 300MB hoặc tệp rỗng' }],
        });
      }

      const is_valid_zip = await verify_apk_magic_bytes(uploaded.path);
      if (!is_valid_zip) {
        await this.delete_file_quietly(uploaded.path);
        throw new BadRequestException({
          code: ERROR_CODES.INVALID_APK_FILE,
          message: 'Tệp tải lên không đúng cấu trúc nhị phân Android APK (ZIP magic bytes)',
          details: [{ field: 'file', message: 'Chữ ký magic bytes PK\\x03\\x04 không khớp' }],
        });
      }

      const raw_base = basename(uploaded.originalname, orig_ext);
      const slug = generateSlug(preferred_label || raw_base) || 'apk-package';
      const final_name = `${slug}-${Date.now()}.apk`;
      const final_abs_path = join(this.apk_root_dir, final_name);

      await rename(uploaded.path, final_abs_path);
      return {
        file_name: final_name,
        file_path: `uploads/apks/${final_name}`,
        file_size: file_stat.size,
      };
    } catch (err: unknown) {
      await this.delete_file_quietly(uploaded.path);
      throw err;
    }
  }

  /**
   * Safely resolves a stored relative `file_path` inside `uploads/apks`, preventing path traversal.
   */
  resolve_safe_apk_path(stored_file_path: string): string {
    const file_only = basename(normalize(stored_file_path));
    const candidate = resolve(this.apk_root_dir, file_only);
    if (!candidate.startsWith(`${this.apk_root_dir}${sep}`)) {
      throw new BadRequestException({
        code: ERROR_CODES.INVALID_APK_FILE,
        message: 'Đường dẫn tệp APK không hợp lệ',
      });
    }
    return candidate;
  }

  async delete_stored_apk(stored_file_path: string): Promise<void> {
    if (!stored_file_path) return;
    const abs_path = this.resolve_safe_apk_path(stored_file_path);
    await this.delete_file_quietly(abs_path);
  }

  async delete_file_quietly(abs_path: string): Promise<void> {
    if (!abs_path) return;
    try {
      await unlink(abs_path);
    } catch (err: unknown) {
      this.logger.debug(
        { abs_path, err: err instanceof Error ? err.message : 'unlink skipped' },
        'Skipped physical APK cleanup',
      );
    }
  }
}
