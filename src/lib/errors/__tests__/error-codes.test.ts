/**
 * 错误码系统的单元测试
 */

import { describe, it, expect } from "@jest/globals";
import {
  ErrorCode,
  ErrorCategory,
  getErrorCodeFromHttpStatus,
  getErrorCodeDefinition,
  isRetryableError,
  ERROR_CODE_DEFINITIONS,
} from "../error-codes";

describe("错误码系统", () => {
  describe("错误码定义完整性", () => {
    it("所有错误码都应该有定义", () => {
      Object.values(ErrorCode).forEach((code) => {
        const definition = ERROR_CODE_DEFINITIONS[code];
        expect(definition).toBeDefined();
        expect(definition.code).toBe(code);
        expect(definition.category).toBeDefined();
        expect(typeof definition.retryable).toBe("boolean");
      });
    });

    it("可重试错误应该有正确的分类", () => {
      const retryableCodes = Object.values(ErrorCode).filter((code) =>
        isRetryableError(code)
      );

      retryableCodes.forEach((code) => {
        const definition = getErrorCodeDefinition(code);
        expect(definition.retryable).toBe(true);
        expect(definition.category).toBe(ErrorCategory.API);
      });
    });

    it("不可重试错误应该有正确的分类", () => {
      const nonRetryableCodes = Object.values(ErrorCode).filter(
        (code) => !isRetryableError(code)
      );

      nonRetryableCodes.forEach((code) => {
        const definition = getErrorCodeDefinition(code);
        expect(definition.retryable).toBe(false);
      });
    });
  });

  describe("HTTP 状态码映射", () => {
    it("应该正确映射 HTTP 状态码到错误码", () => {
      expect(getErrorCodeFromHttpStatus(400)).toBe(ErrorCode.CONTENT_FILTERED);
      expect(getErrorCodeFromHttpStatus(401)).toBe(ErrorCode.AUTH_FAILED);
      expect(getErrorCodeFromHttpStatus(402)).toBe(ErrorCode.QUOTA_EXCEEDED);
      expect(getErrorCodeFromHttpStatus(403)).toBe(ErrorCode.FORBIDDEN);
      expect(getErrorCodeFromHttpStatus(408)).toBe(ErrorCode.TIMEOUT);
      expect(getErrorCodeFromHttpStatus(429)).toBe(ErrorCode.RATE_LIMIT);
      expect(getErrorCodeFromHttpStatus(503)).toBe(ErrorCode.SERVICE_OVERLOAD);
      expect(getErrorCodeFromHttpStatus(507)).toBe(ErrorCode.DISK_FULL);
      expect(getErrorCodeFromHttpStatus(500)).toBe(ErrorCode.UNKNOWN_ERROR);
    });
  });
});
