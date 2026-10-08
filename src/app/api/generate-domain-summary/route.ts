/**
 * 生成领域摘要 API 端点
 * POST /api/generate-domain-summary
 * 根据文档首尾页生成领域描述
 */

import { NextResponse } from "next/server";
import { tempFileManager } from "@/lib/storage/temp";
import { generateDomainSummary } from "@/lib/translation/domain-summary";
import { PDFDocumentProcessor } from "@/lib/pdf/processor";
import { MarkdownProcessor } from "@/lib/markdown/processor";
import { SmartTextChunker } from "@/lib/translation/chunker";
import { getTranslationModelConfig, getVisionModelConfig } from "@/lib/config/models";
import { getEnvConfig } from "@/lib/config/env";
import { TranslationConfig } from "@/types/translation";
import { ParseMode } from "@/types/pdf";
import { logger } from "@/lib/errors/logger";
import fs from "fs/promises";
import path from "path";

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await request.json();
    const { taskId } = body;

    if (!taskId) {
      return NextResponse.json({ error: "缺少 taskId" }, { status: 400 });
    }

    // 获取任务目录和文件
    const dirs = tempFileManager.getTaskDirectories(taskId);
    const uploadedFiles = await fs.readdir(dirs.upload).catch(() => []);
    const pdfFile = uploadedFiles.find((f) => f.endsWith(".pdf"));
    const mdFile = uploadedFiles.find((f) => f.endsWith(".md"));
    const isMarkdown = !!mdFile;

    if (!pdfFile && !mdFile) {
      return NextResponse.json({ error: "未找到上传的文件" }, { status: 404 });
    }

    const inputFilePath = isMarkdown
      ? path.join(dirs.upload, mdFile!)
      : path.join(dirs.upload, pdfFile!);

    // 构建基础配置（用于分块和模型调用）
    const envConfig = getEnvConfig();
    const config: TranslationConfig = {
      sourceLanguage: "auto",
      targetLanguage: "zh-CN",
      domainContext: "",
      parseMode: ParseMode.FAST, // 快速模式提取文本即可
      translationModel: getTranslationModelConfig(envConfig),
      visionModel: getVisionModelConfig(envConfig),
      concurrency: 1,
      rateLimit: 10,
      maxRetries: 1,
      maxPages: null,
      chunkOptions: {
        minSize: envConfig.chunking.minSize,
        maxSize: envConfig.chunking.maxSize,
        overlap: envConfig.chunking.overlap,
      },
    };

    const chunker = new SmartTextChunker();
    let chunks: any[] = [];

    if (isMarkdown) {
      // Markdown: 读取内容，提取段落，分块
      const processor = new MarkdownProcessor();
      const content = await fs.readFile(inputFilePath, "utf-8");
      const segments = extractTranslatableSegments(content);
      
      for (let i = 0; i < segments.length; i++) {
        const segment = segments[i];
        if (segment.text.trim().length === 0) continue;
        const segmentChunks = chunker.chunk(segment.text, config.chunkOptions);
        for (const chunk of segmentChunks) {
          chunks.push({
            ...chunk,
            id: `seg${i}_${chunk.id}`,
            pageNumber: i + 1,
          });
        }
      }
    } else {
      // PDF: 提取文本，分块
      const processor = new PDFDocumentProcessor();
      const processedDoc = await processor.process(inputFilePath, ParseMode.FAST);
      
      for (const page of processedDoc.pages) {
        if (page.text.trim().length === 0) continue;
        const pageChunks = chunker.chunk(page.text, config.chunkOptions);
        for (const chunk of pageChunks) {
          chunks.push({
            ...chunk,
            id: `page${page.pageNumber}_${chunk.id}`,
            pageNumber: page.pageNumber,
          });
        }
      }
    }

    if (chunks.length === 0) {
      return NextResponse.json({ error: "未提取到文本内容" }, { status: 400 });
    }

    // 生成领域摘要
    const summary = await generateDomainSummary(chunks, config);

    if (!summary) {
      return NextResponse.json({ error: "领域摘要生成失败" }, { status: 500 });
    }

    return NextResponse.json({ summary });
  } catch (error: any) {
    logger.error("生成领域摘要失败", { error: error.message });
    return NextResponse.json(
      { error: error.message || "生成领域摘要失败" },
      { status: 500 }
    );
  }
}

/**
 * 提取 Markdown 中可翻译的文本段落（简化版，复用 engine 的逻辑）
 */
function extractTranslatableSegments(markdown: string): Array<{ text: string; start: number; end: number }> {
  const lines = markdown.split("\n");
  const segments: Array<{ text: string; start: number; end: number }> = [];
  let currentSegment: string[] = [];
  let segmentStart = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // 跳过代码块、图片、HTML 标签等
    if (
      trimmed.startsWith("```") ||
      trimmed.startsWith("![") ||
      trimmed.startsWith("<") ||
      trimmed.startsWith("<!--") ||
      trimmed.match(/^#{1,6}\s*$/)
    ) {
      if (currentSegment.length > 0) {
        segments.push({
          text: currentSegment.join("\n"),
          start: segmentStart,
          end: i,
        });
        currentSegment = [];
      }
      continue;
    }

    if (currentSegment.length === 0) {
      segmentStart = i;
    }
    currentSegment.push(line);
  }

  if (currentSegment.length > 0) {
    segments.push({
      text: currentSegment.join("\n"),
      start: segmentStart,
      end: lines.length,
    });
  }

  return segments;
}
