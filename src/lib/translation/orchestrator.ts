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
  ExtractedTerm,
  ChunkDebugEntry,
  LlmCallLogEntry,
} from "@/types/translation";
import { retryHandler } from "./retry";
import { ErrorCode, getErrorCodeFromHttpStatus } from "@/lib/errors/error-codes";
import { logger } from "@/lib/errors/logger";

/**
 * 从波次模式下的单块响应中分离「译文」与「TERMS:」段，解析出术语列表。
 * 支持 "TERMS:" 或 "术语：" 作为分隔符，术语行格式：源词 -> 译词 或 源词: 译词
 */
function parseTranslationAndTerms(
  raw: string
): { translation: string; terms: ExtractedTerm[] } {
  const normalized = raw.replace(/\r\n/g, "\n").trim();
  const termsMarker = /^(?:TERMS|术语)[：:]\s*$/im;
  const idx = normalized.search(termsMarker);
  let translation = normalized;
  let termsBlock = "";
  if (idx >= 0) {
    translation = normalized.slice(0, idx).trim();
    termsBlock = normalized.slice(idx).replace(termsMarker, "").trim();
  }
  const terms: ExtractedTerm[] = [];
  const lineRe = /^\s*([^\n]+?)\s*[->:]\s*(.+)$/;
  for (const line of termsBlock.split(/\n/)) {
    const m = line.match(lineRe);
    if (m) {
      const source = m[1].trim();
      const target = m[2].trim();
      if (source && target) terms.push({ source, target });
    }
  }
  return { translation, terms };
}

export type StatusCallback = (status: string) => void;

/** 波次模式下按块传入的术语表：chunkId -> 该块使用的术语 Map<源, 译> */
export type PerChunkTerminology = Map<string, Map<string, string>>;

export interface TranslateOptions {
  /** 为 true 时要求模型在译文末尾输出 TERMS: 段，并解析出术语列表到 result.extractedTerms */
  returnTerms?: boolean;
  /** 按块术语表；若提供则每块使用对应术语构建 prompt，否则使用全局 terminology */
  perChunkTerminology?: PerChunkTerminology;
  /** 每块翻译成功时回调，用于实时预览等 */
  onChunkComplete?: (chunkId: string, translatedText: string, pageNumber?: number) => void;
  /** 每块完成（成功/失败/跳过）时回调，用于写入 translation-debug.json */
  onChunkDebug?: (entry: ChunkDebugEntry) => void;
  /** 每次大模型请求/响应时回调，用于写入 llm-calls.json 便于点对点重现调试 */
  onLlmCall?: (entry: LlmCallLogEntry) => void;
}

