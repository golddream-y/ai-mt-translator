/**
 * 模型配置管理器的单元测试
 */

import { describe, it, expect } from "@jest/globals";
import {
  getTranslationModelConfig,
  getVisionModelConfig,
  getAgentModelConfig,
  validateModelConfig,
  createModelConfig,
  createModelConfigFromProvider,
  MODEL_PROVIDERS,
} from "../models";
import { EnvironmentConfig } from "@/types/config";
import { ParseMode } from "@/types/pdf";

describe("模型配置管理器", () => {
  const mockConfig: EnvironmentConfig = {
    translation: {
      baseURL: "https://api.openai.com/v1",
      apiKey: "translation-key",
      modelName: "gpt-4",
    },
    vision: {
      baseURL: "https://api.openai.com/v1",
      apiKey: "vision-key",
      modelName: "gpt-4-vision",
    },
    defaults: {
      sourceLanguage: "auto",
      targetLanguage: "zh-CN",
      parseMode: ParseMode.AUTO,
      domainContext: "通用",
    },
    chunking: {
      minSize: 2000,
      maxSize: 3000,
      overlap: 200,
    },
    concurrency: {
      maxConcurrent: 3,
      rateLimit: 10,
    },
    limits: {
      maxFileSize: 52428800,
      maxPages: 200,
      previewPages: 5,
    },
    storage: {
      tempDir: "./temp",
      outputDir: "./output",
      cleanupInterval: 1,
      retentionPeriod: 24,
    },
  };

  it("应该从环境配置获取翻译模型配置", () => {
    const config = getTranslationModelConfig(mockConfig);
    expect(config.baseURL).toBe("https://api.openai.com/v1");
    expect(config.apiKey).toBe("translation-key");
    expect(config.modelName).toBe("gpt-4");
  });

  it("应该从环境配置获取视觉模型配置", () => {
    const config = getVisionModelConfig(mockConfig);
    expect(config.baseURL).toBe("https://api.openai.com/v1");
    expect(config.apiKey).toBe("vision-key");
    expect(config.modelName).toBe("gpt-4-vision");
  });

  it("应该从环境配置获取 Agent 模型配置（如果配置了）", () => {
    const configWithAgent: EnvironmentConfig = {
      ...mockConfig,
      agent: {
        baseURL: "https://api.openai.com/v1",
        apiKey: "agent-key",
        modelName: "gpt-4",
      },
    };
    const config = getAgentModelConfig(configWithAgent);
    expect(config.apiKey).toBe("agent-key");
  });

  it("应该使用翻译模型配置作为 Agent 模型配置（如果未配置）", () => {
    const config = getAgentModelConfig(mockConfig);
    expect(config.apiKey).toBe("translation-key");
  });

  it("应该验证模型配置", () => {
    const validConfig = {
      baseURL: "https://api.openai.com/v1",
      apiKey: "test-key",
      modelName: "gpt-4",
    };
    expect(validateModelConfig(validConfig).valid).toBe(true);

    const invalidConfig = {
      baseURL: "",
      apiKey: "",
      modelName: "",
    };
    const validation = validateModelConfig(invalidConfig);
    expect(validation.valid).toBe(false);
    expect(validation.errors.length).toBeGreaterThan(0);
  });

  it("应该创建自定义模型配置", () => {
    const config = createModelConfig(
      "https://api.openai.com/v1",
      "test-key",
      "gpt-4"
    );
    expect(config.baseURL).toBe("https://api.openai.com/v1");
    expect(config.apiKey).toBe("test-key");
    expect(config.modelName).toBe("gpt-4");
  });

  it("应该从提供商预设创建模型配置", () => {
    const config = createModelConfigFromProvider(
      "alibaba",
      "test-key",
      "qwen-max"
    );
    expect(config.baseURL).toBe(MODEL_PROVIDERS.alibaba.baseURL);
    expect(config.apiKey).toBe("test-key");
    expect(config.modelName).toBe("qwen-max");
  });
});
