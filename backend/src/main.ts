// Mở rộng libuv threadpool lên 16 luồng cho thư viện nén ảnh C++ sharp trên dàn 38+ máy
process.env.UV_THREADPOOL_SIZE ??= '16';

import {
  BadRequestException,
  ValidationError,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app_module';
import { ApiErrorDetail, ERROR_CODES } from './common/constants/error_codes';
import { HttpExceptionFilter } from './common/filters/http_exception_filter';
import { TransformResponseInterceptor } from './common/interceptors/transform_response_interceptor';

function flatten_validation_errors(
  errors: ValidationError[],
  parent_path = '',
): ApiErrorDetail[] {
  const details: ApiErrorDetail[] = [];

  for (const err of errors) {
    const field_path = parent_path
      ? `${parent_path}.${err.property}`
      : err.property;

    if (err.constraints) {
      for (const message of Object.values(err.constraints)) {
        details.push({ field: field_path, message });
      }
    }
    if (err.children && err.children.length > 0) {
      details.push(...flatten_validation_errors(err.children, field_path));
    }
  }

  return details;
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const pino_logger = app.get(Logger);
  app.useLogger(pino_logger);

  const config_service = app.get(ConfigService);
  const port = Number(config_service.get<string>('PORT') ?? '1860');
  const raw_origins =
    config_service.get<string>('ALLOWED_ORIGINS') ??
    'http://localhost:1300,http://127.0.0.1:1300,http://192.168.1.71:1300';
  const allowed_origins = raw_origins
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  app.use(helmet());
  app.enableCors({
    origin: allowed_origins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  });

  app.setGlobalPrefix('api/v1');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (validation_errors: ValidationError[]) => {
        const details = flatten_validation_errors(validation_errors);
        return new BadRequestException({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Dữ liệu đầu vào không hợp lệ',
          details,
        });
      },
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new TransformResponseInterceptor());

  await app.listen(port, '0.0.0.0');
  pino_logger.log(
    `BoxPhone Backend API listening on http://0.0.0.0:${port}/api/v1`,
  );
}

void bootstrap();