export interface AgentOrchestrator {
  translate(
    chunks: TextChunk[],
    config: TranslationConfig,
    onProgress: ProgressCallback,
    onStatus?: StatusCallback,
    onLog?: LogCallback,
    terminology?: Map<string, string>,
    signal?: AbortSignal,
    options?: TranslateOptions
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
    onLog?: LogCallback,
    terminology?: Map<string, string>,
    signal?: AbortSignal,
    options?: TranslateOptions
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
      timeout: 180 * 1000, // 180秒（3分钟），波次模式需返回译文+术语易偏慢，避免末尾块误判超时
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
    // 已跳过的块数（如取消），用于进度/ETA，避免永远不到 100%
    let skippedCount = 0;
    // 正在处理的块
    const processingChunks = new Set<string>();

    // 辅助函数：发送进度更新（已完成 = 成功 + 失败 + 跳过）
    const emitProgress = (currentPage: number = 0) => {
      const elapsed = (Date.now() - startTime) / 1000;
      const done = completed + failedChunksList.length + skippedCount;
      const remaining = chunks.length - done;
      const eta = completed > 0 && remaining > 0 ? (elapsed / completed) * remaining : 0;

      const progress: TranslationProgress = {
        completedChunks: completed,
        totalChunks: chunks.length,
        currentPage,
        percentage: Math.min(100, Math.round((done / chunks.length) * 100)),
        eta: Math.round(eta),
        elapsedTime: Math.round(elapsed),
        currentMode: "fast",
        failedChunks: failedChunksList.length,
        failedChunksList: [...failedChunksList],
        skippedChunks: skippedCount,
        processingChunks: Array.from(processingChunks),
      };

      onProgress(progress);
    };

    const returnTerms = options?.returnTerms === true;
    const perChunkTerminology = options?.perChunkTerminology;
    // 无按块术语时：统一构建一次提示模板；有按块术语时在每块内按块构建
    const translationPrompt =
      !perChunkTerminology
        ? this.buildTranslationPrompt(config, terminology, returnTerms)
        : null;

    // 并发翻译所有块
    const limit = this.concurrencyLimit!; // 已在上方初始化
    const promises = chunks.map((chunk, index) =>
      limit(async () => {
        if (this.cancelled || signal?.aborted) {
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

        const promptForChunk =
          translationPrompt ??
          this.buildTranslationPrompt(
            config,
            perChunkTerminology!.get(chunk.id) ?? terminology ?? new Map(),
            returnTerms
          );

        try {
          // 先对限流/过载重试（相同超时）；超时则用更长超时再重试一次
          const executeTranslation = () =>
            retryHandler.execute(
              () => this.translateChunk(chunk, promptForChunk, returnTerms, signal, options?.onLlmCall, index),
              {
                maxRetries: config.maxRetries,
                initialDelay: 1000,
                maxDelay: 30000,
                backoffMultiplier: 2,
                retryableErrors: [
                  ErrorCode.RATE_LIMIT,
                  ErrorCode.SERVICE_OVERLOAD,
                ],
                context: { chunkId: chunk.id },
                onLog: sendLog,
              }
            );

          let rawResult: string | { text: string; terms: ExtractedTerm[] };
          try {
            rawResult = this.rateLimiter
              ? await this.rateLimiter.schedule(executeTranslation)
              : await executeTranslation();
          } catch (firstError: any) {
            if (firstError?.errorCode === ErrorCode.TIMEOUT) {
              sendLog("warn", `块 ${chunk.id} 请求超时，将用更长超时（5 分钟）重试一次`, {
                chunkId: chunk.id,
                previousTimeoutSec: 180,
                nextTimeoutSec: 300,
              });
              this.openaiClient = new OpenAI({
                apiKey: config.translationModel.apiKey,
                baseURL: config.translationModel.baseURL,
                timeout: 300 * 1000, // 5 分钟，给大块/术语多一次机会
                maxRetries: 0,
              });
              rawResult = this.rateLimiter
                ? await this.rateLimiter.schedule(() =>
                    this.translateChunk(chunk, promptForChunk, returnTerms, signal, options?.onLlmCall, index)
                  )
                : await this.translateChunk(chunk, promptForChunk, returnTerms, signal, options?.onLlmCall, index);
              // 恢复 180s 客户端，后续块仍用较短超时
              this.openaiClient = new OpenAI({
                apiKey: config.translationModel.apiKey,
                baseURL: config.translationModel.baseURL,
                timeout: 180 * 1000,
                maxRetries: 0,
              });
            } else {
              throw firstError;
            }
          }

          const translatedText =
            typeof rawResult === "string" ? rawResult : rawResult.text;
          const extractedTerms =
            typeof rawResult === "string" ? undefined : rawResult.terms;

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

          const durationMs = Date.now() - chunkStartTime;
          options?.onChunkComplete?.(chunk.id, translatedText, chunk.pageNumber);
          options?.onChunkDebug?.({
            chunkId: chunk.id,
            pageNumber: chunk.pageNumber,
            sourceText: chunk.text,
            userPrompt: promptForChunk,
            rawTranslation: translatedText,
            status: "success",
            durationMs,
            index,
          });

          const result: TranslationResult = {
            chunkId: chunk.id,
            translatedText,
            status: "success" as const,
            pageNumber: chunk.pageNumber,
          };
          if (extractedTerms?.length) {
            result.extractedTerms = extractedTerms;
            sendLog("debug", `块 ${chunk.id} 解析出 ${extractedTerms.length} 条术语`, {
              chunkId: chunk.id,
              extractedCount: extractedTerms.length,
            });
          }
          return result;
        } catch (error: any) {
          // 取消翻译：API 已中止，按「已跳过」处理，不记入失败
          if (signal?.aborted || error?.name === "AbortError") {
            processingChunks.delete(chunk.id);
            skippedCount++;
            emitProgress(chunk.pageNumber || 0);
            const durationMs = Date.now() - chunkStartTime;
            options?.onChunkDebug?.({
              chunkId: chunk.id,
              pageNumber: chunk.pageNumber,
              sourceText: chunk.text,
              rawTranslation: "",
              status: "skipped",
              durationMs,
              error: "Task cancelled",
              index,
            });
            return {
              chunkId: chunk.id,
              translatedText: "",
              status: "skipped" as const,
              error: "Task cancelled",
              pageNumber: chunk.pageNumber,
            };
          }

          const durationMs = Date.now() - chunkStartTime;
          const duration = Math.round(durationMs / 1000);
          const errorCode = error.errorCode || getErrorCodeFromHttpStatus(error.status);
          sendLog("error", `✗ 块 ${chunk.id} 失败 (${duration}s): ${error.message}`, {
            chunkId: chunk.id,
            error: error.message,
            errorCode,
            durationSec: duration,
            textLength: chunk.text.length,
          });

          options?.onChunkDebug?.({
            chunkId: chunk.id,
            pageNumber: chunk.pageNumber,
            sourceText: chunk.text,
            rawTranslation: "",
            status: errorCode === ErrorCode.CONTENT_FILTERED ? "skipped" : "failed",
            durationMs,
            error: error.message || "Unknown error",
            index,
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
   * 翻译单个文本块。当 returnTerms 为 true 时返回 { text, terms }，否则返回译文字符串。
   * 传入 signal 时，取消翻译会中止正在进行的 API 请求。
   * 若提供 onLlmCall，会记录本次请求的 model/temperature/messages 与响应，便于点对点重现调试。
   */
  private async translateChunk(
    chunk: TextChunk,
    promptTemplate: string,
    returnTerms?: boolean,
    signal?: AbortSignal,
    onLlmCall?: (entry: LlmCallLogEntry) => void,
    chunkIndex?: number
  ): Promise<string | { text: string; terms: ExtractedTerm[] }> {
    if (!this.openaiClient) {
      throw new Error("OpenAI 客户端未初始化");
    }

    const fullPrompt = promptTemplate.replace("{{TEXT}}", chunk.text);
    const t0 = Date.now();
    const timestamp = new Date().toISOString();
    const logRequest = {
      model: this.modelName,
      messages: [{ role: "user", content: fullPrompt }],
      temperature: 0.3,
    };

    try {
      const response = await this.openaiClient.chat.completions.create(
        {
          model: this.modelName,
          messages: [{ role: "user", content: fullPrompt }],
          temperature: 0.3,
        },
        ...(signal ? [{ signal }] : [])
      );

      const raw = response.choices[0]?.message?.content || "";
      const usage = response.usage;
      const finishReason = response.choices[0]?.finish_reason;

      onLlmCall?.({
        scope: "translation",
        chunkId: chunk.id,
        index: chunkIndex,
        model: this.modelName,
        request: logRequest,
        response: {
          content: raw,
          finish_reason: finishReason,
          usage: usage
            ? {
                prompt_tokens: usage.prompt_tokens,
                completion_tokens: usage.completion_tokens,
                total_tokens: usage.total_tokens,
              }
            : undefined,
        },
        durationMs: Date.now() - t0,
        timestamp,
      });

      if (!raw || raw.trim().length === 0) {
        throw new Error("翻译结果为空");
      }

      if (!returnTerms) {
        return raw.trim();
      }

      const { translation, terms } = parseTranslationAndTerms(raw);
      if (!translation || translation.trim().length === 0) {
        throw new Error("翻译结果为空");
      }
      return { text: translation.trim(), terms: terms ?? [] };
    } catch (err: any) {
      onLlmCall?.({
        scope: "translation",
        chunkId: chunk.id,
        index: chunkIndex,
        model: this.modelName,
        request: logRequest,
        error: err?.message ?? String(err),
        durationMs: Date.now() - t0,
        timestamp,
      });
      throw err;
    }
  }

  /**
   * 构建翻译提示模板。returnTerms 为 true 时要求模型在译文末尾输出 TERMS: 段。
   */
  private buildTranslationPrompt(
    config: TranslationConfig,
    terminology?: Map<string, string>,
    returnTerms?: boolean
  ): string {
    let prompt = `请将以下文本从${config.sourceLanguage}翻译到${config.targetLanguage}。

领域上下文：${config.domainContext}`;

    if (terminology && terminology.size > 0) {
      const termList = Array.from(terminology.entries())
        .map(([src, tgt]) => `- ${src} -> ${tgt}`)
        .join("\n");
      prompt += `\n\n术语表（以下译法在本文档/本领域中建议优先使用；若该词在当前句中含义明显不同，可依语境选择更贴切的译法）：\n${termList}`;
    }

    prompt += `\n\n要求：
- 保持原文格式（段落、换行、列表等）
- 保留技术术语和专有名词（如适用）
- 使用${config.domainContext}领域的专业术语`;

    if (terminology && terminology.size > 0) {
      prompt += `\n- 若术语表中有对应条目且与当前句意一致，优先使用术语表中的译法；若同一词在当前语境下明显指其他含义，可酌情采用更贴切的译法`;
    }

    prompt += `
- 确保翻译自然流畅
- 只输出目标语言，不要保留原文中的其他语言；标题、图注、章节名、小标题等均须完整译为目标语言
- 不要重复上文已翻译的句子
- 只输出翻译结果，不要添加任何解释或注释`;

    if (returnTerms) {
      prompt += `

输出格式：先输出整段译文，然后换行，再输出一行 "TERMS:"，接着每行一个术语对，格式为 "源词 -> 译词"（约 5–10 条本段中出现的重要术语即可）。`;
    }

    prompt += `

要翻译的文本：
{{TEXT}}`;

    return prompt;
  }

  /**
   * 取消翻译任务
   */
  cancel(): void {
    this.cancelled = true;
    logger.info("翻译任务已取消");
  }
}
