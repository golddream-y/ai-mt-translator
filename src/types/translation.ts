/**
 * 翻译相关类型定义
 */

import { ParseMode } from "./pdf";

export interface TextChunk {
  id: string;
  text: string;
  startIndex: number;
  endIndex: number;
  pageNumber?: number;
}

export interface ChunkOptions {
  minSize: number; // 默认 2000
  maxSize: number; // 默认 3000
  overlap: number; // 默认 200
}

export interface TranslationConfig {
  sourceLanguage: string;
  targetLanguage: string;
  domainContext: string;
  parseMode: ParseMode;
  translationModel: ModelConfig;
  visionModel: ModelConfig;
  concurrency: number;
  rateLimit: number;
  maxRetries: number;
  maxPages: number | null; // 限制翻译的最大页数
  chunkOptions: ChunkOptions;
  // 图片翻译配置
  imageTranslation?: {
    enabled: boolean;
    mode: "disabled" | "manual" | "auto"; // 模式：不翻译 / 手动选择 / 自动检测
    selectedImages?: string[]; // 手动模式下选中的图片URL列表
    autoDetectMinLength?: number; // 自动模式下最少文字数量
    apiKey: string;
    endpoint?: string;
    model?: string;
    size?: string;
    additionalPrompt?: string; // 额外的提示词指令
  };
}

export interface ModelConfig {
  baseURL: string;
  apiKey: string;
  modelName: string;
}

export interface TranslationResult {
  chunkId: string;
  translatedText: string;
  status: "success" | "failed" | "skipped";
  error?: string;
  pageNumber?: number; // 关联的页码
}

export interface FailedChunkInfo {
  chunkId: string;
  pageNumber?: number;
  error: string;
  timestamp: number;
  // 保存原始文本用于重试
  originalText?: string;
}

export interface TranslationProgress {
  completedChunks: number;
  totalChunks: number;
  currentPage: number;
  percentage: number;
  eta: number; // 预计剩余时间（秒）
  elapsedTime: number; // 已花费时间（秒）
  currentMode: "fast" | "precision";
  // 新增: 实时失败统计
  failedChunks: number;
  failedChunksList: FailedChunkInfo[];
  // 当前正在处理的块
  processingChunks: string[];
  // 状态消息（可选）
  status?: string;
}

export type ProgressCallback = (progress: TranslationProgress) => void;
