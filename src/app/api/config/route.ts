/**
 * 获取服务端配置 API
 * GET /api/config
 * 返回可供前端使用的配置信息（不包含敏感的 API Key）
 */

import { NextResponse } from "next/server";
import { getEnvConfig } from "@/lib/config/env";

export interface ClientConfig {
  models: {
    translation: {
      name: string;
      label: string;
    };
    vision: {
      name: string;
      label: string;
    };
    agent?: {
      name: string;
      label: string;
    };
  };
  defaults: {
    sourceLanguage: string;
    targetLanguage: string;
    domainContext: string;
  };
  chunking: {
    minSize: number;
    maxSize: number;
    overlap: number;
  };
  concurrency: {
    maxConcurrent: number;
  };
  imageTranslation?: {
    enabled: boolean;
    model: string;
    size: string;
    endpoint: string;
    hasApiKey: boolean; // 不返回实际的 API Key，只告知是否已配置
  };
}

// 从模型名称生成友好标签
function getModelLabel(modelName: string): string {
  // 常见模型名称映射
  const labelMap: Record<string, string> = {
    "gpt-4": "GPT-4",
    "gpt-4-turbo": "GPT-4 Turbo",
    "gpt-4-vision-preview": "GPT-4 Vision",
    "gpt-4o": "GPT-4o",
    "gpt-4o-mini": "GPT-4o Mini",
    "gpt-3.5-turbo": "GPT-3.5 Turbo",
    "claude-3-opus": "Claude 3 Opus",
    "claude-3-sonnet": "Claude 3 Sonnet",
    "claude-3-haiku": "Claude 3 Haiku",
    "glm-4": "GLM-4",
    "glm-4-plus": "GLM-4 Plus (智谱)",
    "glm-4-air": "GLM-4 Air (智谱)",
    "glm-4-flash": "GLM-4 Flash (智谱)",
    "glm-4-long": "GLM-4 Long (智谱)",
    "glm-4.7": "GLM-4.7 (智谱)",
    "glm-4-7-251222": "GLM-4 (火山引擎)",
    "doubao-seed-1-8-251228": "豆包 Seed 1.8 (多模态)",
    "doubao-pro-32k": "豆包 Pro 32K",
    "qwen-max": "通义千问 Max",
    "qwen-plus": "通义千问 Plus",
    "moonshot-v1-8k": "Moonshot V1 8K",
    "deepseek-chat": "DeepSeek Chat",
    "deepseek-coder": "DeepSeek Coder",
  };

  return labelMap[modelName] || modelName;
}

export async function GET() {
  try {
    const envConfig = getEnvConfig();

    const clientConfig: ClientConfig = {
      models: {
        translation: {
          name: envConfig.translation.modelName,
          label: getModelLabel(envConfig.translation.modelName),
        },
        vision: {
          name: envConfig.vision.modelName,
          label: getModelLabel(envConfig.vision.modelName),
        },
      },
      defaults: {
        sourceLanguage: envConfig.defaults.sourceLanguage,
        targetLanguage: envConfig.defaults.targetLanguage,
        domainContext: envConfig.defaults.domainContext,
      },
      chunking: {
        minSize: envConfig.chunking.minSize,
        maxSize: envConfig.chunking.maxSize,
        overlap: envConfig.chunking.overlap,
      },
      concurrency: {
        maxConcurrent: envConfig.concurrency.maxConcurrent,
      },
    };

    // 如果配置了 Agent 模型
    if (envConfig.agent) {
      clientConfig.models.agent = {
        name: envConfig.agent.modelName,
        label: getModelLabel(envConfig.agent.modelName),
      };
    }

    // 如果配置了图片翻译
    const imageApiKey = process.env.IMAGE_TRANSLATION_API_KEY;
    const imageEnabled = process.env.IMAGE_TRANSLATION_ENABLED === 'true';
    const imageModel = process.env.IMAGE_TRANSLATION_MODEL || 'doubao-seedream-4-5-251128';
    const imageSize = process.env.IMAGE_TRANSLATION_SIZE || '2K';
    const imageEndpoint = process.env.IMAGE_TRANSLATION_ENDPOINT || 'https://ark.cn-beijing.volces.com/api/v3/images/generations';
    
    if (imageApiKey || imageEnabled) {
      clientConfig.imageTranslation = {
        enabled: imageEnabled,
        model: imageModel,
        size: imageSize,
        endpoint: imageEndpoint,
        hasApiKey: !!imageApiKey,
      };
    }

    return NextResponse.json(clientConfig);
  } catch (error: any) {
    return NextResponse.json(
      { error: "获取配置失败", message: error.message },
      { status: 500 }
    );
  }
}
