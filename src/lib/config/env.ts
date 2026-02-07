/**
 * 环境配置加载器
 * 加载和验证环境变量，提供类型安全的配置访问
 * 
 * Next.js 环境变量加载顺序（优先级从高到低）：
 * 1. .env.local (所有环境，本地覆盖，不应提交到 Git)
 * 2. .env.development / .env.production (根据 NODE_ENV)
 * 3. .env (默认配置)
 */

import { z } from "zod";
import { EnvironmentConfig } from "@/types/config";
import { ParseMode } from "@/types/pdf";
import path from "path";

// 环境变量验证 Schema
const envSchema = z.object({
  // 翻译模型配置（全部必需，不设默认值）
  TRANSLATION_BASE_URL: z.string().url(),
  TRANSLATION_API_KEY: z.string().min(1),
  TRANSLATION_MODEL: z.string().min(1),

  // 视觉模型配置（全部必需，不设默认值）
  VISION_BASE_URL: z.string().url(),
  VISION_API_KEY: z.string().min(1),
  VISION_MODEL: z.string().min(1),

  // Agent 模型配置（可选）
  AGENT_BASE_URL: z.string().url().optional(),
  AGENT_API_KEY: z.string().optional(),
  AGENT_MODEL: z.string().optional(),

  // 默认设置
  DEFAULT_SOURCE_LANGUAGE: z.string().default("auto"),
  DEFAULT_TARGET_LANGUAGE: z.string().default("zh-CN"),
  DEFAULT_PARSE_MODE: z.enum(["auto", "fast", "precision"]).default("auto"),
  DEFAULT_DOMAIN_CONTEXT: z.string().default("通用"),

  // 分块参数
  CHUNK_MIN_SIZE: z.coerce.number().int().positive().default(2000),
  CHUNK_MAX_SIZE: z.coerce.number().int().positive().default(3000),
  CHUNK_OVERLAP: z.coerce.number().int().nonnegative().default(200),

  // 并发参数
  MAX_CONCURRENT: z.coerce.number().int().positive().default(3),
  RATE_LIMIT: z.coerce.number().int().positive().default(10),

  // 系统限制
  MAX_FILE_SIZE: z.coerce.number().int().positive().default(52428800), // 50MB
  MAX_PAGES: z.coerce.number().int().positive().default(200),
  PREVIEW_PAGES: z.coerce.number().int().positive().default(5),

  // 存储设置
  TEMP_DIR: z.string().default("./temp"),
  OUTPUT_DIR: z.string().default("./output"),
  CLEANUP_INTERVAL: z.coerce.number().int().positive().default(1), // 小时
  RETENTION_PERIOD: z.coerce.number().int().positive().default(24), // 小时
});

type EnvVars = z.infer<typeof envSchema>;

/**
 * 加载和验证环境变量
 */
function loadEnvVars(): EnvVars {
  const rawEnv = {
    TRANSLATION_BASE_URL: process.env.TRANSLATION_BASE_URL,
    TRANSLATION_API_KEY: process.env.TRANSLATION_API_KEY,
    TRANSLATION_MODEL: process.env.TRANSLATION_MODEL,
    VISION_BASE_URL: process.env.VISION_BASE_URL,
    VISION_API_KEY: process.env.VISION_API_KEY,
    VISION_MODEL: process.env.VISION_MODEL,
    AGENT_BASE_URL: process.env.AGENT_BASE_URL,
    AGENT_API_KEY: process.env.AGENT_API_KEY,
    AGENT_MODEL: process.env.AGENT_MODEL,
    DEFAULT_SOURCE_LANGUAGE: process.env.DEFAULT_SOURCE_LANGUAGE,
    DEFAULT_TARGET_LANGUAGE: process.env.DEFAULT_TARGET_LANGUAGE,
    DEFAULT_PARSE_MODE: process.env.DEFAULT_PARSE_MODE,
    DEFAULT_DOMAIN_CONTEXT: process.env.DEFAULT_DOMAIN_CONTEXT,
    CHUNK_MIN_SIZE: process.env.CHUNK_MIN_SIZE,
    CHUNK_MAX_SIZE: process.env.CHUNK_MAX_SIZE,
    CHUNK_OVERLAP: process.env.CHUNK_OVERLAP,
    MAX_CONCURRENT: process.env.MAX_CONCURRENT,
    RATE_LIMIT: process.env.RATE_LIMIT,
    MAX_FILE_SIZE: process.env.MAX_FILE_SIZE,
    MAX_PAGES: process.env.MAX_PAGES,
    PREVIEW_PAGES: process.env.PREVIEW_PAGES,
    TEMP_DIR: process.env.TEMP_DIR,
    OUTPUT_DIR: process.env.OUTPUT_DIR,
    CLEANUP_INTERVAL: process.env.CLEANUP_INTERVAL,
    RETENTION_PERIOD: process.env.RETENTION_PERIOD,
  };

  try {
    return envSchema.parse(rawEnv);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const missingVars = error.issues
        .filter((e) => e.code === "invalid_type")
        .map((e) => e.path.join("."));

      if (missingVars.length > 0) {
        throw new Error(
          `环境变量验证失败:\n` +
            `缺少必需的环境变量: ${missingVars.join(", ")}\n` +
            `详细错误: ${error.message}`
        );
      }
      // 其他验证错误
      throw new Error(`环境变量验证失败: ${error.message}`);
    }
    throw error;
  }
}

