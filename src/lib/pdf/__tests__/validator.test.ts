/**
 * PDF 文件验证器的属性测试
 */

import { describe, it, expect, beforeEach } from "@jest/globals";
import { PDFValidator } from "../validator";
import { ValidationError } from "@/types/pdf";
import fs from "fs/promises";
import path from "path";
import os from "os";

describe("PDF 文件验证器 - 属性测试", () => {
  let validator: PDFValidator;
  let tempDir: string;

  beforeEach(async () => {
    // 设置必需的环境变量
    process.env.TRANSLATION_API_KEY = "test-key";
    process.env.VISION_API_KEY = "test-key";
    validator = new PDFValidator();
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "pdf-validator-test-"));
  });

  describe("属性 1：文件验证拒绝无效文件", () => {
    it("应该拒绝超过大小限制的文件", async () => {
      // 创建一个超过限制的假文件
      const largeFilePath = path.join(tempDir, "large.pdf");
      const largeBuffer = Buffer.alloc(60 * 1024 * 1024); // 60MB
      await fs.writeFile(largeFilePath, largeBuffer);

      const result = await validator.validate(largeFilePath);
      expect(result.valid).toBe(false);
      expect(result.error).toBe(ValidationError.FILE_TOO_LARGE);
    });

    it("应该拒绝不存在的文件", async () => {
      const result = await validator.validate(
        path.join(tempDir, "nonexistent.pdf")
      );
      expect(result.valid).toBe(false);
      expect(result.error).toBe(ValidationError.INVALID_FORMAT);
    });

    it("应该拒绝文件扩展名不是 PDF 的文件", () => {
      expect(PDFValidator.validateFileExtension("test.txt")).toBe(false);
      expect(PDFValidator.validateFileExtension("test.doc")).toBe(false);
      expect(PDFValidator.validateFileExtension("test.PDF")).toBe(true); // 大小写不敏感
      expect(PDFValidator.validateFileExtension("test.pdf")).toBe(true);
    });
  });

  describe("属性 2：文件验证接受有效文件", () => {
    it("应该接受有效的 PDF 文件", async () => {
      // 创建一个最小的有效 PDF 文件
      const { PDFDocument } = require("pdf-lib");
      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([612, 792]); // US Letter size
      page.drawText("Test PDF", {
        x: 50,
        y: 700,
        size: 12,
      });

      const pdfBytes = await pdfDoc.save();
      const validFilePath = path.join(tempDir, "valid.pdf");
      await fs.writeFile(validFilePath, pdfBytes);

      const result = await validator.validate(validFilePath);
      expect(result.valid).toBe(true);
      expect(result.metadata).toBeDefined();
      expect(result.metadata?.pageCount).toBe(1);
      expect(result.metadata?.isEncrypted).toBe(false);
    });

    it("应该正确返回文件元数据", async () => {
      const { PDFDocument } = require("pdf-lib");
      const pdfDoc = await PDFDocument.create();
      // 添加 5 页
      for (let i = 0; i < 5; i++) {
        const page = pdfDoc.addPage();
        page.drawText(`Page ${i + 1}`, { x: 50, y: 700 });
      }

      const pdfBytes = await pdfDoc.save();
      const filePath = path.join(tempDir, "multi-page.pdf");
      await fs.writeFile(filePath, pdfBytes);

      const result = await validator.validate(filePath);
      expect(result.valid).toBe(true);
      expect(result.metadata?.pageCount).toBe(5);
      expect(result.metadata?.fileSize).toBeGreaterThan(0);
    });
  });
});
