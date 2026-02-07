/**
 * Markdown 翻译引擎
 * 处理 MinerU 生成的 Markdown 文件的翻译
 */

import { MarkdownProcessor } from "@/lib/markdown/processor";
import { SmartTextChunker } from "@/lib/translation/chunker";
import { TranslationAgentOrchestrator, LogCallback } from "@/lib/translation/orchestrator";
import { ImageTranslator } from "@/lib/image/translator";
import {
  TranslationConfig,
  TextChunk,
  TranslationResult,
  ProgressCallback,
} from "@/types/translation";
import { StatusCallback } from "@/lib/translation/engine";
import { logger } from "@/lib/errors/logger";
import fs from "fs/promises";
import path from "path";

export interface MarkdownTranslationResult {
  translatedMarkdown: string;
  results: TranslationResult[];
  downloadedImages: number;
  totalImages: number;
}

export class MarkdownTranslationEngine {
  private chunker: SmartTextChunker;
  private orchestrator: TranslationAgentOrchestrator;
  private processor: MarkdownProcessor;

  constructor() {
    this.chunker = new SmartTextChunker();
    this.orchestrator = new TranslationAgentOrchestrator();
    this.processor = new MarkdownProcessor();
  }

  /**
   * 翻译 Markdown 文件
   */
  async translate(
    markdownPath: string,
    outputDir: string,
    config: TranslationConfig,
    onProgress?: ProgressCallback,
    onStatus?: StatusCallback,
    onLog?: LogCallback
  ): Promise<MarkdownTranslationResult> {
    const sendStatus = (status: string) => {
      logger.info(status);
      onStatus?.(status);
    };

    try {
      sendStatus("正在处理 Markdown 文件...");

      // 1. 处理 Markdown（下载图片 + 翻译图片）
      const imageTranslationConfig = config.imageTranslation 
        ? {
            apiKey: config.imageTranslation.apiKey,
            endpoint: config.imageTranslation.endpoint,
            model: config.imageTranslation.model,
            size: config.imageTranslation.size,
            mode: config.imageTranslation.mode || "disabled",
            selectedImages: config.imageTranslation.selectedImages,
            autoDetectMinLength: config.imageTranslation.autoDetectMinLength || 5,
            enabled: config.imageTranslation.mode !== "disabled",
          }
        : undefined;

      // 生成图片翻译提示词
      const translationPrompt = imageTranslationConfig && imageTranslationConfig.mode !== "disabled"
        ? this.generateImageTranslationPrompt(config)
        : undefined;

      const processed = await this.processor.process(
        markdownPath, 
        outputDir, 
        onLog,
        imageTranslationConfig,
        translationPrompt,
        config.visionModel // 传递视觉模型配置用于自动检测
      );
      
      logger.info("Markdown 处理完成", {
        imageCount: processed.images.length,
        downloadedCount: processed.metadata.downloadedCount,
        failedCount: processed.metadata.failedCount,
      });

      sendStatus(`图片处理完成: ${processed.metadata.downloadedCount}/${processed.images.length} 张图片下载成功`);

      // 2. 提取需要翻译的文本段落
      const textSegments = this.extractTranslatableSegments(processed.content);
      
      sendStatus(`提取到 ${textSegments.length} 个文本段落`);

      // 3. 对每个段落进行分块
      sendStatus("正在分析文本结构...");
      const allChunks: TextChunk[] = [];
      
      for (let i = 0; i < textSegments.length; i++) {
        const segment = textSegments[i];
        if (segment.text.trim().length === 0) {
          continue;
        }
        
        const chunks = this.chunker.chunk(segment.text, config.chunkOptions);
        
        for (const chunk of chunks) {
          allChunks.push({
            ...chunk,
            id: `seg${i}_${chunk.id}`,
            pageNumber: i + 1, // 使用段落索引作为"页码"
          });
        }
      }

      if (allChunks.length === 0) {
        throw new Error("未提取到可翻译的文本内容");
      }

      // 应用页数限制（Markdown 模式下将块数等同于页数，以便与 PDF 模式行为一致）
      const chunksToTranslate = config.maxPages !== null && config.maxPages > 0
        ? allChunks.slice(0, config.maxPages)
        : allChunks;
      
      if (config.maxPages !== null && config.maxPages > 0 && allChunks.length > config.maxPages) {
        sendStatus(`共 ${allChunks.length} 个翻译块，根据页数限制只翻译前 ${config.maxPages} 个`);
        if (onLog) {
          onLog("info", `页数限制已应用：${config.maxPages}/${allChunks.length} 个块`, {
            maxPages: config.maxPages,
            totalChunks: allChunks.length,
            note: "Markdown 模式下，页数限制按块数计算"
          });
        }
      } else {
        sendStatus(`文本分块完成，共 ${chunksToTranslate.length} 个翻译块`);
      }

      // 4. 执行翻译
      sendStatus(`开始翻译，并发数: ${config.concurrency}，共 ${chunksToTranslate.length} 块`);
      
      const translationResults = await this.orchestrator.translate(
        chunksToTranslate,
        config,
        (progress) => {
          if (onProgress) {
            onProgress({
              ...progress,
              currentMode: "fast",
            });
          }
        },
        sendStatus,
        onLog
      );

      logger.info("翻译完成", {
        totalChunks: chunksToTranslate.length,
        successful: translationResults.filter((r) => r.status === "success").length,
        failed: translationResults.filter((r) => r.status === "failed").length,
      });

      // 5. 重建翻译后的 Markdown（需要知道哪些段落被翻译了）
      // 如果设置了页数限制，只输出翻译的部分；否则输出整个文档（翻译部分+原文）
      const onlyTranslatedPart = config.maxPages !== null && config.maxPages > 0 && chunksToTranslate.length < allChunks.length;
      const translatedMarkdown = this.reconstructMarkdown(
        processed.content,
        textSegments,
        translationResults,
        chunksToTranslate,
        onlyTranslatedPart
      );

      // 6. 保存翻译后的 Markdown
      const outputPath = path.join(outputDir, "translation.md");
      await fs.writeFile(outputPath, translatedMarkdown, "utf-8");

      return {
        translatedMarkdown,
        results: translationResults,
        downloadedImages: processed.metadata.downloadedCount,
        totalImages: processed.images.length,
      };
    } catch (error: any) {
      logger.error("Markdown 翻译失败", {
        markdownPath,
        error: error.message,
      });
      throw error;
    }
  }