/**
 * 将环境变量转换为 EnvironmentConfig
 */
function transformToConfig(env: EnvVars): EnvironmentConfig {
  // 解析 parseMode
  const parseModeMap: Record<string, ParseMode> = {
    auto: ParseMode.AUTO,
    fast: ParseMode.FAST,
    precision: ParseMode.PRECISION,
  };

  const config: EnvironmentConfig = {
    translation: {
      baseURL: env.TRANSLATION_BASE_URL,
      apiKey: env.TRANSLATION_API_KEY,
      modelName: env.TRANSLATION_MODEL,
    },
    vision: {
      baseURL: env.VISION_BASE_URL,
      apiKey: env.VISION_API_KEY,
      modelName: env.VISION_MODEL,
    },
    defaults: {
      sourceLanguage: env.DEFAULT_SOURCE_LANGUAGE,
      targetLanguage: env.DEFAULT_TARGET_LANGUAGE,
      parseMode: parseModeMap[env.DEFAULT_PARSE_MODE] || ParseMode.AUTO,
      domainContext: env.DEFAULT_DOMAIN_CONTEXT,
    },
    chunking: {
      minSize: env.CHUNK_MIN_SIZE,
      maxSize: env.CHUNK_MAX_SIZE,
      overlap: env.CHUNK_OVERLAP,
    },
    concurrency: {
      maxConcurrent: env.MAX_CONCURRENT,
      rateLimit: env.RATE_LIMIT,
    },
    limits: {
      maxFileSize: env.MAX_FILE_SIZE,
      maxPages: env.MAX_PAGES,
      previewPages: env.PREVIEW_PAGES,
    },
    storage: {
      tempDir: path.resolve(env.TEMP_DIR),
      outputDir: path.resolve(env.OUTPUT_DIR),
      cleanupInterval: env.CLEANUP_INTERVAL,
      retentionPeriod: env.RETENTION_PERIOD,
    },
  };

  // 如果配置了 Agent 模型，则添加
  if (env.AGENT_BASE_URL && env.AGENT_API_KEY && env.AGENT_MODEL) {
    config.agent = {
      baseURL: env.AGENT_BASE_URL,
      apiKey: env.AGENT_API_KEY,
      modelName: env.AGENT_MODEL,
    };
  }

  return config;
}

// 单例模式：加载配置
let cachedConfig: EnvironmentConfig | null = null;

/**
 * 获取环境配置（单例）
 */
export function getEnvConfig(): EnvironmentConfig {
  if (cachedConfig === null) {
    const envVars = loadEnvVars();
    cachedConfig = transformToConfig(envVars);
  }
  return cachedConfig;
}

/**
 * 重置配置缓存（主要用于测试）
 */
export function resetConfigCache(): void {
  cachedConfig = null;
}

/**
 * 验证配置完整性
 */
export function validateConfig(config: EnvironmentConfig): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  // 验证分块参数
  if (config.chunking.minSize >= config.chunking.maxSize) {
    errors.push("CHUNK_MIN_SIZE 必须小于 CHUNK_MAX_SIZE");
  }
  if (config.chunking.overlap >= config.chunking.maxSize) {
    errors.push("CHUNK_OVERLAP 必须小于 CHUNK_MAX_SIZE");
  }

  // 验证并发参数
  if (config.concurrency.maxConcurrent <= 0) {
    errors.push("MAX_CONCURRENT 必须大于 0");
  }
  if (config.concurrency.rateLimit <= 0) {
    errors.push("RATE_LIMIT 必须大于 0");
  }

  // 验证系统限制
  if (config.limits.maxFileSize <= 0) {
    errors.push("MAX_FILE_SIZE 必须大于 0");
  }
  if (config.limits.maxPages <= 0) {
    errors.push("MAX_PAGES 必须大于 0");
  }
  if (config.limits.previewPages > config.limits.maxPages) {
    errors.push("PREVIEW_PAGES 不能大于 MAX_PAGES");
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
