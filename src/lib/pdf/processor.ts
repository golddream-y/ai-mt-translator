/**
 * PDF 处理器
 * 根据解析模式提取 PDF 内容（文本和图像）
 */

// 注意：pdf-parse 有 verbosity 问题，完全使用动态导入避免模块加载时的问题
import { PDFDocument } from "pdf-lib";
import { PDFRenderer } from "./renderer";
import {
  ProcessedDocument,
  ProcessedPage,
  ExtractedImage,
  DocumentMetadata,
  ParseMode,
  ComplexityReport,
} from "@/types/pdf";
import { getEnvConfig } from "@/lib/config/env";
import { getVisionModelConfig } from "@/lib/config/models";
import { createVisionClient } from "./vision-client";
import { logger } from "@/lib/errors/logger";
import fs from "fs/promises";
import path from "path";
import detectLanguage from "detect-language";

export interface PDFProcessor {
  process(
    pdfPath: string,
    mode: ParseMode,
    complexityReport?: ComplexityReport
  ): Promise<ProcessedDocument>;
}

export class PDFDocumentProcessor implements PDFProcessor {
  private renderer: PDFRenderer;
  private tempDir: string;
  private pdfParseFn: any;

  constructor() {
    this.renderer = new PDFRenderer();
    const config = getEnvConfig();
    this.tempDir = config.storage.tempDir;
    // pdfParseFn 将在需要时动态初始化
    this.pdfParseFn = null;
  }

  /**
   * 使用 unpdf 提取文本（Node.js 专用，避免 pdfjs-dist worker 问题）
   */
  private async extractTextWithPdfjs(buffer: Buffer): Promise<{ text: string; numpages: number }> {
    try {
      // 使用 unpdf - 专门为 Node.js 设计的 PDF 库
      const { extractText, getDocumentProxy } = await import("unpdf");
      
      // 获取文档代理以获取页数
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const numPages = pdf.numPages;
      
      // 提取所有页面的文本
      const { text: fullText } = await extractText(new Uint8Array(buffer), { mergePages: false });
      
      // fullText 是按页分割的数组
      const textParts: string[] = Array.isArray(fullText) ? fullText : [fullText || ""];
      
      // 使用分页符连接，与 pdf-parse 格式兼容
      return {
        text: textParts.join("\f"),
        numpages: numPages,
      };
    } catch (error: any) {
      logger.warn("unpdf 文本提取失败，尝试备用方案", { error: error.message });
      
      // 备用方案：使用 pdf-lib 获取页数，返回空文本让上层处理
      try {
        const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
        return {
          text: "",
          numpages: pdfDoc.getPageCount(),
        };
      } catch (fallbackError: any) {
        logger.error("pdf-lib 也失败", { error: fallbackError.message });
        throw error;
      }
    }
  }

  private async initPdfParse() {
    // 使用自定义的 pdfjs-dist 提取器代替 pdf-parse
    this.pdfParseFn = async (buffer: Buffer, _options?: any) => {
      return this.extractTextWithPdfjs(buffer);
    };
  }

  /**
   * 处理 PDF 文档
   */
  async process(
    pdfPath: string,
    mode: ParseMode,
    complexityReport?: ComplexityReport
  ): Promise<ProcessedDocument> {
    const pages: ProcessedPage[] = [];
    const images: ExtractedImage[] = [];

    // 1. 提取所有嵌入图像
    const extractedImages = await this.extractImages(pdfPath);
    images.push(...extractedImages);

    // 2. 根据模式处理页面
    if (mode === ParseMode.FAST) {
      // 快速模式：所有页面使用文本提取
      const textPages = await this.processWithTextExtraction(pdfPath);
      pages.push(...textPages);
    } else if (mode === ParseMode.PRECISION) {
      // 精确模式：所有页面使用视觉模型（渲染为图像）
      const imagePages = await this.processWithImageRendering(
        pdfPath,
        extractedImages
      );
      pages.push(...imagePages);
    } else {
      // 自动模式：根据复杂度报告选择
      if (!complexityReport) {
        throw new Error("自动模式需要复杂度报告");
      }
      const autoPages = await this.processWithAutoMode(
        pdfPath,
        complexityReport,
        extractedImages
      );
      pages.push(...autoPages);
    }

    // 3. 检测源语言
    const allText = pages.map((p) => p.text).join("\n\n");
    const languageDetection = await this.detectLanguage(allText);

    return {
      pages,
      images,
      metadata: {
        totalPages: pages.length,
        detectedLanguage: languageDetection.language,
        languageConfidence: languageDetection.confidence,
      },
    };
  }

