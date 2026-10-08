/**
 * 重试失败块 API 端点
 * POST /api/translate/retry
 */

import { NextResponse } from "next/server";
import { TranslateEvent } from "@/types/api";
import { TranslationAgentOrchestrator } from "@/lib/translation/orchestrator";
import { generateAllOutputs } from "@/lib/output/generator";
import { tempFileManager } from "@/lib/storage/temp";
import { getTranslationModelConfig, getVisionModelConfig } from "@/lib/config/models";
import { getEnvConfig } from "@/lib/config/env";
import { ParseMode } from "@/types/pdf";
import { TranslationConfig, TextChunk, TranslationProgress, TranslationResult } from "@/types/translation";
import { logger } from "@/lib/errors/logger";
import fs from "fs/promises";
import path from "path";

export interface RetryRequest {
  taskId: string;
  failedChunks: {
    chunkId: string;
    pageNumber?: number;
    originalText: string;
  }[];
  config: {
    sourceLanguage: string;
    targetLanguage: string;
    domainContext: string;
    concurrency?: number;
    rateLimit?: number;
  };
}

// 用于取消任务
const abortControllers = new Map<string, AbortController>();

export async function POST(request: Request): Promise<Response> {
  const startTime = Date.now();
  let taskId: string | null = null;

  try {
    const body: RetryRequest = await request.json();
    taskId = body.taskId;
    const { failedChunks, config } = body;

    if (!taskId || !failedChunks || failedChunks.length === 0) {
      return NextResponse.json(
        { error: "缺少必要参数：taskId 或 failedChunks" },
        { status: 400 }
      );
    }

    logger.info("开始重试失败块", {
      taskId,
      chunksCount: failedChunks.length,
    });

    // 创建 AbortController 用于取消任务
    const abortController = new AbortController();
    abortControllers.set(taskId, abortController);

    // 设置 SSE 响应
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          // 获取环境配置
          const envConfig = getEnvConfig();

          // 构建翻译配置
          const translationConfig: TranslationConfig = {
            sourceLanguage: config.sourceLanguage,
            targetLanguage: config.targetLanguage,
            domainContext: config.domainContext,
            parseMode: ParseMode.FAST,
            translationModel: getTranslationModelConfig(envConfig),
            visionModel: getVisionModelConfig(envConfig),
            concurrency: config.concurrency || envConfig.concurrency.maxConcurrent,
            rateLimit: config.rateLimit || envConfig.concurrency.rateLimit,
            maxRetries: 3,
            chunkOptions: {
              minSize: 2000,
              maxSize: 3000,
              overlap: 200,
            },
            maxPages: null,
          };

          // 将失败块转换为 TextChunk 格式
          const chunks: TextChunk[] = failedChunks.map((fc, index) => ({
            id: fc.chunkId,
            text: fc.originalText,
            startIndex: 0,
            endIndex: fc.originalText.length,
            pageNumber: fc.pageNumber,
          }));

          // 创建 orchestrator 并执行翻译（传入 signal：客户端断开或取消时可中止）
          const orchestrator = new TranslationAgentOrchestrator();
          const signal = request.signal;
          let lastProgress: TranslationProgress | null = null;
          const results = await orchestrator.translate(
            chunks,
            translationConfig,
            (progress) => {
              lastProgress = progress;
              if (!abortController.signal.aborted && !signal.aborted) {
                const event: TranslateEvent = {
                  type: "progress",
                  data: progress,
                };
                const data = JSON.stringify(event);
                controller.enqueue(encoder.encode(`data: ${data}\n\n`));
              }
            },
            (status) => {
              logger.info(status);
            },
            undefined, // onLog
            undefined, // terminology
            signal
          );

          // 检查是否已取消（本地 AbortController 或客户端 request.signal）
          if (abortController.signal.aborted || signal.aborted) {
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ type: "error", data: { message: "任务已取消", code: "CANCELLED" } })}\n\n`
              )
            );
            controller.close();
            return;
          }

          // 读取现有的翻译结果并合并
          const dirs = tempFileManager.getTaskDirectories(taskId!);
          const existingMarkdownPath = path.join(dirs.output, "translation.md");
          
          let existingMarkdown = "";
          try {
            existingMarkdown = await fs.readFile(existingMarkdownPath, "utf-8");
          } catch {
            logger.warn("无法读取现有翻译结果", { taskId: taskId! });
          }

          // 发送重试完成事件
          const duration = Math.round((Date.now() - startTime) / 1000);
          const successfulResults = results.filter((r) => r.status === "success");
          const failedResults = results.filter((r) => r.status === "failed");

          const completeEvent = {
            type: "retry-complete",
            data: {
              taskId,
              retryResults: results.map((r) => ({
                chunkId: r.chunkId,
                pageNumber: r.pageNumber,
                status: r.status,
                translatedText: r.translatedText,
                error: r.error,
              })),
              statistics: {
                totalRetried: results.length,
                successful: successfulResults.length,
                failed: failedResults.length,
                duration,
              },
              // 如果还有失败的，继续提供重试信息
              remainingFailedChunks: (lastProgress as any)?.failedChunksList?.map((f: any) => ({
                chunkId: f.chunkId,
                pageNumber: f.pageNumber,
                error: f.error,
                originalText: f.originalText,
              })) || [],
            },
          };

          controller.enqueue(encoder.encode(`data: ${JSON.stringify(completeEvent)}\n\n`));
          controller.close();

          logger.info("重试完成", {
            taskId: taskId!,
            duration,
            totalRetried: results.length,
            successful: successfulResults.length,
            failed: failedResults.length,
          });
        } catch (error: any) {
          logger.error("重试失败", { error: error.message });
          const errorEvent: TranslateEvent = {
            type: "error",
            data: {
              message: error.message || "重试失败",
              code: "RETRY_ERROR",
            },
          };
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(errorEvent)}\n\n`));
          controller.close();
        } finally {
          if (taskId) {
            abortControllers.delete(taskId);
          }
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error: any) {
    logger.error("重试请求处理失败", { error: error.message });
    return NextResponse.json(
      { error: error.message || "重试请求处理失败" },
      { status: 500 }
    );
  }
}