  /**
   * 提取可翻译的文本段落
   * 忽略图片、代码块等不需要翻译的内容
   */
  private extractTranslatableSegments(markdown: string): Array<{ text: string; start: number; end: number }> {
    const segments: Array<{ text: string; start: number; end: number }> = [];
    const lines = markdown.split("\n");
    
    let currentSegment = "";
    let segmentStart = 0;
    let inCodeBlock = false;
    let lineIndex = 0;

    for (const line of lines) {
      // 检测代码块
      if (line.trim().startsWith("```")) {
        if (currentSegment.trim()) {
          segments.push({
            text: currentSegment,
            start: segmentStart,
            end: lineIndex,
          });
          currentSegment = "";
        }
        inCodeBlock = !inCodeBlock;
        lineIndex++;
        continue;
      }

      // 跳过代码块内容
      if (inCodeBlock) {
        lineIndex++;
        continue;
      }

      // 跳过图片行
      if (line.trim().startsWith("![")) {
        if (currentSegment.trim()) {
          segments.push({
            text: currentSegment,
            start: segmentStart,
            end: lineIndex,
          });
          currentSegment = "";
        }
        lineIndex++;
        continue;
      }

      // 跳过空行（但保留在段落中）
      if (!currentSegment && line.trim() === "") {
        lineIndex++;
        continue;
      }

      // 累积文本
      if (!currentSegment) {
        segmentStart = lineIndex;
      }
      currentSegment += line + "\n";
      lineIndex++;
    }

    // 添加最后一个段落
    if (currentSegment.trim()) {
      segments.push({
        text: currentSegment,
        start: segmentStart,
        end: lineIndex,
      });
    }

    return segments;
  }

