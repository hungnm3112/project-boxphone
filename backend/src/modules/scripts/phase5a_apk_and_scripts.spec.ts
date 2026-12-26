import 'reflect-metadata';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { existsSync, writeFileSync } from 'fs';
import { join } from 'path';
import { Connection, Model, Types } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error_codes';
import { ApkPackagesService } from '../apk_packages/apk_packages_service';
import { ApkPackageDocument } from '../apk_packages/schemas/apk_package_schema';
import { FilesService } from '../files/files_service';
import { CreateScriptDto } from './dto/create-script.dto';
import { ScriptDocument } from './schemas/script_schema';
import { ScriptsService } from './scripts_service';

describe('Phase 5A — FilesModule, ApkPackagesModule & ScriptsModule (FDD-08, FDD-09)', () => {
  describe('FilesService (.apk magic bytes & standardized slug storage)', () => {
    const files_service = new FilesService();

    it('accepts genuine ZIP/APK magic bytes (PK\\x03\\x04) and renames to {slug}-{timestamp}.apk', async () => {
      const tmp_path = join(files_service.get_apk_root_dir(), `jest-valid-${Date.now()}.apk.part`);
      writeFileSync(tmp_path, Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]));

      const meta = await files_service.finalize_uploaded_apk(
        {
          fieldname: 'file',
          originalname: 'Ứng dụng TikTok Lite.apk',
          encoding: '7bit',
          mimetype: 'application/vnd.android.package-archive',
          size: 8,
          destination: files_service.get_apk_root_dir(),
          filename: 'jest-valid.apk.part',
          path: tmp_path,
        },
        'Ứng dụng TikTok Lite 35.1',
      );

      expect(meta.file_name).toMatch(/^ung-dung-tiktok-lite-35-1-\d+\.apk$/);
      expect(meta.file_path).toBe(`uploads/apks/${meta.file_name}`);
      const stored_abs = files_service.resolve_safe_apk_path(meta.file_path);
      expect(existsSync(stored_abs)).toBe(true);

      await files_service.delete_stored_apk(meta.file_path);
      expect(existsSync(stored_abs)).toBe(false);
    });

    it('rejects fake .apk files without PK\\x03\\x04 magic bytes and deletes orphan file', async () => {
      const tmp_path = join(files_service.get_apk_root_dir(), `jest-fake-${Date.now()}.apk.part`);
      writeFileSync(tmp_path, Buffer.from('NOT_AN_APK_ARCHIVE_CONTENT'));

      await expect(
        files_service.finalize_uploaded_apk(
          {
            fieldname: 'file',
            originalname: 'fake.apk',
            encoding: '7bit',
            mimetype: 'application/octet-stream',
            size: 26,
            destination: files_service.get_apk_root_dir(),
            filename: 'jest-fake.apk.part',
            path: tmp_path,
          },
          'Fake App',
        ),
      ).rejects.toThrow(BadRequestException);

      expect(existsSync(tmp_path)).toBe(false);
    });
  });

  describe('CreateScriptDto (@ValidateNested conditional rules across action_types)', () => {
    it('passes valid hybrid script with open_app, tap_selector, input_text, swipe_ratio, wait', async () => {
      const dto = plainToInstance(CreateScriptDto, {
        name: 'Kịch bản Nuôi TikTok Chuẩn',
        description: 'Chạy đồng bộ S8 & Note 10 Lite',
        loop_count: 3,
        steps: [
          {
            step_order: 1,
            name: 'Mở TikTok',
            action_type: 'open_app',
            package_name: 'com.ss.android.ugc.trill',
            delay_ms: 2000,
          },
          {
            step_order: 2,
            name: 'Chạm nút Đăng nhập',
            action_type: 'tap_selector',
            selector_type: 'text',
            selector_value: 'Đăng nhập',
          },
          {
            step_order: 3,
            name: 'Nhập tiếng Việt',
            action_type: 'input_text',
            input_text: 'Xin chào BoxPhone Việt Nam',
          },
          {
            step_order: 4,
            name: 'Vuốt lướt video',
            action_type: 'swipe_ratio',
            x_ratio: 0.5,
            y_ratio: 0.8,
            end_x_ratio: 0.5,
            end_y_ratio: 0.2,
            duration_ms: 320,
          },
        ],
      });

      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('rejects tap_selector when selector_value is empty and swipe_ratio when ratio > 1', async () => {
      const bad_dto = plainToInstance(CreateScriptDto, {
        name: 'Kịch bản Lỗi',
        loop_count: 1,
        steps: [
          {
            step_order: 1,
            name: 'Bước thiếu selector_value',
            action_type: 'tap_selector',
            selector_type: 'text',
            selector_value: '',
          },
          {
            step_order: 2,
            name: 'Bước sai tọa độ',
            action_type: 'swipe_ratio',
            x_ratio: 1.4,
            y_ratio: 0.5,
            end_x_ratio: 0.5,
          },
        ],
      });

      const errors = await validate(bad_dto);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].property).toBe('steps');
      expect(errors[0].children?.length).toBe(2);
    });
  });

  describe('Referential Integrity 409 CONFLICT & Cloning (ApkPackagesService ⟷ ScriptsService)', () => {
    const apk_id = new Types.ObjectId();
    const script_id = new Types.ObjectId();

    it('blocks DELETE /apk-packages/:id with 409 APK_PACKAGE_IN_USE when referenced by a Script step', async () => {
      const mock_conn = {
        collection: jest.fn((col_name: string) => ({
          countDocuments: jest.fn(async () => (col_name === 'Script' ? 1 : 0)),
        })),
      } as unknown as Connection;

      const mock_apk_model = {
        findById: jest.fn(() => ({
          select: () => ({
            lean: async () => ({ _id: apk_id, file_path: 'uploads/apks/demo.apk' }),
          }),
        })),
        deleteOne: jest.fn(),
      } as unknown as Model<ApkPackageDocument>;

      const svc = new ApkPackagesService(mock_conn, mock_apk_model, new FilesService());

      await expect(svc.remove(String(apk_id))).rejects.toMatchObject({
        response: expect.objectContaining({ code: ERROR_CODES.APK_PACKAGE_IN_USE }),
      });
      expect(mock_apk_model.deleteOne).not.toHaveBeenCalled();
    });

    it('clones Script steps, checks active ApkPackage FK, and blocks DELETE with 409 SCRIPT_IN_USE', async () => {
      const mock_conn = {
        collection: jest.fn((col_name: string) => ({
          countDocuments: jest.fn(async () => (col_name === 'ExecutionJob' ? 2 : 0)),
        })),
      } as unknown as Connection;

      const mock_script_model = {
        findOne: jest.fn(() => ({ select: () => ({ lean: async () => null }) })),
        findById: jest.fn(() => ({
          select: () => ({
            lean: async () => ({
              _id: script_id,
              name: 'Kịch bản Gốc',
              description: 'Mô tả gốc',
              loop_count: 5,
              steps: [{ step_order: 1, name: 'Chờ', action_type: 'wait', delay_ms: 1000, on_error: 'continue' }],
              total_steps: 1,
            }),
          }),
        })),
        create: jest.fn(async (doc: Record<string, unknown>) => ({
          toObject: () => ({ _id: new Types.ObjectId(), ...doc }),
        })),
        deleteOne: jest.fn(),
      } as unknown as Model<ScriptDocument>;

      const mock_apk_model = {
        countDocuments: jest.fn(async () => 0),
      } as unknown as Model<ApkPackageDocument>;

      const svc = new ScriptsService(mock_conn, mock_script_model, mock_apk_model);

      // 1. Missing/locked APK in install_apk step -> 404 FOREIGN_KEY_NOT_FOUND
      await expect(
        svc.create({
          name: 'Kịch bản Cài APK Khóa',
          loop_count: 1,
          steps: [
            {
              step_order: 1,
              name: 'Cài APK',
              action_type: 'install_apk',
              apk_id: String(apk_id),
            },
          ],
        }),
      ).rejects.toThrow(NotFoundException);

      // 2. Clone script -> preserves loop_count & steps with "(Bản sao ...)"
      const cloned = await svc.clone_script(String(script_id));
      expect(String(cloned.name)).toContain('Kịch bản Gốc (Bản sao ');
      expect(cloned.loop_count).toBe(5);
      expect(cloned.total_steps).toBe(1);

      // 3. Delete script referenced by ExecutionJob -> 409 SCRIPT_IN_USE
      await expect(svc.remove(String(script_id))).rejects.toThrow(ConflictException);
      expect(mock_script_model.deleteOne).not.toHaveBeenCalled();
    });
  });
});
