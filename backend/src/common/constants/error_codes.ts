/**
 * Centralized 8-layer error code constants matching md/analysis/6-api-specification.md.
 */
export const ERROR_CODES = {
  // Layer 1: 401 Authentication
  UNAUTHORIZED: 'UNAUTHORIZED',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  INVALID_REFRESH_TOKEN: 'INVALID_REFRESH_TOKEN',
  WRONG_PASSWORD: 'WRONG_PASSWORD',

  // Layer 2: 403 Authorization & Account Status
  FORBIDDEN: 'FORBIDDEN',
  ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',
  CANNOT_LOCK_SELF: 'CANNOT_LOCK_SELF',

  // Layer 3: 400 Validation & Input Format
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  INVALID_OBJECT_ID: 'INVALID_OBJECT_ID',
  INVALID_APK_FILE: 'INVALID_APK_FILE',

  // Layer 4: 404 Resource & Foreign Key Not Found
  NOT_FOUND: 'NOT_FOUND',
  FOREIGN_KEY_NOT_FOUND: 'FOREIGN_KEY_NOT_FOUND',

  // Layer 5: 409 Uniqueness & Referential Integrity
  CONFLICT: 'CONFLICT',
  DUPLICATE_VALUE: 'DUPLICATE_VALUE',
  DUPLICATE_SCRIPT_NAME: 'DUPLICATE_SCRIPT_NAME',
  DEVICE_IN_USE: 'DEVICE_IN_USE',
  DEVICE_GROUP_IN_USE: 'DEVICE_GROUP_IN_USE',
  APK_PACKAGE_IN_USE: 'APK_PACKAGE_IN_USE',
  SCRIPT_IN_USE: 'SCRIPT_IN_USE',
  DEVICE_ALREADY_BUSY: 'DEVICE_ALREADY_BUSY',
  JOB_ALREADY_FINISHED: 'JOB_ALREADY_FINISHED',

  // Layer 6: 429 Rate Limiting
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',

  // Layer 7: 502 / 504 Hardware ADB & External Gateway
  DEVICE_ADB_UNREACHABLE: 'DEVICE_ADB_UNREACHABLE',
  DEVICE_COMMAND_TIMEOUT: 'DEVICE_COMMAND_TIMEOUT',

  // Layer 8: 500 Internal Server Error
  INTERNAL_SERVER_ERROR: 'INTERNAL_SERVER_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
}
