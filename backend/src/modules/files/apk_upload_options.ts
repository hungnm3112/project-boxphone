import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { unlink } from 'fs/promises';
import { extname } from 'path';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ERROR_CODES } from '../../common/constants/error_codes';
import {
  MAX_APK_FILE_SIZE_BYTES,
  UploadedDiskFile,
} from '../../types/automation_types';
import { resolve_apk_storage_root } from './files_service';

/**
 * Streams incoming `.apk` multipart uploads directly to disk (`uploads/apks/*`)
 * so even 300MB APK uploads consume ~0 MB of Node.js Heap RAM.
 */
export const APK_MULTER_OPTIONS: MulterOptions = {
  dest: resolve_apk_storage_root(),
  limits: {
    fileSize: MAX_APK_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = extname(file.originalname || '').toLowerCase();
    if (ext !== '.apk') {
      cb(
        new BadRequestException({
          code: ERROR_CODES.INVALID_APK_FILE,
          message: 'Chỉ cho phép tải lên tệp cài đặt Android có đuôi .apk',
          details: [{ field: 'file', message: 'Định dạng tệp phải là .apk' }],
        }),
        false,
      );
      return;
    }
    cb(null, true);
  },
};

/**
 * Guarantees orphan `.apk.part` temp files on disk are deleted immediately if
 * `ValidationPipe` or downstream handlers reject the multipart request.
 */
@Injectable()
export class CleanupUploadedApkInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      catchError((err: unknown) => {
        const req = context
          .switchToHttp()
          .getRequest<{ file?: UploadedDiskFile }>();
        const temp_path = req?.file?.path;
        if (temp_path) {
          void unlink(temp_path).catch(() => undefined);
        }
        if (
          err instanceof Error &&
          err.name === 'PayloadTooLargeError'
        ) {
          return throwError(
            () =>
              new BadRequestException({
                code: ERROR_CODES.INVALID_APK_FILE,
                message: 'Kích thước tệp .apk vượt quá giới hạn tối đa 300MB',
                details: [{ field: 'file', message: 'Tệp .apk tối đa 300MB' }],
              }),
          );
        }
        return throwError(() => err);
      }),
    );
  }
}
