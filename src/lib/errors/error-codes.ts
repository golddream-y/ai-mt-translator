/**
 * 错误码系统
 * 定义完整的错误码枚举和错误分类
 */

export enum ErrorCategory {
  VALIDATION = "validation",
  API = "api",
  SYSTEM = "system",
  CANCELLATION = "cancellation",
  UNKNOWN = "unknown",
}

export interface ErrorCodeDefinition {
  code: string;
  httpStatus?: number;
  retryable: boolean;
  category: ErrorCategory;
}

/**
 * 错误码枚举
 */
export enum ErrorCode {
  // 验证错误
  FILE_TOO_LARGE = "FILE_TOO_LARGE",
  TOO_MANY_PAGES = "TOO_MANY_PAGES",
  ENCRYPTED_PDF = "ENCRYPTED_PDF",
  CORRUPTED_FILE = "CORRUPTED_FILE",
  INVALID_FORMAT = "INVALID_FORMAT",

  // API 错误
  RATE_LIMIT = "RATE_LIMIT",
  SERVICE_OVERLOAD = "SERVICE_OVERLOAD",
  TIMEOUT = "TIMEOUT",
  AUTH_FAILED = "AUTH_FAILED",
  FORBIDDEN = "FORBIDDEN",
  QUOTA_EXCEEDED = "QUOTA_EXCEEDED",
  CONTENT_FILTERED = "CONTENT_FILTERED",

  // 系统错误
  DISK_FULL = "DISK_FULL",
  MEMORY_ERROR = "MEMORY_ERROR",
  FILE_SYSTEM_ERROR = "FILE_SYSTEM_ERROR",

  // 取消错误
  USER_CANCELLED = "USER_CANCELLED",
  TIMEOUT_CANCELLED = "TIMEOUT_CANCELLED",

  // 未知错误
  UNKNOWN_ERROR = "UNKNOWN_ERROR",
}

/**
 * 错误码定义映射
 */
export const ERROR_CODE_DEFINITIONS: Record<ErrorCode, ErrorCodeDefinition> = {
  // 验证错误
  [ErrorCode.FILE_TOO_LARGE]: {
    code: ErrorCode.FILE_TOO_LARGE,
    httpStatus: 400,
    retryable: false,
    category: ErrorCategory.VALIDATION,
  },
  [ErrorCode.TOO_MANY_PAGES]: {
    code: ErrorCode.TOO_MANY_PAGES,
    httpStatus: 400,
    retryable: false,
    category: ErrorCategory.VALIDATION,
  },
  [ErrorCode.ENCRYPTED_PDF]: {
    code: ErrorCode.ENCRYPTED_PDF,
    httpStatus: 400,
    retryable: false,
    category: ErrorCategory.VALIDATION,
  },
  [ErrorCode.CORRUPTED_FILE]: {
    code: ErrorCode.CORRUPTED_FILE,
    httpStatus: 400,
    retryable: false,
    category: ErrorCategory.VALIDATION,
  },
  [ErrorCode.INVALID_FORMAT]: {
    code: ErrorCode.INVALID_FORMAT,
    httpStatus: 400,
    retryable: false,
    category: ErrorCategory.VALIDATION,
  },

  // API 错误
  [ErrorCode.RATE_LIMIT]: {
    code: ErrorCode.RATE_LIMIT,
    httpStatus: 429,
    retryable: true,
    category: ErrorCategory.API,
  },
  [ErrorCode.SERVICE_OVERLOAD]: {
    code: ErrorCode.SERVICE_OVERLOAD,
    httpStatus: 503,
    retryable: true,
    category: ErrorCategory.API,
  },
  [ErrorCode.TIMEOUT]: {
    code: ErrorCode.TIMEOUT,
    httpStatus: 408,
    retryable: true,
    category: ErrorCategory.API,
  },
  [ErrorCode.AUTH_FAILED]: {
    code: ErrorCode.AUTH_FAILED,
    httpStatus: 401,
    retryable: false,
    category: ErrorCategory.API,
  },
  [ErrorCode.FORBIDDEN]: {
    code: ErrorCode.FORBIDDEN,
    httpStatus: 403,
    retryable: false,
    category: ErrorCategory.API,
  },
  [ErrorCode.QUOTA_EXCEEDED]: {
    code: ErrorCode.QUOTA_EXCEEDED,
    httpStatus: 402,
    retryable: false,
    category: ErrorCategory.API,
  },
  [ErrorCode.CONTENT_FILTERED]: {
    code: ErrorCode.CONTENT_FILTERED,
    httpStatus: 400,
    retryable: false,
    category: ErrorCategory.API,
  },

  // 系统错误
  [ErrorCode.DISK_FULL]: {
    code: ErrorCode.DISK_FULL,
    httpStatus: 507,
    retryable: false,
    category: ErrorCategory.SYSTEM,
  },
  [ErrorCode.MEMORY_ERROR]: {
    code: ErrorCode.MEMORY_ERROR,
    httpStatus: 500,
    retryable: false,
    category: ErrorCategory.SYSTEM,
  },
  [ErrorCode.FILE_SYSTEM_ERROR]: {
    code: ErrorCode.FILE_SYSTEM_ERROR,
    httpStatus: 500,
    retryable: false,
    category: ErrorCategory.SYSTEM,
  },

  // 取消错误
  [ErrorCode.USER_CANCELLED]: {
    code: ErrorCode.USER_CANCELLED,
    retryable: false,
    category: ErrorCategory.CANCELLATION,
  },
  [ErrorCode.TIMEOUT_CANCELLED]: {
    code: ErrorCode.TIMEOUT_CANCELLED,
    retryable: false,
    category: ErrorCategory.CANCELLATION,
  },

  // 未知错误
  [ErrorCode.UNKNOWN_ERROR]: {
    code: ErrorCode.UNKNOWN_ERROR,
    httpStatus: 500,
    retryable: false,
    category: ErrorCategory.UNKNOWN,
  },
};

/**
 * 从 HTTP 状态码获取错误码
 */
export function getErrorCodeFromHttpStatus(status: number): ErrorCode {
  switch (status) {
    case 400:
      return ErrorCode.CONTENT_FILTERED;
    case 401:
      return ErrorCode.AUTH_FAILED;
    case 402:
      return ErrorCode.QUOTA_EXCEEDED;
    case 403:
      return ErrorCode.FORBIDDEN;
    case 408:
      return ErrorCode.TIMEOUT;
    case 429:
      return ErrorCode.RATE_LIMIT;
    case 503:
      return ErrorCode.SERVICE_OVERLOAD;
    case 507:
      return ErrorCode.DISK_FULL;
    default:
      return ErrorCode.UNKNOWN_ERROR;
  }
}

/**
 * 获取错误码定义
 */
export function getErrorCodeDefinition(
  code: ErrorCode
): ErrorCodeDefinition {
  return ERROR_CODE_DEFINITIONS[code];
}

/**
 * 检查错误是否可重试
 */
export function isRetryableError(code: ErrorCode): boolean {
  return ERROR_CODE_DEFINITIONS[code].retryable;
}
