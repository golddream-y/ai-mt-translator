/**
 * 翻译引擎
 * 协调完整的翻译管道：PDF 处理 → 文本分块 → Agent 翻译 → 结果收集
 */

import { PDFDocumentProcessor } from "@/lib/pdf/processor";
import { SmartTextChunker } from "./chunker";
import { TranslationAgentOrchestrator, LogCallback } from "./orchestrator";
import { extractTerminology } from "./terminology-extractor";
import { runWaveTranslation } from "./wave-runner";
import { postProcessTranslationResults } from "./post-processor";
import {
  ProcessedDocument,
  ParseMode,
  ComplexityReport,
} from "@/types/pdf";
import {
  TranslationConfig,
  TextChunk,
  TranslationResult,
  TranslationProgress,
  ProgressCallback,
} from "@/types/translation";
import { getEnvConfig } from "@/lib/config/env";
import { logger } from "@/lib/errors/logger";

/** 用于结果页展示的术语条 */
export type TerminologyEntry = { source: string; target: string };

export interface TranslationEngineResult {
  results: TranslationResult[];
  processedDoc: ProcessedDocument;
  /** 本次翻译使用的术语表（one-shot 或 wave 累计），供结果页展示 */
  terminology?: TerminologyEntry[];
}

export type StatusCallback = (status: string) => void;

export interface TranslationEngine {
  translate(
    pdfPath: string,
    config: TranslationConfig,
    complexityReport?: ComplexityReport,
    onProgress?: ProgressCallback,
    onStatus?: StatusCallback,
    onLog?: LogCallback,
    signal?: AbortSignal
  ): Promise<TranslationEngineResult>;
}

export class DocumentTranslationEngine implements TranslationEngine {
  private processor: PDFDocumentProcessor;
  private chunker: SmartTextChunker;
  private orchestrator: TranslationAgentOrchestrator;

  constructor() {
    this.processor = new PDFDocumentProcessor();
    this.chunker = new SmartTextChunker();
    this.orchestrator = new TranslationAgentOrchestrator();
  }

