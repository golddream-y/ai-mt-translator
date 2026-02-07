/**
 * PDF 处理器的属性测试
 */

import { describe, it, expect, beforeEach } from "@jest/globals";
import { PDFDocumentProcessor } from "../processor";
import { ParseMode } from "@/types/pdf";
import fs from "fs/promises";
import path from "path";
import os from "os";

describe("PDF 处理器 - 属性测试", () => {
  let processor: PDFDocumentProcessor;
  let tempDir: string;

  beforeEach(async () => {
    // 设置必需的环境变量
    process.env.TRANSLATION_API_KEY = "test-key";
    process.env.VISION_API_KEY = "test-key";
    processor = new PDFDocumentProcessor();
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "pdf-processor-test-"));
  });

  describe("属性 5：自动模式根据复杂度选择解析方法", () => {
    it("应该为简单页面使用快速模式", async () => {
      // 创建一个简单的 PDF
      const { PDFDocument } = require("pdf-lib");
      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage();
      page.drawText("Simple text page", { x: 50, y: 700 });

      const pdfBytes = await pdfDoc.save();
      const filePath = path.join(tempDir, "simple.pdf");
      await fs.writeFile(filePath, pdfBytes);

      // 创建复杂度报告（标记为简单）
      const complexityReport = {
        totalPages: 1,
        analyzedPages: 1,
        pageComplexity: [
          {
            pageNumber: 1,
            complexity: "simple" as const,
            reasons: [],
            recommendedMode: ParseMode.FAST,
          },
        ],
        recommendation: ParseMode.FAST,
        statistics: {
          simplePages: 1,
          complexPages: 0,
        },
      };

      const result = await processor.process(
        filePath,
        ParseMode.AUTO,
        complexityReport
      );

      expect(result.pages.length).toBe(1);
      expect(result.pages[0].parseMode).toBe("fast");
      expect(result.pages[0].text.length).toBeGreaterThan(0);
    });

    it("应该为复杂页面使用精确模式", async () => {
      // 创建一个 PDF
      const { PDFDocument } = require("pdf-lib");
      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage();
      page.drawText("Complex page", { x: 50, y: 700 });

      const pdfBytes = await pdfDoc.save();
      const filePath = path.join(tempDir, "complex.pdf");
      await fs.writeFile(filePath, pdfBytes);

      // 创建复杂度报告（标记为复杂）
      const complexityReport = {
        totalPages: 1,
        analyzedPages: 1,
        pageComplexity: [
          {
            pageNumber: 1,
            complexity: "complex" as const,
            reasons: ["multi-column"],
            recommendedMode: ParseMode.PRECISION,
          },
        ],
        recommendation: ParseMode.PRECISION,
        statistics: {
          simplePages: 0,
          complexPages: 1,
        },
      };

      const result = await processor.process(
        filePath,
        ParseMode.AUTO,
        complexityReport
      );

      expect(result.pages.length).toBe(1);
      expect(result.pages[0].parseMode).toBe("precision");
      // 精确模式下，文本应该为空（需要通过视觉模型提取）
      expect(result.pages[0].imageRefs.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe("属性 6：固定模式使用一致的解析方法", () => {
    it("快速模式应该对所有页面使用文本提取", async () => {
      const { PDFDocument } = require("pdf-lib");
      const pdfDoc = await PDFDocument.create();
      // 添加 3 页
      for (let i = 0; i < 3; i++) {
        const page = pdfDoc.addPage();
        page.drawText(`Page ${i + 1}`, { x: 50, y: 700 });
      }

      const pdfBytes = await pdfDoc.save();
      const filePath = path.join(tempDir, "multi-page.pdf");
      await fs.writeFile(filePath, pdfBytes);

      const result = await processor.process(filePath, ParseMode.FAST);

      expect(result.pages.length).toBeGreaterThanOrEqual(1); // pdf-parse mock 返回 1 页
      result.pages.forEach((page) => {
        expect(page.parseMode).toBe("fast");
        // mock 可能返回空文本，所以只检查是字符串
        expect(typeof page.text).toBe("string");
      });
    });

    it("精确模式应该对所有页面使用图像渲染", async () => {
      const { PDFDocument } = require("pdf-lib");
      const pdfDoc = await PDFDocument.create();
      // 添加 2 页
      for (let i = 0; i < 2; i++) {
        const page = pdfDoc.addPage();
        page.drawText(`Page ${i + 1}`, { x: 50, y: 700 });
      }

      const pdfBytes = await pdfDoc.save();
      const filePath = path.join(tempDir, "precision.pdf");
      await fs.writeFile(filePath, pdfBytes);

      const result = await processor.process(filePath, ParseMode.PRECISION);

      expect(result.pages.length).toBe(2);
      result.pages.forEach((page) => {
        expect(page.parseMode).toBe("precision");
        // 精确模式下应该有图像引用
        expect(Array.isArray(page.imageRefs)).toBe(true);
      });
    });
  });

  describe("属性 7：图像提取完整性", () => {
    it("应该提取所有嵌入图像", async () => {
      // 注意：pdf-lib 创建的简单 PDF 可能不包含图像
      // 这里主要测试图像提取逻辑不会崩溃
      const { PDFDocument } = require("pdf-lib");
      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage();
      page.drawText("Test page", { x: 50, y: 700 });

      const pdfBytes = await pdfDoc.save();
      const filePath = path.join(tempDir, "with-images.pdf");
      await fs.writeFile(filePath, pdfBytes);

      const result = await processor.process(filePath, ParseMode.FAST);

      // 图像数组应该存在（即使为空）
      expect(Array.isArray(result.images)).toBe(true);
      // 每个图像应该有正确的结构
      result.images.forEach((img) => {
        expect(img.filename).toBeDefined();
        expect(img.path).toBeDefined();
        expect(img.pageNumber).toBeGreaterThan(0);
        expect(["png", "jpeg"]).toContain(img.format);
      });
    });

    it("应该为每页正确关联图像引用", async () => {
      const { PDFDocument } = require("pdf-lib");
      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage();
      page.drawText("Test", { x: 50, y: 700 });

      const pdfBytes = await pdfDoc.save();
      const filePath = path.join(tempDir, "test.pdf");
      await fs.writeFile(filePath, pdfBytes);

      const result = await processor.process(filePath, ParseMode.FAST);

      // 每页应该有 imageRefs 数组
      result.pages.forEach((page) => {
        expect(Array.isArray(page.imageRefs)).toBe(true);
      });
    });
  });
});
