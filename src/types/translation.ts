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

/** 术语策略：不使用 / 一次性提取 / 波次增量 */
export type TerminologyStrategy = "none" | "one-shot" | "wave";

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
  /** 术语策略，默认 one-shot */
  terminologyStrategy?: TerminologyStrategy;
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

/** 从单块响应中解析出的一条术语 */
export interface ExtractedTerm {
  source: string;
  target: string;
}

export interface TranslationResult {
  chunkId: string;
  translatedText: string;
  status: "success" | "failed" | "skipped";
  error?: string;
  pageNumber?: number; // 关联的页码
  /** 波次模式下本块解析出的术语列表，供合并到累计词表 */
  extractedTerms?: ExtractedTerm[];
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
  /** 已跳过的块数（如取消导致），用于进度与 ETA 计算 */
  skippedChunks?: number;
  // 当前正在处理的块
  processingChunks: string[];
  // 状态消息（可选）
  status?: string;
}

export type ProgressCallback = (progress: TranslationProgress) => void;

/** 单块调试/复盘记录（用于 translation-debug.json） */
export interface ChunkDebugEntry {
  chunkId: string;
  pageNumber?: number;
  sourceText: string;
  userPrompt?: string;
  rawTranslation: string;
  postProcessedTranslation?: string;
  status: "success" | "failed" | "skipped";
  durationMs: number;
  error?: string;
  index: number;
}

/** 任务级调试元数据 */
export interface TaskDebugMeta {
  taskId: string;
  startedAt: string;
  finishedAt: string | null;
  sourceLanguage: string;
  targetLanguage: string;
  totalChunks: number;
  successfulChunks: number;
  failedChunks: number;
  skippedChunks: number;
  cancelled?: boolean;
}

/** 翻译调试/复盘日志文件结构 */
export interface TranslationDebugLog {
  meta: TaskDebugMeta;
  chunks: ChunkDebugEntry[];
}

/** LLM 调用用途，用于按场景筛选与重现 */
export type LlmCallScope = "translation" | "terminology" | "domain-summary" | "vision";

/** 单次 LLM 调用的请求参数（便于手动重现） */
export interface LlmCallRequest {
  model: string;
  messages: Array<{ role: string; content: string | Array<{ type: string; text?: string; image_url?: { url: string } }> }>;
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  /** 其他可能存在的参数（如 presence_penalty 等） */
  [key: string]: unknown;
}

/** 单次 LLM 调用的响应摘要 */
export interface LlmCallResponse {
  content: string;
  finish_reason?: string;
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
}

/** 单次大模型调用的完整记录（便于点对点重现与调试） */
export interface LlmCallLogEntry {
  scope: LlmCallScope;
  /** 关联的 chunkId（翻译块、术语样本等） */
  chunkId?: string;
  /** 调用序号，便于与 chunk 对应 */
  index?: number;
  model: string;
  request: LlmCallRequest;
  /** 成功时的响应摘要 */
  response?: LlmCallResponse;
  /** 失败时的错误信息 */
  error?: string;
  durationMs: number;
  timestamp: string;
}
