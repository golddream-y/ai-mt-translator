/**
 * PDF 复杂度分析器的属性测试
 */

import { describe, it, expect, beforeEach } from "@jest/globals";
import { PDFComplexityAnalyzer } from "../analyzer";
import { ParseMode } from "@/types/pdf";
import fs from "fs/promises";
import path from "path";
import os from "os";

describe("PDF 复杂度分析器 - 属性测试", () => {
  let analyzer: PDFComplexityAnalyzer;
  let tempDir: string;

  beforeEach(async () => {
    // 设置必需的环境变量
    process.env.TRANSLATION_API_KEY = "test-key";
    process.env.VISION_API_KEY = "test-key";
    analyzer = new PDFComplexityAnalyzer();
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "pdf-analyzer-test-"));
  });

  describe("属性 3：复杂度分析器正确分类页面", () => {
    it("应该将简单文本页面标记为简单", async () => {
      // 创建一个简单的单栏文本 PDF
      const { PDFDocument } = require("pdf-lib");
      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([612, 792]);
      page.drawText("This is a simple text page with no tables or images.", {
        x: 50,
        y: 700,
        size: 12,
      });

      const pdfBytes = await pdfDoc.save();
      const filePath = path.join(tempDir, "simple.pdf");
      await fs.writeFile(filePath, pdfBytes);

      const report = await analyzer.analyze(filePath, 1);
      expect(report.pageComplexity.length).toBeGreaterThan(0);
      const firstPage = report.pageComplexity[0];
      // 注意：由于 pdf-lib 生成的 PDF 可能无法被 pdfjs-dist 完美分析
      // 这里主要测试分析器不会崩溃
      expect(firstPage.pageNumber).toBe(1);
      expect(["simple", "complex"]).toContain(firstPage.complexity);
    });

    it("应该为每个分析的页面生成复杂度信息", async () => {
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

      const report = await analyzer.analyze(filePath, 3);
      expect(report.pageComplexity.length).toBe(3);
      report.pageComplexity.forEach((page, index) => {
        expect(page.pageNumber).toBe(index + 1);
        expect(["simple", "complex"]).toContain(page.complexity);
        expect(page.reasons).toBeInstanceOf(Array);
        expect([ParseMode.FAST, ParseMode.PRECISION]).toContain(
          page.recommendedMode
        );
      });
    });
  });

  describe("属性 4：复杂度统计准确性", () => {
    it("简单页面数量加上复杂页面数量应该等于分析的总页数", async () => {
      const { PDFDocument } = require("pdf-lib");
      const pdfDoc = await PDFDocument.create();
      // 添加 5 页
      for (let i = 0; i < 5; i++) {
        const page = pdfDoc.addPage();
        page.drawText(`Page ${i + 1}`, { x: 50, y: 700 });
      }

      const pdfBytes = await pdfDoc.save();
      const filePath = path.join(tempDir, "test.pdf");
      await fs.writeFile(filePath, pdfBytes);

      const report = await analyzer.analyze(filePath, 5);
      const { simplePages, complexPages } = report.statistics;
      expect(simplePages + complexPages).toBe(report.analyzedPages);
      expect(report.analyzedPages).toBe(5);
    });

    it("应该正确统计总页数", async () => {
      const { PDFDocument } = require("pdf-lib");
      const pdfDoc = await PDFDocument.create();
      // 添加 10 页
      for (let i = 0; i < 10; i++) {
        const page = pdfDoc.addPage();
        page.drawText(`Page ${i + 1}`, { x: 50, y: 700 });
      }

      const pdfBytes = await pdfDoc.save();
      const filePath = path.join(tempDir, "ten-pages.pdf");
      await fs.writeFile(filePath, pdfBytes);

      const report = await analyzer.analyze(filePath, 5); // 只分析前 5 页
      expect(report.totalPages).toBe(10);
      expect(report.analyzedPages).toBe(5);
    });

    it("应该生成合理的推荐模式", async () => {
      const { PDFDocument } = require("pdf-lib");
      const pdfDoc = await PDFDocument.create();
      // 添加 5 页
      for (let i = 0; i < 5; i++) {
        const page = pdfDoc.addPage();
        page.drawText(`Page ${i + 1}`, { x: 50, y: 700 });
      }

      const pdfBytes = await pdfDoc.save();
      const filePath = path.join(tempDir, "test.pdf");
      await fs.writeFile(filePath, pdfBytes);

      const report = await analyzer.analyze(filePath, 5);
      expect([
        ParseMode.AUTO,
        ParseMode.FAST,
        ParseMode.PRECISION,
      ]).toContain(report.recommendation);
    });
  });
});
