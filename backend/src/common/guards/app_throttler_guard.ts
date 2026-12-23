import { ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerLimitDetail } from '@nestjs/throttler';
import { ERROR_CODES } from '../constants/error_codes';

/**
 * Custom ThrottlerGuard normalizing 429 error response to our 8-layer error contract.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected async throwThrottlingException(
    _context: ExecutionContext,
    _throttler_limit_detail: ThrottlerLimitDetail,
  ): Promise<void> {
    throw new HttpException(
      {
        code: ERROR_CODES.TOO_MANY_REQUESTS,
        message: 'Tần suất gọi API vượt quá giới hạn cho phép, vui lòng thử lại sau',
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
