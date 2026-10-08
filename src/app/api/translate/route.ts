/**
 * 翻译 API 端点（带 SSE 支持）
 * POST /api/translate
 */

import { NextResponse } from "next/server";
import { TranslateRequest, TranslateEvent } from "@/types/api";
import { DocumentTranslationEngine } from "@/lib/translation/engine";
import { MarkdownTranslationEngine } from "@/lib/markdown/engine";
import { generateAllOutputs } from "@/lib/output/generator";
import { tempFileManager } from "@/lib/storage/temp";
import { getTranslationModelConfig, getVisionModelConfig } from "@/lib/config/models";
import { getEnvConfig } from "@/lib/config/env";
import { ParseMode, ComplexityReport } from "@/types/pdf";
import { TranslationConfig, TranslationProgress, ChunkDebugEntry, TaskDebugMeta, TranslationDebugLog, LlmCallLogEntry } from "@/types/translation";
import { PDFComplexityAnalyzer } from "@/lib/pdf/analyzer";
import { logger } from "@/lib/errors/logger";
import fs from "fs/promises";
import path from "path";

export async function POST(request: Request): Promise<Response> {
  const encoder = new TextEncoder();
  let abortController: AbortController | null = null;

  const stream = new ReadableStream({
    async start(controller) {
      try {
        // 1. 解析请求
        const body = (await request.json()) as TranslateRequest;
        const { taskId, config: requestConfig } = body;

        // 检查取消信号
        abortController = new AbortController();
        request.signal?.addEventListener("abort", () => {
          abortController?.abort();
        });

        // 2. 获取任务目录和文件路径
        const dirs = tempFileManager.getTaskDirectories(taskId);
        const uploadedFiles = await fs.readdir(dirs.upload).catch(() => []);
        
        // 检测文件类型
        const pdfFile = uploadedFiles.find((f) => f.endsWith(".pdf"));
        const mdFile = uploadedFiles.find((f) => f.endsWith(".md"));
        const isMarkdown = !!mdFile;

        if (!pdfFile && !mdFile) {
          throw new Error("未找到上传的文件");
        }

        const inputFilePath = isMarkdown ? path.join(dirs.upload, mdFile!) : path.join(dirs.upload, pdfFile!);

        // 3. 如果是 PDF，复制到输出目录
        if (!isMarkdown) {
          await fs.mkdir(dirs.output, { recursive: true });
          const originalPdfPath = path.join(dirs.output, "original.pdf");
          await fs.copyFile(inputFilePath, originalPdfPath);
        }

        // 4. 构建翻译配置
        const envConfig = getEnvConfig();
        const translationConfig: TranslationConfig = {
          sourceLanguage: requestConfig.sourceLanguage,
          targetLanguage: requestConfig.targetLanguage,
          domainContext: requestConfig.domainContext,
          parseMode: requestConfig.parseMode as ParseMode,
          translationModel: getTranslationModelConfig(envConfig),
          visionModel: getVisionModelConfig(envConfig),
          concurrency: requestConfig.concurrency || envConfig.concurrency.maxConcurrent,
          rateLimit: requestConfig.rateLimit || envConfig.concurrency.rateLimit || 10,
          maxRetries: 3,
          maxPages: requestConfig.maxPages !== undefined ? requestConfig.maxPages : null,
          terminologyStrategy: (requestConfig.terminologyStrategy as TranslationConfig["terminologyStrategy"]) ?? "one-shot",
          chunkOptions: {
            minSize: requestConfig.chunkSize
              ? requestConfig.chunkSize - 100
              : envConfig.chunking.minSize,
            maxSize: requestConfig.chunkSize || envConfig.chunking.maxSize,
            overlap: requestConfig.overlap || envConfig.chunking.overlap,
          },
          // 图片翻译配置：优先使用前端传来的配置,否则使用环境变量
          imageTranslation: requestConfig.imageTranslation?.mode && requestConfig.imageTranslation.mode !== "disabled"
            ? {
                enabled: true,
                mode: requestConfig.imageTranslation.mode,
                selectedImages: requestConfig.imageTranslation.selectedImages,
                autoDetectMinLength: requestConfig.imageTranslation.autoDetectMinLength || 5,
                apiKey: requestConfig.imageTranslation.apiKey || process.env.IMAGE_TRANSLATION_API_KEY || "",
                endpoint: requestConfig.imageTranslation.endpoint || process.env.IMAGE_TRANSLATION_ENDPOINT,
                model: requestConfig.imageTranslation.model || process.env.IMAGE_TRANSLATION_MODEL,
                size: requestConfig.imageTranslation.size || process.env.IMAGE_TRANSLATION_SIZE,
                additionalPrompt: requestConfig.imageTranslation.additionalPrompt,
              }
            : undefined,
        };

        // 4. 创建翻译引擎
        const engine = new DocumentTranslationEngine();
        const startTime = Date.now();

        // 发送状态事件的辅助函数
        const sendStatus = (status: string) => {
          if (!abortController?.signal.aborted) {
            const event = { type: "status", data: { status } };
            const data = `data: ${JSON.stringify(event)}\n\n`;
            controller.enqueue(encoder.encode(data));
          }
        };

        sendStatus("正在准备翻译任务...");

        const enableDebugLog = process.env.ENABLE_TRANSLATION_DEBUG_LOG === "true";
        const enableLlmLog = process.env.ENABLE_LLM_IO_LOG === "true";
        const debugChunks: ChunkDebugEntry[] = [];
        const llmCalls: LlmCallLogEntry[] = [];

        const onChunkComplete = (chunkId: string, translatedText: string, pageNumber?: number) => {
          if (abortController?.signal.aborted) return;
          const event: TranslateEvent = {
            type: "chunk-complete",
            data: { chunkId, translatedText, pageNumber },
          };
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        };

        const onChunkDebug = enableDebugLog
          ? (entry: ChunkDebugEntry) => { debugChunks.push(entry); }
          : undefined;

        const onLlmCall = enableLlmLog ? (entry: LlmCallLogEntry) => { llmCalls.push(entry); } : undefined;

        // 发送日志事件的辅助函数
        const sendLog = (
          level: "info" | "warn" | "error" | "debug",
          message: string,
          details?: Record<string, any>
        ) => {
          if (!abortController?.signal.aborted) {
            const event: TranslateEvent = {
              type: "log",
              data: { level, message, details },
            };
            const data = `data: ${JSON.stringify(event)}\n\n`;
            controller.enqueue(encoder.encode(data));
          }
        };

        // 4.5 根据文件类型执行不同的翻译流程
        let lastProgress: TranslationProgress | null = null as TranslationProgress | null;
        let results: any[];
        let totalPages: number;
        let terminology: Array<{ source: string; target: string }> | undefined;

        if (isMarkdown) {
          // Markdown 文件翻译
          sendStatus("正在处理 Markdown 文件...");
          
          const mdEngine = new MarkdownTranslationEngine();
          const mdResult = await mdEngine.translate(
            inputFilePath,
            dirs.output,
            translationConfig,
            (progress) => {
              lastProgress = progress;
              if (!abortController?.signal.aborted) {
                const event: TranslateEvent = {
                  type: "progress",
                  data: progress,
                };
                controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
              }
            },
            sendStatus,
            sendLog,
            abortController?.signal,
            onChunkComplete,
            onChunkDebug,
            onLlmCall
          );

          results = mdResult.results;
          totalPages = 1; // Markdown 没有页数概念
          terminology = mdResult.terminology;
          sendStatus(`Markdown 翻译完成，图片: ${mdResult.downloadedImages}/${mdResult.totalImages}`);
        } else {
          // PDF 文件翻译（原有逻辑）
          let complexityReport: ComplexityReport | undefined;
          if (translationConfig.parseMode === ParseMode.AUTO) {
            sendStatus("正在分析 PDF 复杂度...");
            const analyzer = new PDFComplexityAnalyzer();
            complexityReport = await analyzer.analyze(inputFilePath);
            logger.info("获取复杂度报告用于自动模式", { 
              totalPages: complexityReport.totalPages,
              recommendation: complexityReport.recommendation 
            });
          }

          const engine = new DocumentTranslationEngine();
          const { results: pdfResults, processedDoc: processed, terminology: pdfTerminology } = await engine.translate(
            inputFilePath,
            translationConfig,
            complexityReport,
            (progress) => {
              lastProgress = progress;
              if (!abortController?.signal.aborted) {
                const event: TranslateEvent = {
                  type: "progress",
                  data: progress,
                };
                controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
              }
            },
            sendStatus,
            sendLog,
            abortController?.signal,
            onChunkComplete,
            onChunkDebug,
            onLlmCall
          );

          results = pdfResults;
          totalPages = processed.pages.length;
          terminology = pdfTerminology;

          // 生成其他格式输出（PDF），传入 overlap 以便拼接时去重
          const outputs = await generateAllOutputs(results, processed.images, {
            sourceLanguage: translationConfig.sourceLanguage,
            targetLanguage: translationConfig.targetLanguage,
            taskId,
            outputDir: dirs.output,
            markdownOptions: {
              allPages: processed.pages,
              overlap: translationConfig.chunkOptions?.overlap ?? 200,
            },
          });

          await fs.writeFile(path.join(dirs.output, "translation.md"), outputs.markdown, "utf-8");
          await fs.writeFile(path.join(dirs.output, "translation.html"), outputs.html, "utf-8");
          await fs.writeFile(path.join(dirs.output, "translation.txt"), outputs.plainText, "utf-8");
        }

        // 如果是 Markdown，也生成 HTML 和 TXT 输出
        if (isMarkdown) {
          sendStatus("正在生成其他格式...");
          
          // 读取翻译后的 Markdown
          const translatedMd = await fs.readFile(path.join(dirs.output, "translation.md"), "utf-8");
          
          // 生成用于 ZIP 的 HTML（图片使用相对路径）
          const generateHTML = (useRelativePath: boolean) => {
            const htmlContent = translatedMd.split('\n').map(line => {
              if (line.startsWith('# ')) return `<h1>${line.slice(2)}</h1>`;
              if (line.startsWith('## ')) return `<h2>${line.slice(3)}</h2>`;
              if (line.startsWith('### ')) return `<h3>${line.slice(4)}</h3>`;
              if (line.match(/^!\[.*\]\((.+)\)$/)) {
                const match = line.match(/^!\[(.*)\]\((.+)\)$/);
                if (!match) return line;
                let imgPath = match[2];
                // 根据用途选择不同的路径格式
                if (useRelativePath) {
                  // ZIP 包中使用相对路径（./images/xxx.jpg 保持不变）
                  imgPath = imgPath; // 保持原样
                } else {
                  // 在线预览使用 API 路径
                  if (imgPath.startsWith('./images/')) {
                    imgPath = `/api/output/${taskId}/${imgPath.slice(2)}`;
                  }
                }
                return `<img src="${imgPath}" alt="${match[1]}" />`;
              }
              if (line.trim() === '') return '<br />';
              return `<p>${line}</p>`;
            }).join('\n');
            
            return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>翻译结果</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 900px; margin: 40px auto; padding: 20px; line-height: 1.6; }
    img { max-width: 100%; height: auto; }
    pre { background: #f5f5f5; padding: 15px; overflow-x: auto; border-radius: 5px; }
    code { background: #f5f5f5; padding: 2px 6px; border-radius: 3px; }
    h1, h2, h3 { margin-top: 24px; margin-bottom: 16px; }
  </style>
</head>
<body>
${htmlContent}
</body>
</html>`;
          };
          
          // 生成用于在线预览的 HTML（API 路径）
          const htmlForWeb = generateHTML(false);
          await fs.writeFile(path.join(dirs.output, "translation.html"), htmlForWeb, "utf-8");
          
          // 生成用于 ZIP 的 HTML（相对路径）
          const htmlForZip = generateHTML(true);
          
          // 生成纯文本（移除 Markdown 语法）
          const plainText = translatedMd
            .replace(/^#{1,6}\s+/gm, '') // 移除标题符号
            .replace(/!\[.*?\]\(.*?\)/g, '') // 移除图片
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // 移除链接，保留文字
            .replace(/\*\*(.+?)\*\*/g, '$1') // 移除加粗
            .replace(/\*(.+?)\*/g, '$1') // 移除斜体
            .replace(/`(.+?)`/g, '$1'); // 移除代码标记
          
          await fs.writeFile(path.join(dirs.output, "translation.txt"), plainText, "utf-8");
          
          // 创建 ZIP 包（包含图片）
          sendStatus("正在打包文件...");
          try {
            const { createZipPackage } = await import("@/lib/output/zipper");
            
            // 收集图片文件信息
            const imagesDir = path.join(dirs.output, "images");
            const imageFiles: any[] = [];
            try {
              const files = await fs.readdir(imagesDir);
              for (const file of files) {
                imageFiles.push({
                  path: path.join(imagesDir, file),
                  filename: file,
                });
              }
            } catch (error) {
              logger.warn("读取图片目录失败", { imagesDir, error });
            }
            
            await createZipPackage({
              taskId,
              outputDir: dirs.output,
              markdown: translatedMd,
              html: htmlForZip, // 使用相对路径的 HTML
              plainText,
              images: imageFiles,
            });
          } catch (error: any) {
            logger.error("创建 ZIP 包失败", { taskId, error: error.message });
          }
        }

        if (enableDebugLog && debugChunks.length > 0) {
          const resultByChunkId = new Map(results.map((r: { chunkId: string; translatedText: string }) => [r.chunkId, r.translatedText]));
          for (const entry of debugChunks) {
            entry.postProcessedTranslation = resultByChunkId.get(entry.chunkId);
          }
          const successful = results.filter((r: { status: string }) => r.status === "success").length;
          const failed = results.filter((r: { status: string }) => r.status === "failed").length;
          const skipped = results.filter((r: { status: string }) => r.status === "skipped").length;
          const meta: TaskDebugMeta = {
            taskId,
            startedAt: new Date(startTime).toISOString(),
            finishedAt: new Date().toISOString(),
            sourceLanguage: translationConfig.sourceLanguage,
            targetLanguage: translationConfig.targetLanguage,
            totalChunks: results.length,
            successfulChunks: successful,
            failedChunks: failed,
            skippedChunks: skipped,
            cancelled: abortController?.signal.aborted ?? false,
          };
          const debugLog: TranslationDebugLog = { meta, chunks: debugChunks };
          await fs.writeFile(
            path.join(dirs.output, "translation-debug.json"),
            JSON.stringify(debugLog, null, 2),
            "utf-8"
          );
        }

        if (enableLlmLog && llmCalls.length > 0) {
          await fs.writeFile(
            path.join(dirs.output, "llm-calls.json"),
            JSON.stringify(llmCalls, null, 2),
            "utf-8"
          );
        }

        // 检查是否已取消
        if (abortController?.signal.aborted) {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ type: "error", data: { message: "任务已取消", code: "CANCELLED" } })}\n\n`
            )
          );
          controller.close();
          return;
        }

        // 6. 读取已生成的 translation.md（无论是 PDF 还是 Markdown）
        const translatedMarkdown = await fs.readFile(
          path.join(dirs.output, "translation.md"),
          "utf-8"
        );

        // 7. 推送完成事件
        const duration = Math.round((Date.now() - startTime) / 1000);
        
        if (!abortController?.signal.aborted) {
          const completeEvent: TranslateEvent = {
            type: "complete",
            data: {
              taskId,
              outputPaths: {
                markdown: `/api/output/${taskId}/translation.md`,
                html: `/api/output/${taskId}/translation.html`,
                plainText: `/api/output/${taskId}/translation.txt`,
                zip: `/api/output/${taskId}/result.zip`,
              },
              statistics: {
                totalPages,
                totalChunks: results.length,
                successfulChunks: results.filter((r) => r.status === "success").length,
                failedChunks: results.filter((r) => r.status === "failed").length,
                skippedChunks: results.filter((r) => r.status === "skipped").length,
                duration,
              },
              // 从最后的 progress 获取完整的失败信息（包含 originalText 用于重试）
              failedChunksDetails: lastProgress && lastProgress.failedChunksList
                ? lastProgress.failedChunksList.map((f) => ({
                    chunkId: f.chunkId,
                    pageNumber: f.pageNumber,
                    error: f.error,
                    originalText: f.originalText,
                  }))
                : [],
              terminology,
            },
          };

          const completeData = JSON.stringify(completeEvent);
          controller.enqueue(encoder.encode(`data: ${completeData}\n\n`));
        }
        
        controller.close();

        logger.info("翻译完成", {
          taskId,
          duration,
          totalChunks: results.length,
          successful: results.filter((r) => r.status === "success").length,
        });
      } catch (error: any) {
        const isAbort = error?.name === "AbortError" || abortController?.signal.aborted;
        if (isAbort) {
          logger.info("翻译任务已取消");
          const cancelEvent: TranslateEvent = {
            type: "error",
            data: { message: "任务已取消", code: "CANCELLED" },
          };
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(cancelEvent)}\n\n`));
        } else {
          logger.error("翻译失败", { error: error.message });
          const errorEvent: TranslateEvent = {
            type: "error",
            data: {
              message: error.message || "未知错误",
              code: error.errorCode || "TRANSLATION_ERROR",
            },
          };
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(errorEvent)}\n\n`));
        }
        controller.close();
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
}
