/**
 * 环境配置加载器的属性测试
 */

import { describe, it, expect, beforeEach } from "@jest/globals";
import { getEnvConfig, resetConfigCache, validateConfig } from "../env";
import { ParseMode } from "@/types/pdf";

describe("环境配置加载器", () => {
  beforeEach(() => {
    resetConfigCache();
    // 清理环境变量
    delete process.env.TRANSLATION_BASE_URL;
    delete process.env.TRANSLATION_API_KEY;
    delete process.env.TRANSLATION_MODEL;
    delete process.env.VISION_BASE_URL;
    delete process.env.VISION_API_KEY;
    delete process.env.VISION_MODEL;
  });

  describe("环境变量验证完整性", () => {
    it("应该拒绝缺少必需环境变量的配置", () => {
      // 缺少 TRANSLATION_API_KEY
      expect(() => {
        getEnvConfig();
      }).toThrow();
    });

    it("应该接受所有必需环境变量的配置", () => {
      process.env.TRANSLATION_BASE_URL = "https://api.openai.com/v1";
      process.env.TRANSLATION_API_KEY = "test-key";
      process.env.TRANSLATION_MODEL = "gpt-4";
      process.env.VISION_BASE_URL = "https://api.openai.com/v1";
      process.env.VISION_API_KEY = "test-key";
      process.env.VISION_MODEL = "gpt-4-vision";

      const config = getEnvConfig();
      expect(config).toBeDefined();
      expect(config.translation.apiKey).toBe("test-key");
      expect(config.vision.apiKey).toBe("test-key");
    });

    it("应该使用默认值当环境变量未设置时", () => {
      process.env.TRANSLATION_API_KEY = "test-key";
      process.env.VISION_API_KEY = "test-key";

      const config = getEnvConfig();
      expect(config.translation.baseURL).toBe("https://api.openai.com/v1");
      expect(config.translation.modelName).toBe("gpt-4");
      expect(config.chunking.minSize).toBe(2000);
      expect(config.chunking.maxSize).toBe(3000);
      expect(config.chunking.overlap).toBe(200);
      expect(config.concurrency.maxConcurrent).toBe(3);
    });

    it("应该正确解析 parseMode", () => {
      process.env.TRANSLATION_API_KEY = "test-key";
      process.env.VISION_API_KEY = "test-key";
      process.env.DEFAULT_PARSE_MODE = "fast";

      const config = getEnvConfig();
      expect(config.defaults.parseMode).toBe(ParseMode.FAST);
    });

    it("应该支持可选的 Agent 模型配置", () => {
      process.env.TRANSLATION_API_KEY = "test-key";
      process.env.VISION_API_KEY = "test-key";
      process.env.AGENT_BASE_URL = "https://api.openai.com/v1";
      process.env.AGENT_API_KEY = "agent-key";
      process.env.AGENT_MODEL = "gpt-4";

      const config = getEnvConfig();
      expect(config.agent).toBeDefined();
      expect(config.agent?.apiKey).toBe("agent-key");
    });

    it("应该验证配置完整性", () => {
      process.env.TRANSLATION_API_KEY = "test-key";
      process.env.VISION_API_KEY = "test-key";
      process.env.CHUNK_MIN_SIZE = "3000";
      process.env.CHUNK_MAX_SIZE = "2000"; // 错误：minSize > maxSize

      const config = getEnvConfig();
      const validation = validateConfig(config);
      expect(validation.valid).toBe(false);
      expect(validation.errors).toContain(
        "CHUNK_MIN_SIZE 必须小于 CHUNK_MAX_SIZE"
      );
    });
  });
});
