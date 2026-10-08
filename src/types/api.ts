/**
 * API 相关类型定义
 */

import { ValidationResult, ComplexityReport } from "./pdf";
import { TranslationProgress } from "./translation";

export interface AnalyzeRequest {
  file: FormData; // PDF 文件
}

export interface AnalyzeResponse {
  success: boolean;
  taskId: string;
  validation: ValidationResult;
  complexity: ComplexityReport;
  detectedLanguage: string;
  fileType?: "pdf" | "markdown";
  markdownInfo?: {
    totalLines: number;
    imageCount: number;
    remoteImages: number;
  };
}

export interface TranslateRequest {
  taskId: string;
  config: {
    sourceLanguage: string;
    targetLanguage: string;
    domainContext: string;
    parseMode: string;
    translationModel: string;
    visionModel: string;
    chunkSize: number;
    overlap: number;
    concurrency: number;
    rateLimit: number;
    maxPages?: number | null;
    terminologyStrategy?: "none" | "one-shot" | "wave";
    imageTranslation?: {
      mode: "disabled" | "manual" | "auto";
      selectedImages?: string[];
      autoDetectMinLength?: number;
      apiKey?: string;
      endpoint?: string;
      model?: string;
      size?: string;
      additionalPrompt?: string;
    };
  };
}

export interface LogEventData {
  level: "info" | "warn" | "error" | "debug";
  message: string;
  details?: Record<string, any>;
}

export type TranslateEvent =
  | { type: "progress"; data: TranslationProgress }
  | { type: "complete"; data: TranslateCompleteData }
  | { type: "chunk-complete"; data: { chunkId: string; translatedText: string; pageNumber?: number } }
  | { type: "error"; data: { message: string; code: string } }
  | { type: "log"; data: LogEventData };

export interface TranslateCompleteData {
  taskId: string;
  outputPaths: {
    markdown: string;
    html: string;
    plainText: string;
    zip: string;
  };
  statistics: {
    totalPages: number;
    totalChunks: number;
    successfulChunks: number;
    failedChunks: number;
    skippedChunks: number;
    duration: number; // 秒
  };
  failedChunksDetails?: {
    chunkId: string;
    pageNumber?: number;
    error: string;
    originalText?: string; // 用于重试
  }[];
  /** 本次翻译使用的术语表（源→译），供结果页展示与纠错参考 */
  terminology?: Array<{ source: string; target: string }>;
}

export interface HealthCheckResponse {
  status: "healthy" | "unhealthy";
  checks: {
    environment: boolean;
    diskSpace: boolean;
    tempDir: boolean;
  };
  timestamp: number;
}
