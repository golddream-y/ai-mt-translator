/**
 * 文件分析 API 端点
 * POST /api/analyze
 */

import { NextResponse } from "next/server";
import { AnalyzeResponse } from "@/types/api";
import { PDFValidator } from "@/lib/pdf/validator";
import { PDFComplexityAnalyzer } from "@/lib/pdf/analyzer";
import { MarkdownProcessor } from "@/lib/markdown/processor";
import { ParseMode } from "@/types/pdf";
import { tempFileManager } from "@/lib/storage/temp";
import { logger } from "@/lib/errors/logger";
import { v4 as uuidv4 } from "uuid";
import fs from "fs/promises";
import path from "path";

// 简单的语言检测函数，基于文本内容
function detectLanguageFromText(text: string): string {
  // 统计各类字符
  const chineseChars = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const japaneseChars = (text.match(/[\u3040-\u309f\u30a0-\u30ff]/g) || []).length;
  const koreanChars = (text.match(/[\uac00-\ud7af]/g) || []).length;
  const latinChars = (text.match(/[a-zA-Z]/g) || []).length;
  
  const total = chineseChars + japaneseChars + koreanChars + latinChars;
  if (total === 0) return "unknown";
  
  // 根据字符比例判断语言
  if (chineseChars / total > 0.3) return "zh";
  if (japaneseChars / total > 0.1) return "ja";
  if (koreanChars / total > 0.1) return "ko";
  if (latinChars / total > 0.5) return "en";
  
  return "unknown";
}

export async function POST(request: Request): Promise<NextResponse<AnalyzeResponse>> {
  try {
    // 1. 解析 multipart/form-data
    const formData = await request.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json(
        { success: false, error: "未提供文件" } as any,
        { status: 400 }
      );
    }

    // 2. 生成任务 ID
    const taskId = uuidv4();

    // 3. 创建任务目录
    const dirs = await tempFileManager.createTaskDirectory(taskId);

    // 4. 保存上传的文件
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const filePath = path.join(dirs.upload, file.name);
    await fs.writeFile(filePath, buffer);

    logger.info("文件上传成功", { taskId, filename: file.name, size: file.size });

    // 判断文件类型
    const isMarkdown = file.name.endsWith(".md");
    const isPdf = file.name.endsWith(".pdf");

    if (!isMarkdown && !isPdf) {
      return NextResponse.json(
        { success: false, error: "不支持的文件类型" } as any,
        { status: 400 }
      );
    }

    // 5. 根据文件类型进行不同的处理
    if (isMarkdown) {
      // Markdown 文件处理
      logger.info("检测到 Markdown 文件，开始处理", { taskId });
      
      const processor = new MarkdownProcessor();
      const markdownContent = await fs.readFile(filePath, "utf-8");
      
      // 分析 markdown 文件
      const analysis = processor.analyzeMarkdown(markdownContent);
      const images = processor.extractImageInfo(markdownContent);
      
      logger.info("Markdown 文件分析完成", {
        taskId,
        totalLines: analysis.totalLines,
        imageCount: analysis.imageCount,
        estimatedPages: analysis.estimatedPages,
      });

      // 检测语言
      const detectedLanguage = detectLanguageFromText(markdownContent.slice(0, 2000));

      // 返回 markdown 文件的分析结果
      return NextResponse.json({
        success: true,
        taskId,
        validation: {
          valid: true,
          metadata: {
            pageCount: analysis.estimatedPages,
            fileSize: file.size,
            isEncrypted: false, // Markdown 文件不加密
          },
        },
        complexity: {
          totalPages: analysis.estimatedPages,
          analyzedPages: analysis.estimatedPages,
          recommendation: ParseMode.FAST,
          pageComplexity: [],
          statistics: {
            simplePages: analysis.estimatedPages,
            complexPages: 0,
          },
        },
        detectedLanguage: detectedLanguage === "unknown" ? "en" : detectedLanguage,
        fileType: "markdown" as const,
        markdownInfo: {
          totalLines: analysis.totalLines,
          imageCount: analysis.imageCount,
          remoteImages: images.length,
          // 返回图片列表供前端预览和选择
          images: images.map(img => ({
            url: img.url,
            alt: img.alt,
            filename: img.filename,
          })),
        },
      });
    }

    // PDF 文件处理（原有逻辑）
    // 5. 验证文件
    const validator = new PDFValidator();
    const validation = await validator.validate(filePath);

    if (!validation.valid) {
      logger.warn("文件验证失败", { taskId, error: validation.error });
      return NextResponse.json(
        {
          success: false,
          taskId,
          validation,
          error: validation.error,
        } as any,
        { status: 400 }
      );
    }

    // 6. 分析复杂度（所有页面）
    const analyzer = new PDFComplexityAnalyzer();
    const complexity = await analyzer.analyze(filePath); // 不传 maxPages，分析所有页面

    // 7. 检测语言 - 从复杂度分析器获取的文本进行检测
    let detectedLanguage = "en";
    try {
      // 复杂度分析器已经提取了每页的文本，直接使用
      if (complexity.pageComplexity && complexity.pageComplexity.length > 0) {
        // 收集前几页的文本样本
        let sampleText = "";
        const pagesToSample = Math.min(5, complexity.pageComplexity.length);
        
        for (let i = 0; i < pagesToSample; i++) {
          const page = complexity.pageComplexity[i];
          // reasons 中可能包含文本信息，但我们需要原始文本
          // 由于 analyzer 没有直接返回文本，我们使用简单的方法
        }
        
        // 使用 pdf-parse 的简化方式 - 完全跳过 pdfjs 内部配置
        const fileBuffer = await fs.readFile(filePath);
        
        // 手动解析 PDF 文本流（简单方式）
        const textMatches = fileBuffer.toString("latin1").match(/\(([^)]+)\)/g);
        if (textMatches) {
          sampleText = textMatches
            .slice(0, 500) // 取前500个文本块
            .map(m => m.slice(1, -1)) // 移除括号
            .join(" ");
        }
        
        if (sampleText.length > 100) {
          detectedLanguage = detectLanguageFromText(sampleText);
        }
      }
      
      // 如果检测失败，默认英文
      if (detectedLanguage === "unknown") {
        detectedLanguage = "en";
      }
      
      logger.info("语言检测完成", { detectedLanguage });
    } catch (langError: any) {
      logger.warn("语言检测失败，使用默认值", { error: langError.message });
      detectedLanguage = "en";
    }

    logger.info("文件分析完成", {
      taskId,
      totalPages: validation.metadata?.pageCount || 0,
      complexity: complexity.recommendation,
      detectedLanguage,
    });

    // 8. 返回分析结果
    const response: AnalyzeResponse = {
      success: true,
      taskId,
      validation,
      complexity,
      detectedLanguage,
    };

    return NextResponse.json(response);
  } catch (error: any) {
    logger.error("文件分析失败", { error: error.message });
    return NextResponse.json(
      {
        success: false,
        error: error.message || "UNKNOWN_ERROR",
      } as any,
      { status: 500 }
    );
  }
}
