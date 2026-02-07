/**
 * 翻译引擎
 * 协调完整的翻译管道：PDF 处理 → 文本分块 → Agent 翻译 → 结果收集
 */

import { PDFDocumentProcessor } from "@/lib/pdf/processor";
import { SmartTextChunker } from "./chunker";
import { TranslationAgentOrchestrator, LogCallback } from "./orchestrator";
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

export interface TranslationEngineResult {
  results: TranslationResult[];
  processedDoc: ProcessedDocument;
}

export type StatusCallback = (status: string) => void;

export interface TranslationEngine {
  translate(
    pdfPath: string,
    config: TranslationConfig,
    complexityReport?: ComplexityReport,
    onProgress?: ProgressCallback,
    onStatus?: StatusCallback,
    onLog?: LogCallback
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
    onLog?: LogCallback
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

      // 3. Agent 翻译（带进度和状态回调）
      sendStatus(`开始翻译，并发数: ${config.concurrency}，共 ${allChunks.length} 块`);
      const translationResults = await this.orchestrator.translate(
        allChunks,
        config,
        (progress) => {
          // 更新进度，包含更多信息
          if (onProgress) {
            onProgress({
              ...progress,
              currentMode: this.getCurrentMode(processedDoc.pages, progress.currentPage),
            });
          }
        },
        // 传递状态回调
        (status) => sendStatus(status),
        // 传递日志回调
        onLog
      );

      logger.info("翻译完成", {
        totalChunks: allChunks.length,
        successful: translationResults.filter((r) => r.status === "success").length,
        failed: translationResults.filter((r) => r.status === "failed").length,
        skipped: translationResults.filter((r) => r.status === "skipped").length,
      });

      return {
        results: translationResults,
        processedDoc,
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