  /**
   * 使用文本提取处理（快速模式）
   */
  private async processWithTextExtraction(
    pdfPath: string
  ): Promise<ProcessedPage[]> {
    const fileBuffer = await fs.readFile(pdfPath);
    
    // 确保文本提取函数已初始化
    if (!this.pdfParseFn) {
      await this.initPdfParse();
    }
    
    // 使用我们自己的 pdfjs-dist 提取器
    const data = await this.pdfParseFn(fileBuffer);

    // 按分页符分割
    const pages: ProcessedPage[] = [];
    const pageTexts = data.text.split(/\f/);

    for (let i = 0; i < data.numpages; i++) {
      pages.push({
        pageNumber: i + 1,
        text: pageTexts[i]?.trim() || "",
        parseMode: "fast",
        imageRefs: [],
      });
    }

    return pages;
  }

  /**
   * 使用图像渲染处理（精确模式）
   */
  private async processWithImageRendering(
    pdfPath: string,
    extractedImages: ExtractedImage[]
  ): Promise<ProcessedPage[]> {
    const { PDFDocument } = require("pdf-lib");
    const fileBuffer = await fs.readFile(pdfPath);
    const pdfDoc = await PDFDocument.load(fileBuffer);
    const pageCount = pdfDoc.getPageCount();

    // 创建临时目录用于存储渲染的图像
    const taskId = `render_${Date.now()}`;
    const renderDir = path.join(this.tempDir, taskId, "rendered");
    await fs.mkdir(renderDir, { recursive: true });

    // 渲染所有页面
    const pageNumbers = Array.from({ length: pageCount }, (_, i) => i + 1);
    const renderedPages = await this.renderer.renderPages(
      pdfPath,
      pageNumbers,
      renderDir,
      { dpi: 175, format: "png" }
    );

    // 获取视觉模型配置并创建客户端
    const envConfig = getEnvConfig();
    const visionConfig = getVisionModelConfig(envConfig);
    const visionClient = createVisionClient(visionConfig);

    // 使用视觉模型提取每页文本
    const pages: ProcessedPage[] = await Promise.all(
      renderedPages.map(async (rendered) => {
        const imageRefs = [
          path.relative(this.tempDir, rendered.imagePath),
          ...extractedImages
            .filter((img) => img.pageNumber === rendered.pageNumber)
            .map((img) => path.relative(this.tempDir, img.path)),
        ];

        // 使用视觉模型提取文本
        let extractedText = "";
        try {
          const absoluteImagePath = path.isAbsolute(rendered.imagePath)
            ? rendered.imagePath
            : path.join(this.tempDir, rendered.imagePath);
          
          extractedText = await visionClient.extractTextFromImage(
            absoluteImagePath,
            "请提取这张PDF页面中的所有文本内容，保持原有的段落结构、列表格式和换行。"
          );
        } catch (error: any) {
          logger.error("视觉模型提取文本失败", {
            pageNumber: rendered.pageNumber,
            error: error.message,
          });
          // 如果视觉模型失败，返回空文本（后续可以降级到文本提取）
          extractedText = "";
        }

        return {
          pageNumber: rendered.pageNumber,
          text: extractedText,
          parseMode: "precision",
          imageRefs,
        };
      })
    );

    return pages;
  }

