/**
 * 错误消息管理器的单元测试
 */

import { describe, it, expect } from "@jest/globals";
import { getErrorMessage, getFullErrorMessage } from "../error-messages";
import { ErrorCode } from "../error-codes";

describe("错误消息管理器", () => {
  describe("错误消息获取", () => {
    it("应该返回所有错误码的消息", () => {
      Object.values(ErrorCode).forEach((code) => {
        const message = getErrorMessage(code);
        expect(message).toBeDefined();
        expect(typeof message).toBe("string");
        expect(message.length).toBeGreaterThan(0);
      });
    });

    it("应该支持上下文参数", () => {
      const message = getErrorMessage(ErrorCode.FILE_TOO_LARGE, {
        maxFileSize: 100 * 1024 * 1024, // 100MB
      });
      expect(message).toContain("100");
    });

    it("应该返回包含错误码的完整消息", () => {
      const fullMessage = getFullErrorMessage(ErrorCode.AUTH_FAILED);
      expect(fullMessage).toContain(ErrorCode.AUTH_FAILED);
      expect(fullMessage).toContain("认证失败");
    });
  });
});
