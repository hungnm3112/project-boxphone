import { Module } from '@nestjs/common';
import { CleanupUploadedApkInterceptor } from './apk_upload_options';
import { FilesService } from './files_service';

@Module({
  providers: [FilesService, CleanupUploadedApkInterceptor],
  exports: [FilesService, CleanupUploadedApkInterceptor],
})
export class FilesModule {}
