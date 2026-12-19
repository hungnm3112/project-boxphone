import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

const FORBIDDEN_RESPONSE_KEYS = new Set(['password', 'unsign_search', '__v']);

function is_plain_record(val: unknown): val is Record<string, unknown> {
  if (typeof val !== 'object' || val === null) {
    return false;
  }
  if (val instanceof Date || Buffer.isBuffer(val)) {
    return false;
  }
  const proto = Object.getPrototypeOf(val);
  return proto === null || proto === Object.prototype;
}

/**
 * Recursively strip sensitive/internal DB fields (`password`, `unsign_search`, `__v`) before sending JSON.
 */
export function strip_forbidden_fields(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => strip_forbidden_fields(item));
  }

  if (typeof value === 'object' && value !== null) {
    // Nếu là Mongoose Document chưa .lean(), chuyển về object thuần trước khi lọc
    const maybe_doc = value as { toObject?: () => unknown; _bsontype?: string };
    if (maybe_doc._bsontype === 'ObjectId' || maybe_doc._bsontype === 'ObjectID') {
      return String(value);
    }
    if (typeof maybe_doc.toObject === 'function') {
      return strip_forbidden_fields(maybe_doc.toObject());
    }

    if (is_plain_record(value)) {
      const cleaned: Record<string, unknown> = {};
      for (const [key, nested_val] of Object.entries(value)) {
        if (FORBIDDEN_RESPONSE_KEYS.has(key)) {
          continue;
        }
        cleaned[key] = strip_forbidden_fields(nested_val);
      }
      return cleaned;
    }
  }

  return value;
}

/**
 * Global 2xx Response Interceptor wrapping output in `{ data: ... }` without `statusCode`.
 */
@Injectable()
export class TransformResponseInterceptor implements NestInterceptor {
  intercept(
    _context: ExecutionContext,
    next: CallHandler,
  ): Observable<{ data: unknown }> {
    return next.handle().pipe(
      map((payload: unknown) => {
        const sanitized = strip_forbidden_fields(payload);
        if (
          is_plain_record(sanitized) &&
          'data' in sanitized &&
          Object.keys(sanitized).length === 1
        ) {
          return { data: sanitized.data };
        }
        return { data: sanitized };
      }),
    );
  }
}
