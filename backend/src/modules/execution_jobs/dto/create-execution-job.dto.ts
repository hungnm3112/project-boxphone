import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsMongoId,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';
import {
  EXECUTION_JOB_TYPES,
  ExecutionJobType,
} from '../schemas/execution_job_schema';

export class CreateExecutionJobDto {
  @IsString({ message: 'Loại tác vụ (job_type) phải là chuỗi ký tự' })
  @IsIn(EXECUTION_JOB_TYPES, {
    message: 'job_type chỉ nhận: run_script hoặc install_apk',
  })
  job_type!: ExecutionJobType;

  @ValidateIf((o: CreateExecutionJobDto) => o.job_type === 'run_script')
  @IsMongoId({ message: 'script_id bắt buộc là ObjectId hợp lệ khi chạy kịch bản' })
  script_id?: string | null;

  @ValidateIf((o: CreateExecutionJobDto) => o.job_type === 'install_apk')
  @IsMongoId({ message: 'apk_id bắt buộc là ObjectId hợp lệ khi cài đặt APK' })
  apk_id?: string | null;

  @IsOptional()
  @ValidateIf((_o: CreateExecutionJobDto, val: unknown) => val !== null && val !== undefined && val !== '')
  @IsMongoId({ message: 'group_id phải là ObjectId hợp lệ' })
  group_id?: string | null;

  @IsOptional()
  @IsArray({ message: 'target_device_ids phải là mảng danh sách ObjectId' })
  @ArrayMaxSize(60, { message: 'Tối đa 60 thiết bị trong 1 phiên thực thi' })
  @IsMongoId({ each: true, message: 'Mỗi phần tử trong target_device_ids phải là ObjectId' })
  target_device_ids?: string[];
}

export class StopExecutionJobDto {
  @IsString({ message: 'job_status phải là chuỗi' })
  @IsIn(['stopped'], {
    message: 'Chỉ hỗ trợ chuyển trạng thái khẩn cấp sang stopped',
  })
  job_status!: 'stopped';
}
