/**
 * Agent 协调器
 * 使用 OpenAI SDK 协调并发翻译任务
 * 注意：不使用 @openai/agents SDK，因为它的 include 参数不被某些 API 提供商支持
 */

import OpenAI from "openai";
import pLimit from "p-limit";
import Bottleneck from "bottleneck";
import {
  TranslationConfig,
  TextChunk,
  TranslationResult,
  TranslationProgress,
  ProgressCallback,
  FailedChunkInfo,
} from "@/types/translation";
import { retryHandler } from "./retry";
import { ErrorCode, getErrorCodeFromHttpStatus } from "@/lib/errors/error-codes";
import { logger } from "@/lib/errors/logger";

export type StatusCallback = (status: string) => void;

export interface AgentOrchestrator {
  translate(
    chunks: TextChunk[],
    config: TranslationConfig,
    onProgress: ProgressCallback,
    onStatus?: StatusCallback,
    onLog?: LogCallback
  ): Promise<TranslationResult[]>;

  cancel(): void;
}

/**
 * 日志回调类型
 */
export type LogCallback = (
  level: "info" | "warn" | "error" | "debug",
  message: string,
  details?: Record<string, any>
) => void;

export class TranslationAgentOrchestrator implements AgentOrchestrator {
  private openaiClient: OpenAI | null = null;
  private modelName: string = "";
  private cancelled: boolean = false;
  private rateLimiter: Bottleneck | null = null;
  private concurrencyLimit: ReturnType<typeof pLimit> | null = null;

  constructor() {
    // rateLimiter 将在 translate() 中根据配置初始化
  }

  /**
   * 翻译文本块
   */
  async translate(
    chunks: TextChunk[],
    config: TranslationConfig,
    onProgress: ProgressCallback,
    onStatus?: StatusCallback,
    onLog?: LogCallback
  ): Promise<TranslationResult[]> {
    // 重置取消标志
    this.cancelled = false;

    // 日志助手函数
    const sendLog = (
      level: "info" | "warn" | "error" | "debug",
      message: string,
      details?: Record<string, any>
    ) => {
      if (level === "error") {
        logger.error(message, details);
      } else if (level === "warn") {
        logger.warn(message, details);
      } else {
        logger.info(message, details);
      }
      onLog?.(level, message, details);
    };
    
    const sendStatus = (status: string) => {
      logger.info(status);
      onStatus?.(status);
    };

    // 创建 OpenAI 客户端（支持自定义 baseURL）
    sendStatus("正在连接翻译服务...");
    this.openaiClient = new OpenAI({
      apiKey: config.translationModel.apiKey,
      baseURL: config.translationModel.baseURL,
      timeout: 120 * 1000, // 120秒超时（2分钟）
      maxRetries: 0, // 我们自己处理重试逻辑
    });
    this.modelName = config.translationModel.modelName;

    sendStatus(`已连接到翻译服务，模型: ${this.modelName}`);

    // 设置并发限制（使用 pLimit 控制真正的并发数）
    this.concurrencyLimit = pLimit(config.concurrency);

    // 速率限制器：只在需要限制 QPS 时使用
    // 注意：minTime=0 表示不限制请求间隔，只用 maxConcurrent 控制
    // 如果 rateLimit >= concurrency，则不需要额外限制
    const needsRateLimit = config.rateLimit < config.concurrency * 2;
    if (needsRateLimit) {
      const minTime = Math.ceil(1000 / (config.rateLimit || 10));
      this.rateLimiter = new Bottleneck({
        minTime: minTime,
        maxConcurrent: config.concurrency,
      });
    } else {
      // 不需要速率限制，设为 null
      this.rateLimiter = null;
    }

    logger.info("并发配置", {
      concurrency: config.concurrency,
      rateLimit: config.rateLimit,
      rateLimiterEnabled: needsRateLimit,
    });

    sendStatus(`配置完成，并发数: ${config.concurrency}，准备翻译 ${chunks.length} 个文本块`);

    // 进度跟踪
    let completed = 0;
    const startTime = Date.now();
    const results: TranslationResult[] = [];
    
    // 失败追踪
    const failedChunksList: FailedChunkInfo[] = [];
    // 正在处理的块
    const processingChunks = new Set<string>();

    // 辅助函数：发送进度更新
    const emitProgress = (currentPage: number = 0) => {
      const elapsed = (Date.now() - startTime) / 1000;
      const remaining = chunks.length - completed - failedChunksList.length;
      const eta = completed > 0 && remaining > 0 ? (elapsed / completed) * remaining : 0;

      const progress: TranslationProgress = {
        completedChunks: completed,
        totalChunks: chunks.length,
        currentPage,
        percentage: Math.round(((completed + failedChunksList.length) / chunks.length) * 100),
        eta: Math.round(eta),
        elapsedTime: Math.round(elapsed),
        currentMode: "fast",
        failedChunks: failedChunksList.length,
        failedChunksList: [...failedChunksList],
        processingChunks: Array.from(processingChunks),
      };

      onProgress(progress);
    };

    // 构建翻译提示模板
    const translationPrompt = this.buildTranslationPrompt(config);

    // 并发翻译所有块
    const limit = this.concurrencyLimit!; // 已在上方初始化
    const promises = chunks.map((chunk, index) =>
      limit(async () => {
        if (this.cancelled) {
          return {
            chunkId: chunk.id,
            translatedText: "",
            status: "skipped" as const,
            error: "Task cancelled",
            pageNumber: chunk.pageNumber,
          };
        }

        // 标记开始处理
        processingChunks.add(chunk.id);
        emitProgress(chunk.pageNumber || 0);

        const chunkStartTime = Date.now();
        sendLog("debug", `开始翻译块 ${chunk.id}`, {
          chunkId: chunk.id,
          pageNumber: chunk.pageNumber,
          textLength: chunk.text.length,
          index,
        });

        try {
          // 执行翻译（带重试）
          const executeTranslation = () =>
            retryHandler.execute(
              () => this.translateChunk(chunk, translationPrompt),
              {
                maxRetries: config.maxRetries,
                initialDelay: 1000,
                maxDelay: 30000,
                backoffMultiplier: 2,
                retryableErrors: [
                  ErrorCode.RATE_LIMIT,
                  ErrorCode.SERVICE_OVERLOAD,
                  ErrorCode.TIMEOUT,
                ],
              }
            );

          // 如果启用了速率限制器，则通过它调度；否则直接执行
          const translatedText = this.rateLimiter
            ? await this.rateLimiter.schedule(executeTranslation)
            : await executeTranslation();

          // 更新进度
          completed++;
          processingChunks.delete(chunk.id);
          emitProgress(chunk.pageNumber || 0);

          const duration = Math.round((Date.now() - chunkStartTime) / 1000);
          sendLog("info", `✓ 块 ${chunk.id} 完成 (${duration}s, ${chunk.text.length}字)`, {
            chunkId: chunk.id,
            completed,
            total: chunks.length,
            durationSec: duration,
            textLength: chunk.text.length,
          });

          return {
            chunkId: chunk.id,
            translatedText,
            status: "success" as const,
            pageNumber: chunk.pageNumber,
          };
        } catch (error: any) {
          const duration = Math.round((Date.now() - chunkStartTime) / 1000);
          sendLog("error", `✗ 块 ${chunk.id} 失败 (${duration}s): ${error.message}`, {
            chunkId: chunk.id,
            error: error.message,
            errorCode: error.errorCode,
            durationSec: duration,
            textLength: chunk.text.length,
          });

          // 记录失败信息
          processingChunks.delete(chunk.id);
          failedChunksList.push({
            chunkId: chunk.id,
            pageNumber: chunk.pageNumber,
            error: error.message || "未知错误",
            timestamp: Date.now(),
            originalText: chunk.text, // 保存原始文本用于重试
          });
          emitProgress(chunk.pageNumber || 0);

          // 处理内容过滤错误
          const errorCode = error.errorCode || getErrorCodeFromHttpStatus(error.status);
          if (errorCode === ErrorCode.CONTENT_FILTERED) {
            return {
              chunkId: chunk.id,
              translatedText: "",
              status: "skipped" as const,
              error: "Content filtered",
              pageNumber: chunk.pageNumber,
            };
          }

          return {
            chunkId: chunk.id,
            translatedText: "",
            status: "failed" as const,
            error: error.message || "Unknown error",
            pageNumber: chunk.pageNumber,
          };
        }
      })
    );

    const translationResults = await Promise.all(promises);
    return translationResults;
  }

