import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ApkPackagesModule } from '../apk_packages/apk_packages_module';
import { Script, ScriptSchema } from './schemas/script_schema';
import { ScriptsController } from './scripts_controller';
import { ScriptsService } from './scripts_service';

@Module({
  imports: [
    ApkPackagesModule,
    MongooseModule.forFeature([{ name: Script.name, schema: ScriptSchema }]),
  ],
  controllers: [ScriptsController],
  providers: [ScriptsService],
  exports: [ScriptsService, MongooseModule],
})
export class ScriptsModule {}
