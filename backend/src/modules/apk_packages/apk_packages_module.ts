import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FilesModule } from '../files/files_module';
import { ApkPackagesController } from './apk_packages_controller';
import { ApkPackagesService } from './apk_packages_service';
import { ApkPackage, ApkPackageSchema } from './schemas/apk_package_schema';

@Module({
  imports: [
    FilesModule,
    MongooseModule.forFeature([
      { name: ApkPackage.name, schema: ApkPackageSchema },
    ]),
  ],
  controllers: [ApkPackagesController],
  providers: [ApkPackagesService],
  exports: [ApkPackagesService, MongooseModule],
})
export class ApkPackagesModule {}
