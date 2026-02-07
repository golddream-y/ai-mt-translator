/**
 * PDF 复杂度分析器
 * 分析 PDF 页面的复杂度，确定推荐的解析模式
 * 
 * 使用 pdf-lib 进行基础分析（更稳定，无 worker 问题）
 * 使用启发式规则判断页面复杂度
 */

import { ComplexityReport, PageComplexity, ParseMode } from "@/types/pdf";
import { getEnvConfig } from "@/lib/config/env";
import { PDFDocument, PDFPage, PDFName, PDFDict, PDFArray } from "pdf-lib";
import fs from "fs/promises";

export interface ComplexityAnalyzer {
  analyze(pdfPath: string, maxPages?: number): Promise<ComplexityReport>;
}

export class PDFComplexityAnalyzer implements ComplexityAnalyzer {
  private previewPages: number;

  constructor() {
    const config = getEnvConfig();
    this.previewPages = config.limits.previewPages;
  }

  /**
   * 分析 PDF 复杂度
   * @param pdfPath PDF 文件路径
   * @param maxPages 最大分析页数，undefined 或 0 表示分析所有页面
   */
  async analyze(
    pdfPath: string,
    maxPages?: number
  ): Promise<ComplexityReport> {
    const fileBuffer = await fs.readFile(pdfPath);

    // 使用 pdf-lib 加载 PDF（无 worker 问题，更稳定）
    const pdfDoc = await PDFDocument.load(fileBuffer, {
      ignoreEncryption: true,
    });
    
    const totalPages = pdfDoc.getPageCount();
    const pages = pdfDoc.getPages();

    const pageComplexity: PageComplexity[] = [];
    // 如果指定了 maxPages 且大于 0，则限制分析页数；否则分析所有页面
    const analyzeCount = (maxPages && maxPages > 0) ? Math.min(maxPages, totalPages) : totalPages;

    // 分析指定页数
    for (let i = 0; i < analyzeCount; i++) {
      const page = pages[i];
      const pageNum = i + 1;
      const complexity = this.analyzePage(page, pageNum);
      pageComplexity.push(complexity);
    }

    // 统计简单和复杂页面数量
    const simplePages = pageComplexity.filter(
      (p) => p.complexity === "simple"
    ).length;
    const complexPages = pageComplexity.filter(
      (p) => p.complexity === "complex"
    ).length;

    // 生成推荐模式
    const recommendation = this.generateRecommendation(
      simplePages,
      complexPages,
      analyzeCount
    );

    return {
      totalPages,
      analyzedPages: analyzeCount,
      pageComplexity,
      recommendation,
      statistics: {
        simplePages,
        complexPages,
      },
    };
  }

  /**
   * 分析单个页面的复杂度
   * 使用 pdf-lib 的低级 API 分析页面结构
   */
  private analyzePage(
    page: PDFPage,
    pageNumber: number
  ): PageComplexity {
    const reasons: string[] = [];
    let complexity: "simple" | "complex" = "simple";

    try {
      // 获取页面尺寸
      const { width, height } = page.getSize();

      // 1. 检测图像数量
      const imageCount = this.countPageImages(page);
      if (imageCount >= 2) {
        reasons.push(`images (${imageCount})`);
        complexity = "complex";
      }

      // 2. 检测 XObject 资源（可能包含图像、表单等）
      const hasComplexResources = this.hasComplexResources(page);
      if (hasComplexResources) {
        reasons.push("complex-resources");
        complexity = "complex";
      }

      // 3. 检测注释（可能影响布局）
      const annotationCount = this.countAnnotations(page);
      if (annotationCount > 5) {
        reasons.push(`annotations (${annotationCount})`);
        complexity = "complex";
      }

      // 4. 基于页面尺寸的启发式判断
      const isStandardSize = this.isStandardPageSize(width, height);
      if (!isStandardSize) {
        reasons.push("non-standard-size");
      }

    } catch (error) {
      // 如果分析失败，标记为复杂页面（使用精确模式更安全）
      reasons.push("analysis-error");
      complexity = "complex";
    }

    return {
      pageNumber,
      complexity,
      reasons,
      recommendedMode:
        complexity === "simple" ? ParseMode.FAST : ParseMode.PRECISION,
    };
  }

  /**
   * 计算页面中的图像数量
   */
  private countPageImages(page: PDFPage): number {
    try {
      const resources = page.node.get(PDFName.of("Resources"));
      if (!resources || !(resources instanceof PDFDict)) return 0;

      const xObject = resources.get(PDFName.of("XObject"));
      if (!xObject || !(xObject instanceof PDFDict)) return 0;

      let imageCount = 0;
      const entries = xObject.entries();
      
      for (const [, value] of entries) {
        if (value instanceof PDFDict) {
          const subtype = value.get(PDFName.of("Subtype"));
          if (subtype && subtype.toString() === "/Image") {
            imageCount++;
          }
        }
      }

      return imageCount;
    } catch {
      return 0;
    }
  }

  /**
   * 检测是否有复杂资源（如表单 XObject）
   */
  private hasComplexResources(page: PDFPage): boolean {
    try {
      const resources = page.node.get(PDFName.of("Resources"));
      if (!resources || !(resources instanceof PDFDict)) return false;

      const xObject = resources.get(PDFName.of("XObject"));
      if (!xObject || !(xObject instanceof PDFDict)) return false;

      const entries = xObject.entries();
      
      for (const [, value] of entries) {
        if (value instanceof PDFDict) {
          const subtype = value.get(PDFName.of("Subtype"));
          // Form XObject 通常意味着复杂布局
          if (subtype && subtype.toString() === "/Form") {
            return true;
          }
        }
      }

      return false;
    } catch {
      return false;
    }
  }

  /**
   * 计算页面注释数量
   */
  private countAnnotations(page: PDFPage): number {
    try {
      const annots = page.node.get(PDFName.of("Annots"));
      if (annots instanceof PDFArray) {
        return annots.size();
      }
      return 0;
    } catch {
      return 0;
    }
  }

  /**
   * 检查是否为标准页面尺寸
   */
  private isStandardPageSize(width: number, height: number): boolean {
    // 常见的标准页面尺寸（单位：点，1点 = 1/72英寸）
    const standardSizes = [
      { name: "Letter", width: 612, height: 792 },
      { name: "A4", width: 595, height: 842 },
      { name: "Legal", width: 612, height: 1008 },
      { name: "A3", width: 842, height: 1191 },
    ];

    const tolerance = 10; // 允许 10 点的误差

    for (const size of standardSizes) {
      // 检查正向和横向
      if (
        (Math.abs(width - size.width) < tolerance && Math.abs(height - size.height) < tolerance) ||
        (Math.abs(width - size.height) < tolerance && Math.abs(height - size.width) < tolerance)
      ) {
        return true;
      }
    }

    return false;
  }

  /**
   * 生成推荐解析模式
   */
  private generateRecommendation(
    simplePages: number,
    complexPages: number,
    totalAnalyzed: number
  ): ParseMode {
    // 如果复杂页面超过 30%，推荐使用精确模式
    if (complexPages / totalAnalyzed > 0.3) {
      return ParseMode.PRECISION;
    }

    // 如果简单页面占大多数，推荐使用快速模式
    if (simplePages / totalAnalyzed > 0.7) {
      return ParseMode.FAST;
    }

    // 否则使用自动模式
    return ParseMode.AUTO;
  }
}