  /**
   * 翻译单个文本块
   */
  private async translateChunk(
    chunk: TextChunk,
    promptTemplate: string
  ): Promise<string> {
    if (!this.openaiClient) {
      throw new Error("OpenAI 客户端未初始化");
    }

    // 构建完整的翻译提示
    const fullPrompt = promptTemplate.replace("{{TEXT}}", chunk.text);

    // 使用 Chat Completions API 执行翻译
    const response = await this.openaiClient.chat.completions.create({
      model: this.modelName,
      messages: [
        {
          role: "user",
          content: fullPrompt,
        },
      ],
      temperature: 0.3, // 较低的温度以获得更一致的翻译
    });

    // 提取翻译结果
    const translatedText = response.choices[0]?.message?.content || "";

    if (!translatedText || translatedText.trim().length === 0) {
      throw new Error("翻译结果为空");
    }

    return translatedText;
  }

  /**
   * 构建翻译提示模板
   */
  private buildTranslationPrompt(config: TranslationConfig): string {
    return `请将以下文本从${config.sourceLanguage}翻译到${config.targetLanguage}。

领域上下文：${config.domainContext}

要求：
- 保持原文格式（段落、换行、列表等）
- 保留技术术语和专有名词（如适用）
- 使用${config.domainContext}领域的专业术语
- 确保翻译自然流畅
- 只输出翻译结果，不要添加任何解释或注释

要翻译的文本：
{{TEXT}}`;
  }

  /**
   * 取消翻译任务
   */
  cancel(): void {
    this.cancelled = true;
    logger.info("翻译任务已取消");
  }
}
