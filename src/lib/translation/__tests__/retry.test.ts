/**
 * 重试处理器的属性测试
 */

import { describe, it, expect, jest } from "@jest/globals";
import {
  ExponentialBackoffRetryHandler,
  RetryOptions,
} from "../retry";
import { ErrorCode } from "@/lib/errors/error-codes";

describe("重试处理器 - 属性测试", () => {
  const retryHandler = new ExponentialBackoffRetryHandler();

  const defaultOptions: RetryOptions = {
    maxRetries: 3,
    initialDelay: 1000,
    maxDelay: 30000,
    backoffMultiplier: 2,
    retryableErrors: [ErrorCode.RATE_LIMIT, ErrorCode.SERVICE_OVERLOAD, ErrorCode.TIMEOUT],
  };

  describe("属性 12：可重试错误执行重试", () => {
    it("应该对可重试错误执行重试", async () => {
      let attemptCount = 0;
      const fn = jest.fn(async () => {
        attemptCount++;
        if (attemptCount < 3) {
          const error: any = new Error("Rate limit");
          error.status = 429;
          throw error;
        }
        return "success";
      });

      const result = await retryHandler.execute(fn, {
        ...defaultOptions,
        initialDelay: 10, // 使用很小的延迟以便测试快速完成
        maxDelay: 100,
      });

      expect(result).toBe("success");
      expect(fn).toHaveBeenCalledTimes(3);
    });

    it("应该使用指数退避策略", async () => {
      let attemptCount = 0;
      const fn = jest.fn(async () => {
        attemptCount++;
        if (attemptCount < 2) {
          const error: any = new Error("Service overload");
          error.status = 503;
          throw error;
        }
        return "success";
      });

      const startTime = Date.now();
      await retryHandler.execute(fn, {
        ...defaultOptions,
        initialDelay: 10, // 使用很小的延迟以便测试快速完成
        maxDelay: 100,
      });
      const endTime = Date.now();
      const totalTime = endTime - startTime;

      // 验证有延迟（至少应该等待一次重试）
      expect(totalTime).toBeGreaterThan(5); // 至少等待 5ms
      expect(fn).toHaveBeenCalledTimes(2);
    });
  });

  describe("属性 13：不可重试错误立即失败", () => {
    it("应该对不可重试错误立即失败", async () => {
      const fn = jest.fn(async () => {
        const error: any = new Error("Authentication failed");
        error.status = 401;
        throw error;
      });

      await expect(retryHandler.execute(fn, defaultOptions)).rejects.toThrow();
      expect(fn).toHaveBeenCalledTimes(1); // 只调用一次，不重试
    });

    it("应该对配额超限错误立即失败", async () => {
      const fn = jest.fn(async () => {
        const error: any = new Error("Quota exceeded");
        error.status = 402;
        throw error;
      });

      await expect(retryHandler.execute(fn, defaultOptions)).rejects.toThrow();
      expect(fn).toHaveBeenCalledTimes(1);
    });
  });

  describe("属性 14：内容过滤错误跳过块", () => {
    it("应该识别内容过滤错误", async () => {
      const fn = jest.fn(async () => {
        const error: any = new Error("Content filtered");
        error.status = 400;
        throw error;
      });

      await expect(retryHandler.execute(fn, defaultOptions)).rejects.toThrow();
      // 内容过滤错误不应该重试
      expect(fn).toHaveBeenCalledTimes(1);
    });
  });

  describe("属性 15：错误代码映射到用户消息", () => {
    it("应该正确映射错误代码", async () => {
      const testCases = [
        { status: 429, expectedCode: ErrorCode.RATE_LIMIT },
        { status: 503, expectedCode: ErrorCode.SERVICE_OVERLOAD },
        { status: 408, expectedCode: ErrorCode.TIMEOUT },
        { status: 401, expectedCode: ErrorCode.AUTH_FAILED },
        { status: 403, expectedCode: ErrorCode.FORBIDDEN },
        { status: 402, expectedCode: ErrorCode.QUOTA_EXCEEDED },
      ];

      for (const testCase of testCases) {
        const fn = jest.fn(async () => {
          const error: any = new Error("Error");
          error.status = testCase.status;
          throw error;
        });

        try {
          await retryHandler.execute(fn, {
            ...defaultOptions,
            initialDelay: 1, // 使用很小的延迟
            maxDelay: 10,
          });
          // 如果成功（不应该发生），测试失败
          expect(true).toBe(false);
        } catch (error: any) {
          expect(error.errorCode).toBe(testCase.expectedCode);
        }
      }
    }, 10000); // 增加超时时间到 10 秒
  });
});