  /**
   * 执行完整翻译流程
   */
  async translate(
    pdfPath: string,
    config: TranslationConfig,
    complexityReport?: ComplexityReport,
    onProgress?: ProgressCallback,
    onStatus?: StatusCallback,
    onLog?: LogCallback,
    signal?: AbortSignal,
    onChunkComplete?: (chunkId: string, translatedText: string, pageNumber?: number) => void,
    onChunkDebug?: (entry: import("@/types/translation").ChunkDebugEntry) => void,
    onLlmCall?: (entry: import("@/types/translation").LlmCallLogEntry) => void
  ): Promise<TranslationEngineResult> {
    logger.info("开始翻译流程", { pdfPath, parseMode: config.parseMode });
    
    const sendStatus = (status: string) => {
      logger.info(status);
      onStatus?.(status);
    };

    try {
      // 1. 处理 PDF（提取文本和图像）
      sendStatus("正在提取 PDF 文本内容...");
      const processedDoc = await this.processor.process(
        pdfPath,
        config.parseMode,
        complexityReport
      );

      // 根据配置限制翻译页数
      let limitedPages = processedDoc.pages;
      if (config.maxPages && config.maxPages > 0) {
        limitedPages = processedDoc.pages.slice(0, config.maxPages);
        logger.info(`页数限制已启用：仅翻译前 ${config.maxPages} 页`, {
          totalPages: processedDoc.pages.length,
          translatingPages: limitedPages.length,
        });
      }

      logger.info("PDF 处理完成", {
        totalPages: processedDoc.pages.length,
        translatingPages: limitedPages.length,
        imagesCount: processedDoc.images.length,
      });

      // 2. 按页面分块（确保不跨页，每个chunk都有明确的页码）
      sendStatus("正在分析文本结构...");
      const allChunks: TextChunk[] = [];
      
      for (const page of limitedPages) {
        if (page.text.trim().length === 0) {
          continue; // 跳过空页
        }
        
        // 对每个页面单独分块
        const pageChunks = this.chunker.chunk(page.text, config.chunkOptions);
        
        // 为这些块添加页码
        for (const chunk of pageChunks) {
          allChunks.push({
            ...chunk,
            id: `page${page.pageNumber}_${chunk.id}`,
            pageNumber: page.pageNumber,
          });
        }
      }

      if (allChunks.length === 0) {
        throw new Error("PDF 中未提取到文本内容");
      }

      sendStatus(`文本分块完成，共 ${allChunks.length} 个翻译块`);
      logger.info("文本分块完成", {
        totalChunks: allChunks.length,
        avgChunkSize: Math.round(
          allChunks.reduce((sum, c) => sum + c.text.length, 0) / allChunks.length
        ),
      });

      // 3. 术语表：按策略分支（none / one-shot / wave）
      const strategy = config.terminologyStrategy ?? "one-shot";
      let terminology: Map<string, string> | undefined;

      if (signal?.aborted) {
        throw new DOMException("任务已取消", "AbortError");
      }

      if (strategy === "none") {
        terminology = undefined;
        sendStatus("未使用术语表，将仅使用领域上下文进行翻译");
      } else if (strategy === "wave") {
        terminology = undefined;
        sendStatus("使用波次增量术语翻译，按波进行…");
        onLog?.("info", "术语策略: 波次增量，按波翻译并积累术语，每波合并后注入下一波", {
          strategy: "wave",
          chunkCount: allChunks.length,
        });
      } else {
        // one-shot：翻译前一次提取，所有块共用
        if (allChunks.length > 0) {
          try {
            sendStatus("正在提取关键术语...");
            terminology = await extractTerminology(allChunks, config, onLlmCall);
            if (signal?.aborted) throw new DOMException("任务已取消", "AbortError");
            if (terminology && terminology.size > 0) {
              sendStatus(`术语表已生成，共 ${terminology.size} 条术语`);
              if (onLog) {
                onLog("info", `术语表已生成，共 ${terminology.size} 条术语`, {
                  terminologyCount: terminology.size,
                  preview: Array.from(terminology.entries()).slice(0, 5).map(([k, v]) => `${k} -> ${v}`).join(", ")
                });
              }
            } else {
              sendStatus("未提取到术语，将使用领域上下文进行翻译");
            }
          } catch (error: any) {
            logger.warn("术语提取失败，将继续翻译但不使用术语表", { error: error.message });
            if (onLog) onLog("warn", "术语提取失败，将继续翻译但不使用术语表", { error: error.message });
            terminology = undefined;
          }
        } else {
          terminology = undefined;
        }
      }

      // 4. Agent 翻译（带进度和状态回调）
      const progressWrapper = (progress: TranslationProgress) => {
        if (onProgress) {
          onProgress({
            ...progress,
            currentMode: this.getCurrentMode(processedDoc.pages, progress.currentPage),
          });
        }
      };
      let translationResults: TranslationResult[];
      let usedTerminology: TerminologyEntry[] | undefined;
      if (strategy === "wave") {
        const waveOut = await runWaveTranslation(
          allChunks,
          config,
          this.orchestrator,
          progressWrapper,
          sendStatus,
          onLog,
          signal,
          { onChunkComplete, onChunkDebug, onLlmCall }
        );
        translationResults = waveOut.results;
        usedTerminology = waveOut.terminology.size > 0
          ? Array.from(waveOut.terminology.entries()).map(([source, target]) => ({ source, target }))
          : undefined;
      } else {
        translationResults = await this.orchestrator.translate(
          allChunks,
          config,
          progressWrapper,
          (status) => sendStatus(status),
          onLog,
          terminology,
          signal,
          { onChunkComplete, onChunkDebug, onLlmCall }
        );
        usedTerminology = terminology && terminology.size > 0
          ? Array.from(terminology.entries()).map(([source, target]) => ({ source, target }))
          : undefined;
      }

      if (signal?.aborted) {
        throw new DOMException("任务已取消", "AbortError");
      }

      logger.info("翻译完成", {
        totalChunks: allChunks.length,
        successful: translationResults.filter((r) => r.status === "success").length,
        failed: translationResults.filter((r) => r.status === "failed").length,
        skipped: translationResults.filter((r) => r.status === "skipped").length,
      });

      // 重组前按 chunkId 排序，保证正文顺序与原文一致
      const sortedResults = this.sortTranslationResultsByChunkId(translationResults);

      // 后处理：页码清理、边界去重、术语统一等
      sendStatus("正在进行后处理优化...");
      const postProcessedResults = postProcessTranslationResults(sortedResults, {
        removePageNumbers: true,
        fixRunOnSections: true,
        normalizeListFormat: true,
        fixTypos: true,
        boundaryDedup: true,
        terminology: terminology,
      });
      sendStatus("后处理完成");

      return {
        results: postProcessedResults,
        processedDoc,
        terminology: usedTerminology,
      };
    } catch (error: any) {
      logger.error("翻译流程失败", {
        pdfPath,
        error: error.message,
      });
      throw error;
    }
  }

  /**
   * 按 chunkId 排序翻译结果（page1_chunk_0, page1_chunk_1, page2_chunk_0, ...）
   */
  private sortTranslationResultsByChunkId(results: TranslationResult[]): TranslationResult[] {
    return [...results].sort((a, b) => {
      const aMatch = a.chunkId.match(/^page(\d+)_chunk_(\d+)$/);
      const bMatch = b.chunkId.match(/^page(\d+)_chunk_(\d+)$/);
      if (!aMatch || !bMatch) return a.chunkId.localeCompare(b.chunkId);
      const pageA = parseInt(aMatch[1], 10);
      const pageB = parseInt(bMatch[1], 10);
      if (pageA !== pageB) return pageA - pageB;
      return parseInt(aMatch[2], 10) - parseInt(bMatch[2], 10);
    });
  }

  /**
   * 获取当前使用的解析模式
   */
  private getCurrentMode(
    pages: ProcessedDocument["pages"],
    currentPage: number
  ): "fast" | "precision" {
    const page = pages.find((p) => p.pageNumber === currentPage);
    return page?.parseMode || "fast";
  }
}
