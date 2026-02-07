/**
 * 模型配置管理器
 * 管理 LLM 模型配置，支持多个提供商（OpenAI 兼容 API 协议）
 */

import { ModelConfig } from "@/types/translation";
import { EnvironmentConfig } from "@/types/config";

/**
 * 支持的模型提供商预设配置
 */
export const MODEL_PROVIDERS = {
  openai: {
    name: "OpenAI",
    baseURL: "https://api.openai.com/v1",
  },
  alibaba: {
    name: "阿里云百炼",
    baseURL: "https://dashscope.aliyuncs.com/compatible-mode/v1",
  },
  volcano: {
    name: "火山引擎",
    baseURL: "https://ark.cn-beijing.volces.com/api/v3",
  },
} as const;

export type ProviderName = keyof typeof MODEL_PROVIDERS;

/**
 * 从环境配置获取翻译模型配置
 */
export function getTranslationModelConfig(
  config: EnvironmentConfig
): ModelConfig {
  return {
    baseURL: config.translation.baseURL,
    apiKey: config.translation.apiKey,
    modelName: config.translation.modelName,
  };
}

/**
 * 从环境配置获取视觉模型配置
 */
export function getVisionModelConfig(config: EnvironmentConfig): ModelConfig {
  return {
    baseURL: config.vision.baseURL,
    apiKey: config.vision.apiKey,
    modelName: config.vision.modelName,
  };
}

/**
 * 从环境配置获取 Agent 模型配置
 * 如果未配置 Agent 模型，则使用翻译模型配置
 */
export function getAgentModelConfig(config: EnvironmentConfig): ModelConfig {
  if (config.agent) {
    return {
      baseURL: config.agent.baseURL,
      apiKey: config.agent.apiKey,
      modelName: config.agent.modelName,
    };
  }
  // 默认使用翻译模型配置
  return getTranslationModelConfig(config);
}

/**
 * 验证模型配置
 */
export function validateModelConfig(config: ModelConfig): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (!config.baseURL || !config.baseURL.startsWith("http")) {
    errors.push("baseURL 必须是有效的 HTTP/HTTPS URL");
  }

  if (!config.apiKey || config.apiKey.length === 0) {
    errors.push("apiKey 不能为空");
  }

  if (!config.modelName || config.modelName.length === 0) {
    errors.push("modelName 不能为空");
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * 创建自定义模型配置
 */
export function createModelConfig(
  baseURL: string,
  apiKey: string,
  modelName: string
): ModelConfig {
  const config: ModelConfig = {
    baseURL,
    apiKey,
    modelName,
  };

  const validation = validateModelConfig(config);
  if (!validation.valid) {
    throw new Error(
      `模型配置无效: ${validation.errors.join(", ")}`
    );
  }

  return config;
}

/**
 * 从提供商预设创建模型配置
 */
export function createModelConfigFromProvider(
  provider: ProviderName,
  apiKey: string,
  modelName: string
): ModelConfig {
  const providerConfig = MODEL_PROVIDERS[provider];
  return createModelConfig(providerConfig.baseURL, apiKey, modelName);
}