  /**
   * 重建翻译后的 Markdown
   * @param onlyTranslatedPart 是否只输出已翻译的部分（用于页数限制）
   */
  private reconstructMarkdown(
    originalMarkdown: string,
    segments: Array<{ text: string; start: number; end: number }>,
    results: TranslationResult[],
    translatedChunks: TextChunk[],
    onlyTranslatedPart: boolean = false
  ): string {
    const lines = originalMarkdown.split("\n");

    // 获取已翻译的段落索引（从 chunkId 中提取 seg 编号）
    const translatedSegmentIndices = new Set<number>();
    for (const chunk of translatedChunks) {
      const match = chunk.id.match(/^seg(\d+)_/);
      if (match) {
        translatedSegmentIndices.add(parseInt(match[1]));
      }
    }

    // 如果只输出翻译部分，构建包含图片和翻译内容的新文档
    if (onlyTranslatedPart) {
      const translatedContent: string[] = [];
      let resultIndex = 0;
      let lastEndLine = 0;

      for (let segIndex = 0; segIndex < segments.length; segIndex++) {
        // 只处理已翻译的段落
        if (!translatedSegmentIndices.has(segIndex)) {
          continue;
        }

        const segment = segments[segIndex];

        // 添加该段落之前的非文本内容（从上一段结束到本段开始之间的图片、代码块等）
        for (let i = lastEndLine; i < segment.start; i++) {
          const line = lines[i];
          // 保留图片、代码块标记等
          if (line.trim().startsWith("![") || line.trim().startsWith("```") || line.trim() === "") {
            translatedContent.push(line);
          }
        }
        
        // 找到该段落对应的所有翻译结果
        const segmentResults: TranslationResult[] = [];
        
        while (resultIndex < results.length) {
          const result = results[resultIndex];
          if (result.chunkId.startsWith(`seg${segIndex}_`)) {
            segmentResults.push(result);
            resultIndex++;
          } else {
            break;
          }
        }

        // 合并翻译结果
        const translatedText = segmentResults
          .filter(r => r.status === "success")
          .map(r => r.translatedText)
          .join("\n");

        if (translatedText) {
          translatedContent.push(translatedText);
          translatedContent.push(""); // 段落间空行
        }

        lastEndLine = segment.end;
      }

      return translatedContent.join("\n").trim();
    }

    // 否则，替换原文档中的翻译部分，保留其他内容
    const translatedLines = [...lines];
    let resultIndex = 0;
    
    for (let segIndex = 0; segIndex < segments.length; segIndex++) {
      // 跳过未翻译的段落
      if (!translatedSegmentIndices.has(segIndex)) {
        continue;
      }

      const segment = segments[segIndex];
      
      // 找到该段落对应的所有翻译结果
      const segmentResults: TranslationResult[] = [];
      
      while (resultIndex < results.length) {
        const result = results[resultIndex];
        // 检查这个结果是否属于当前段落
        if (result.chunkId.startsWith(`seg${segIndex}_`)) {
          segmentResults.push(result);
          resultIndex++;
        } else {
          break;
        }
      }

      // 合并翻译结果
      const translatedText = segmentResults
        .filter(r => r.status === "success")
        .map(r => r.translatedText)
        .join("\n");

      if (translatedText) {
        // 替换原始段落
        const segmentLines = translatedText.split("\n");
        translatedLines.splice(segment.start, segment.end - segment.start, ...segmentLines);
      }
    }

    return translatedLines.join("\n");
  }

  /**
   * 生成图片翻译提示词
   */
  private generateImageTranslationPrompt(config: TranslationConfig): string {
    const sourceLanguage = config.sourceLanguage === "auto" ? "原文" : this.getLanguageName(config.sourceLanguage);
    const targetLanguage = this.getLanguageName(config.targetLanguage);
    
    let prompt = `请将图片中的${sourceLanguage}文字翻译成${targetLanguage}，保持图片的原始风格、布局和视觉效果不变。`;
    
    if (config.imageTranslation?.additionalPrompt) {
      prompt += ` ${config.imageTranslation.additionalPrompt}`;
    }
    
    return prompt;
  }

  /**
   * 获取语言名称
   */
  private getLanguageName(code: string): string {
    const languageMap: Record<string, string> = {
      "zh": "中文",
      "zh-CN": "简体中文",
      "zh-TW": "繁体中文",
      "en": "英文",
      "ja": "日文",
      "ko": "韩文",
      "fr": "法文",
      "de": "德文",
      "es": "西班牙文",
      "ru": "俄文",
    };
    return languageMap[code] || code;
  }
}
