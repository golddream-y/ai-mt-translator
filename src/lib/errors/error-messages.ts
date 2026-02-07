/**
 * 错误消息统一管理器
 * 集中管理所有错误消息，支持国际化扩展
 */

import { ErrorCode } from "./error-codes";

export interface ErrorMessageContext {
  fileSize?: number;
  maxFileSize?: number;
  pageCount?: number;
  maxPages?: number;
  [key: string]: any;
}

/**
 * 错误消息映射（中文）
 */
const ERROR_MESSAGES_ZH: Record<ErrorCode, string | ((context?: ErrorMessageContext) => string)> = {
  // 验证错误
  [ErrorCode.FILE_TOO_LARGE]: (context) => {
    const maxSizeMB = context?.maxFileSize
      ? Math.round(context.maxFileSize / 1024 / 1024)
      : 50;
    return `文件大小超过 ${maxSizeMB}MB 限制。请压缩 PDF 或分割为多个文件。`;
  },
  [ErrorCode.TOO_MANY_PAGES]: (context) => {
    const maxPages = context?.maxPages || 200;
    return `文件页数超过 ${maxPages} 页限制。请分割为多个文件。`;
  },
  [ErrorCode.ENCRYPTED_PDF]: "无法处理加密的 PDF。请先解密文件。",
  [ErrorCode.CORRUPTED_FILE]: "文件已损坏或格式无效。请检查文件完整性。",
  [ErrorCode.INVALID_FORMAT]: "文件格式无效。仅支持 PDF 格式。",

  // API 错误
  [ErrorCode.RATE_LIMIT]: "API 请求过于频繁，正在自动重试...",
  [ErrorCode.SERVICE_OVERLOAD]: "服务暂时过载，正在自动重试...",
  [ErrorCode.TIMEOUT]: "请求超时，正在自动重试...",
  [ErrorCode.AUTH_FAILED]: "API 认证失败。请检查 API 密钥配置。",
  [ErrorCode.FORBIDDEN]: "API 访问被拒绝。请检查 API 密钥权限。",
  [ErrorCode.QUOTA_EXCEEDED]: "API 配额已用尽。请充值后重试。",
  [ErrorCode.CONTENT_FILTERED]: "部分内容被过滤，已跳过该块。",

  // 系统错误
  [ErrorCode.DISK_FULL]: "服务器存储空间不足。请稍后重试。",
  [ErrorCode.MEMORY_ERROR]: "服务器内存不足。请稍后重试或减少并发数。",
  [ErrorCode.FILE_SYSTEM_ERROR]: "文件系统错误。请稍后重试。",

  // 取消错误
  [ErrorCode.USER_CANCELLED]: "任务已被用户取消。",
  [ErrorCode.TIMEOUT_CANCELLED]: "任务因超时被取消。",

  // 未知错误
  [ErrorCode.UNKNOWN_ERROR]: "发生未知错误。请联系技术支持。",
};

/**
 * 获取错误消息
 */
export function getErrorMessage(
  code: ErrorCode,
  context?: ErrorMessageContext
): string {
  const message = ERROR_MESSAGES_ZH[code];

  if (typeof message === "function") {
    return message(context);
  }

  return message;
}

/**
 * 获取完整的错误信息（包含错误码）
 */
export function getFullErrorMessage(
  code: ErrorCode,
  context?: ErrorMessageContext
): string {
  const message = getErrorMessage(code, context);
  return `[${code}] ${message}`;
}
