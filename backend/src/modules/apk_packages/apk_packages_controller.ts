import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { PERMISSIONS } from '../../common/constants/permissions';
import { Permissions } from '../../common/decorators/auth_decorators';
import { BasePaginationQueryDto } from '../../common/dto/pagination_query.dto';
import { UpdateStatusDto } from '../../common/dto/update-status.dto';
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
import {
  APK_MULTER_OPTIONS,
  CleanupUploadedApkInterceptor,
} from '../files/apk_upload_options';
import { ApkPackagesService } from './apk_packages_service';
import { CreateApkPackageDto } from './dto/create-apk-package.dto';
import { UpdateApkPackageDto } from './dto/update-apk-package.dto';

@Controller('apk-packages')
export class ApkPackagesController {
  constructor(private readonly apk_packages_service: ApkPackagesService) {}

  // [API #26] Route tĩnh /lookup bắt buộc đặt phía trên route động /:id
  @Permissions(PERMISSIONS.APK_PACKAGES_READ)
  @Get('lookup')
  async lookup(): Promise<ApkPackageLookupItem[]> {
    return this.apk_packages_service.lookup();
  }

  // [API #27] Danh sách phân trang kho ứng dụng APK
  @Permissions(PERMISSIONS.APK_PACKAGES_READ)
  @Get()
  async find_all(
    @Query() query: BasePaginationQueryDto,
  ): Promise<PaginatedList<ApkPackageItem>> {
    return this.apk_packages_service.find_all(query);
  }

  // [API #28] Upload gói cài đặt .apk mới (multipart/form-data tối đa 300MB)
  @Permissions(PERMISSIONS.APK_PACKAGES_WRITE)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('file', APK_MULTER_OPTIONS),
    CleanupUploadedApkInterceptor,
  )
  async create(
    @Body() dto: CreateApkPackageDto,
    @UploadedFile() file?: UploadedDiskFile,
  ): Promise<ApkPackageItem> {
    return this.apk_packages_service.create(dto, file);
  }

  // [API #29] Chi tiết gói APK
  @Permissions(PERMISSIONS.APK_PACKAGES_READ)
  @Get(':id')
  async find_one(@Param('id') id: string): Promise<ApkPackageItem> {
    return this.apk_packages_service.find_one(id);
  }

  // [API #30] Cập nhật thông tin metadata gói APK
  @Permissions(PERMISSIONS.APK_PACKAGES_WRITE)
  @Put(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateApkPackageDto,
  ): Promise<ApkPackageItem> {
    return this.apk_packages_service.update(id, dto);
  }

  // [API #31] Khóa mềm / Mở khóa gói APK
  @Permissions(PERMISSIONS.APK_PACKAGES_WRITE)
  @Put(':id/status')
  async update_status(
    @Param('id') id: string,
    @Body() dto: UpdateStatusDto,
  ): Promise<StatusUpdateResult> {
    return this.apk_packages_service.update_status(id, dto);
  }

  // [API #32] Xóa cứng gói APK (chặn 409 APK_PACKAGE_IN_USE nếu đang được tham chiếu)
  @Permissions(PERMISSIONS.APK_PACKAGES_DELETE)
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string): Promise<DeleteActionResult> {
    return this.apk_packages_service.remove(id);
  }
}
