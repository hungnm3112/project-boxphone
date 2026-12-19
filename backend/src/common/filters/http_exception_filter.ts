import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import {
  ApiErrorBody,
  ApiErrorDetail,
  ERROR_CODES,
} from '../constants/error_codes';

interface ExceptionResponseShape {
  code?: string;
  message?: string | string[];
  details?: ApiErrorDetail[];
}

function resolve_default_error_code(status_code: number): string {
  switch (status_code) {
    case HttpStatus.BAD_REQUEST:
      return ERROR_CODES.VALIDATION_ERROR;
    case HttpStatus.UNAUTHORIZED:
      return ERROR_CODES.UNAUTHORIZED;
    case HttpStatus.FORBIDDEN:
      return ERROR_CODES.FORBIDDEN;
    case HttpStatus.NOT_FOUND:
      return ERROR_CODES.NOT_FOUND;
    case HttpStatus.CONFLICT:
      return ERROR_CODES.CONFLICT;
    case HttpStatus.TOO_MANY_REQUESTS:
      return ERROR_CODES.TOO_MANY_REQUESTS;
    case HttpStatus.BAD_GATEWAY:
      return ERROR_CODES.DEVICE_ADB_UNREACHABLE;
    case HttpStatus.GATEWAY_TIMEOUT:
      return ERROR_CODES.DEVICE_COMMAND_TIMEOUT;
    default:
      return ERROR_CODES.INTERNAL_SERVER_ERROR;
  }
}

/**
 * Global Exception Filter normalizing all HTTP & unhandled errors to `{ error: { code, message, details } }`.
 * Tuyệt đối không lặp trường `statusCode` trong JSON body và không lộ stack trace ở tầng 500.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status_code = HttpStatus.INTERNAL_SERVER_ERROR;
    let error_code: string = ERROR_CODES.INTERNAL_SERVER_ERROR;
    let message = 'Lỗi hệ thống bất ngờ, vui lòng thử lại sau';
    let details: ApiErrorDetail[] | undefined;

    if (exception instanceof HttpException) {
      status_code = exception.getStatus();
      error_code = resolve_default_error_code(status_code);
      const raw_res = exception.getResponse();

      if (typeof raw_res === 'string') {
        message = raw_res;
      } else if (typeof raw_res === 'object' && raw_res !== null) {
        const shaped = raw_res as ExceptionResponseShape;
        if (typeof shaped.code === 'string' && shaped.code.length > 0) {
          error_code = shaped.code;
        }
        if (Array.isArray(shaped.details) && shaped.details.length > 0) {
          details = shaped.details;
        }
        if (typeof shaped.message === 'string') {
          message = shaped.message;
        } else if (Array.isArray(shaped.message)) {
          message = 'Dữ liệu đầu vào không hợp lệ';
          if (!details) {
            details = shaped.message.map((msg) => ({
              field: 'payload',
              message: String(msg),
            }));
          }
        }
      }
    } else {
      this.logger.error(
        {
          method: request.method,
          url: request.url,
          err: exception instanceof Error ? exception.message : 'Unknown error',
          stack: exception instanceof Error ? exception.stack : undefined,
        },
        'Unhandled 500 server exception',
      );
    }

    const body: ApiErrorBody = {
      error: {
        code: error_code,
        message,
        ...(details && details.length > 0 ? { details } : {}),
      },
    };

    response.status(status_code).json(body);
  }
}