  /**
   * 自动模式处理（根据复杂度选择）
   */
  private async processWithAutoMode(
    pdfPath: string,
    complexityReport: ComplexityReport,
    extractedImages: ExtractedImage[]
  ): Promise<ProcessedPage[]> {
    const pages: ProcessedPage[] = [];
    const taskId = `auto_${Date.now()}`;
    const renderDir = path.join(this.tempDir, taskId, "rendered");
    await fs.mkdir(renderDir, { recursive: true });

    // 分离简单页面和复杂页面
    const simplePages = complexityReport.pageComplexity
      .filter((p) => p.complexity === "simple")
      .map((p) => p.pageNumber);
    const complexPages = complexityReport.pageComplexity
      .filter((p) => p.complexity === "complex")
      .map((p) => p.pageNumber);

    // 快速模式处理简单页面
    if (simplePages.length > 0) {
      const fileBuffer = await fs.readFile(pdfPath);
      
      // 确保文本提取函数已初始化
      if (!this.pdfParseFn) {
        await this.initPdfParse();
      }
      
      // 使用我们自己的 pdfjs-dist 提取器
      const data = await this.pdfParseFn(fileBuffer);
      const pageTexts = data.text.split(/\f/);

      for (const pageNum of simplePages) {
        pages.push({
          pageNumber: pageNum,
          text: pageTexts[pageNum - 1]?.trim() || "",
          parseMode: "fast",
          imageRefs: extractedImages
            .filter((img) => img.pageNumber === pageNum)
            .map((img) => path.relative(this.tempDir, img.path)),
        });
      }
    }

    // 精确模式处理复杂页面
    if (complexPages.length > 0) {
      const renderedPages = await this.renderer.renderPages(
        pdfPath,
        complexPages,
        renderDir,
        { dpi: 175, format: "png" }
      );

      // 获取视觉模型配置并创建客户端
      const envConfig = getEnvConfig();
      const visionConfig = getVisionModelConfig(envConfig);
      const visionClient = createVisionClient(visionConfig);

      // 使用视觉模型提取每页文本
      for (const rendered of renderedPages) {
        const imageRefs = [
          path.relative(this.tempDir, rendered.imagePath),
          ...extractedImages
            .filter((img) => img.pageNumber === rendered.pageNumber)
            .map((img) => path.relative(this.tempDir, img.path)),
        ];

        // 使用视觉模型提取文本
        let extractedText = "";
        try {
          const absoluteImagePath = path.isAbsolute(rendered.imagePath)
            ? rendered.imagePath
            : path.join(this.tempDir, rendered.imagePath);
          
          extractedText = await visionClient.extractTextFromImage(
            absoluteImagePath,
            "请提取这张PDF页面中的所有文本内容，保持原有的段落结构、列表格式和换行。"
          );
        } catch (error: any) {
          logger.error("视觉模型提取文本失败", {
            pageNumber: rendered.pageNumber,
            error: error.message,
          });
          // 如果视觉模型失败，返回空文本（后续可以降级到文本提取）
          extractedText = "";
        }

        pages.push({
          pageNumber: rendered.pageNumber,
          text: extractedText,
          parseMode: "precision",
          imageRefs,
        });
      }
    }

    // 按页码排序
    return pages.sort((a, b) => a.pageNumber - b.pageNumber);
  }

  /**
   * 提取 PDF 中的所有嵌入图像
   */
  private async extractImages(
    pdfPath: string
  ): Promise<ExtractedImage[]> {
    const fileBuffer = await fs.readFile(pdfPath);
    const pdfDoc = await PDFDocument.load(fileBuffer);
    const pageCount = pdfDoc.getPageCount();

    const images: ExtractedImage[] = [];
    const taskId = `images_${Date.now()}`;
    const imagesDir = path.join(this.tempDir, taskId, "images");
    await fs.mkdir(imagesDir, { recursive: true });

    // 使用 pdf-lib 提取图像
    // 注意：pdf-lib 的图像提取功能有限，这里使用简化实现
    // 完整的图像提取可能需要使用 pdfjs-dist 或其他库
    for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
      const imageObjects = await this.extractImagesFromPage(
        pdfDoc,
        pageIndex
      );

      for (let imgIndex = 0; imgIndex < imageObjects.length; imgIndex++) {
        const image = imageObjects[imgIndex];
        const filename = `page_${String(pageIndex + 1).padStart(3, "0")}_img_${String(imgIndex + 1).padStart(3, "0")}.png`;
        const imagePath = path.join(imagesDir, filename);

        // 保存图像
        const imageBytes = await image.embed();
        await fs.writeFile(imagePath, imageBytes);

        images.push({
          filename,
          path: imagePath,
          pageNumber: pageIndex + 1,
          format: "png",
        });
      }
    }

    return images;
  }

  /**
   * 从页面提取图像对象（辅助方法）
   * 使用 pdf-lib 提取嵌入的图像
   */
  private async extractImagesFromPage(
    pdfDoc: PDFDocument,
    pageIndex: number
  ): Promise<any[]> {
    try {
      const page = pdfDoc.getPage(pageIndex);
      // pdf-lib 不直接提供图像提取 API
      // 这里需要使用 pdfjs-dist 或其他方法来提取图像
      // 暂时返回空数组，图像提取功能可以通过 pdfjs-dist 实现
      return [];
    } catch {
      return [];
    }
  }

  /**
   * 检测文本语言
   */
  private async detectLanguage(text: string): Promise<{
    language: string;
    confidence: number;
  }> {
    if (!text || text.trim().length === 0) {
      return { language: "unknown", confidence: 0 };
    }

    try {
      // 使用 detect-language 库
      const result = await detectLanguage(text);
      return {
        language: result.language || "unknown",
        confidence: result.confidence || 0,
      };
    } catch (error) {
      // 如果检测失败，返回默认值
      return { language: "unknown", confidence: 0 };
    }
  }
}
