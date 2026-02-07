/**
 * 配置相关类型定义
 */

import { ParseMode } from "./pdf";

export interface EnvironmentConfig {
  // 翻译模型配置
  translation: {
    baseURL: string;
    apiKey: string;
    modelName: string;
  };

  // 视觉模型配置
  vision: {
    baseURL: string;
    apiKey: string;
    modelName: string;
  };

  // Agent 模型配置（可选）
  agent?: {
    baseURL: string;
    apiKey: string;
    modelName: string;
  };

  // 默认设置
  defaults: {
    sourceLanguage: string;
    targetLanguage: string;
    parseMode: ParseMode;
    domainContext: string;
  };

  // 分块参数
  chunking: {
    minSize: number; // 默认 2000
    maxSize: number; // 默认 3000
    overlap: number; // 默认 200
  };

  // 并发参数
  concurrency: {
    maxConcurrent: number; // 默认 3
    rateLimit: number; // 每秒请求数
  };

  // 系统限制
  limits: {
    maxFileSize: number; // 字节，默认 50MB
    maxPages: number; // 默认 200
    previewPages: number; // 默认 5
  };

  // 临时文件设置
  storage: {
    tempDir: string;
    outputDir: string;
    cleanupInterval: number; // 小时
    retentionPeriod: number; // 小时，默认 24
  };
}
