/**
 * 指数退避重试处理器
 * 处理 API 调用失败和重试逻辑
 */

import {
  ErrorCode,
  getErrorCodeFromHttpStatus,
  isRetryableError,
  getErrorCodeDefinition,
} from "@/lib/errors/error-codes";
import { logger } from "@/lib/errors/logger";

export interface RetryHandler {
  execute<T>(
    fn: () => Promise<T>,
    options: RetryOptions
  ): Promise<T>;
}

export type RetryLogCallback = (
  level: "info" | "warn" | "error",
  message: string,
  details?: Record<string, any>
) => void;

export interface RetryOptions {
  maxRetries: number;
  initialDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
  retryableErrors: ErrorCode[];
  /** 可选上下文，会合并进重试相关日志（如 chunkId 便于排查是哪个块在重试） */
  context?: Record<string, any>;
  /** 可选：推送到前台日志（如 SSE 运行日志面板） */
  onLog?: RetryLogCallback;
}

export class ExponentialBackoffRetryHandler implements RetryHandler {
  /**
   * 执行带重试的函数
   */
  async execute<T>(
    fn: () => Promise<T>,
    options: RetryOptions
  ): Promise<T> {
    let lastError: any;
    let lastErrorCode: ErrorCode | null = null;

    for (let attempt = 0; attempt <= options.maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error: any) {
        lastError = error;

        // 从错误中提取错误码
        const errorCode = this.extractErrorCode(error);
        lastErrorCode = errorCode;

        // 检查是否可重试
        if (!this.shouldRetry(errorCode, options.retryableErrors)) {
          const details = { ...options.context, errorCode, attempt, error: error.message };
          logger.error("不可重试的错误", details);
          const msg = options.context?.chunkId
            ? `块 ${options.context.chunkId} 遇到不可重试错误: ${error.message}`
            : `不可重试的错误: ${error.message}`;
          options.onLog?.("error", msg, details);
          throw this.createRetryError(error, errorCode, attempt);
        }

        // 最后一次尝试失败
        if (attempt === options.maxRetries) {
          const details = { ...options.context, errorCode, attempt, maxRetries: options.maxRetries };
          logger.error("重试次数已达上限", details);
          const msg = options.context?.chunkId
            ? `块 ${options.context.chunkId} 重试次数已达上限（${attempt + 1} 次）`
            : `重试次数已达上限（${attempt + 1} 次）`;
          options.onLog?.("error", msg, details);
          throw this.createRetryError(error, errorCode, attempt);
        }

        // 计算延迟时间
        const delay = this.calculateDelay(
          attempt,
          options.initialDelay,
          options.maxDelay,
          options.backoffMultiplier
        );

        const retryDetails = {
          ...options.context,
          errorCode,
          attempt: attempt + 1,
          maxRetries: options.maxRetries,
          delayMs: delay,
        };
        logger.warn("重试中", retryDetails);
        const reason = errorCode === ErrorCode.RATE_LIMIT ? "限流" : "服务过载";
        const retryMsg = options.context?.chunkId
          ? `块 ${options.context.chunkId} 因${reason}重试中（第 ${attempt + 1} 次，${delay}ms 后重试）`
          : `重试中（第 ${attempt + 1} 次，${delay}ms 后重试）`;
        options.onLog?.("warn", retryMsg, retryDetails);

        await this.sleep(delay);
      }
    }

    // 理论上不会到达这里
    throw lastError;
  }

  /**
   * 从错误中提取错误码
   */
  private extractErrorCode(error: any): ErrorCode {
    // 如果错误对象已经有 errorCode 属性
    if (error.errorCode) {
      return error.errorCode;
    }

    // 优先检查错误消息（OpenAI SDK 的超时错误）
    if (error.message) {
      const message = error.message.toLowerCase();
      if (message.includes("timeout") || message.includes("timed out") || message.includes("408")) {
        return ErrorCode.TIMEOUT;
      }
      if (message.includes("rate limit") || message.includes("429")) {
        return ErrorCode.RATE_LIMIT;
      }
      if (message.includes("quota") || message.includes("402")) {
        return ErrorCode.QUOTA_EXCEEDED;
      }
    }

    // 检查 OpenAI SDK 特定的错误类型
    if (error.constructor?.name === 'APIConnectionTimeoutError' || 
        error.constructor?.name === 'Timeout') {
      return ErrorCode.TIMEOUT;
    }

    // 如果错误对象有 status 或 statusCode 属性（HTTP 错误）
    if (error.status || error.statusCode) {
      return getErrorCodeFromHttpStatus(error.status || error.statusCode);
    }

    // 默认返回未知错误
    return ErrorCode.UNKNOWN_ERROR;
  }

  /**
   * 判断是否应该重试
   */
  private shouldRetry(
    errorCode: ErrorCode,
    retryableErrors: ErrorCode[]
  ): boolean {
    // 检查是否在可重试错误列表中
    if (retryableErrors.includes(errorCode)) {
      return true;
    }

    // 检查错误码定义中的 retryable 属性
    return isRetryableError(errorCode);
  }

  /**
   * 计算延迟时间（指数退避）
   */
  private calculateDelay(
    attempt: number,
    initialDelay: number,
    maxDelay: number,
    multiplier: number
  ): number {
    const delay = initialDelay * Math.pow(multiplier, attempt);
    return Math.min(delay, maxDelay);
  }

  /**
   * 创建重试错误对象
   */
  private createRetryError(
    originalError: any,
    errorCode: ErrorCode,
    attempt: number
  ): any {
    const errorDef = getErrorCodeDefinition(errorCode);
    const retryError = new Error(originalError.message || "重试失败");
    (retryError as any).errorCode = errorCode;
    (retryError as any).httpStatus = errorDef.httpStatus;
    (retryError as any).retryable = errorDef.retryable;
    (retryError as any).attempts = attempt + 1;
    (retryError as any).originalError = originalError;
    return retryError;
  }

  /**
   * 睡眠函数
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// 导出默认实例
export const retryHandler = new ExponentialBackoffRetryHandler();
