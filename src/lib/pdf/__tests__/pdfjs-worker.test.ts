/**
 * PDF.js Worker 配置测试
 * 验证在 Node.js 环境中 pdfjs-dist 可以正常工作而不需要 worker
 */

import { getPdfjsLib } from "../pdfjs-loader";
import fs from "fs/promises";
import path from "path";

describe("PDF.js Worker Configuration", () => {
  // 测试前设置：配置 worker
  beforeAll(() => {
    // 设置环境变量禁用 worker
    if (typeof window === "undefined") {
      process.env.PDFJS_DISABLE_WORKER = "1";
    }
  });

  it("应该能够加载 PDF 文档而不需要 worker", async () => {
    // 创建一个简单的测试 PDF（使用 pdf-lib）
    const { PDFDocument } = require("pdf-lib");
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595, 842]); // A4 尺寸
    page.drawText("Test PDF", {
      x: 50,
      y: 750,
      size: 30,
    });
    const pdfBytes = await pdfDoc.save();

    // 将 PDF 转换为 Uint8Array
    const uint8Array = new Uint8Array(pdfBytes);

    // 动态加载 pdfjs-dist
    const pdfjsLib = await getPdfjsLib();

    // 尝试加载 PDF（不应该抛出 worker 相关错误）
    const loadingTask = pdfjsLib.getDocument({
      data: uint8Array,
      useSystemFonts: true,
      verbosity: 0,
      ...(typeof window === "undefined" && {
        isEvalSupported: false,
      }),
    });

    // 应该能够成功加载
    const pdf = await loadingTask.promise;
    expect(pdf).toBeDefined();
    expect(pdf.numPages).toBe(1);

    // 清理
    await pdf.destroy();
  });

  it("应该能够获取页面内容而不需要 worker", async () => {
    // 创建一个简单的测试 PDF
    const { PDFDocument } = require("pdf-lib");
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595, 842]);
    page.drawText("Hello World", {
      x: 50,
      y: 750,
      size: 30,
    });
    const pdfBytes = await pdfDoc.save();

    const uint8Array = new Uint8Array(pdfBytes);

    // 动态加载 pdfjs-dist
    const pdfjsLib = await getPdfjsLib();

    const loadingTask = pdfjsLib.getDocument({
      data: uint8Array,
      useSystemFonts: true,
      verbosity: 0,
      ...(typeof window === "undefined" && {
        isEvalSupported: false,
      }),
    });

    const pdf = await loadingTask.promise;
    const firstPage = await pdf.getPage(1);

    // 应该能够获取文本内容
    const textContent = await firstPage.getTextContent();
    expect(textContent).toBeDefined();
    expect(textContent.items.length).toBeGreaterThan(0);

    // 清理
    await pdf.destroy();
  });

  it("应该能够在没有 worker 的情况下处理多页 PDF", async () => {
    // 创建一个多页测试 PDF
    const { PDFDocument } = require("pdf-lib");
    const pdfDoc = await PDFDocument.create();

    for (let i = 0; i < 3; i++) {
      const page = pdfDoc.addPage([595, 842]);
      page.drawText(`Page ${i + 1}`, {
        x: 50,
        y: 750,
        size: 30,
      });
    }

    const pdfBytes = await pdfDoc.save();
    const uint8Array = new Uint8Array(pdfBytes);

    // 动态加载 pdfjs-dist
    const pdfjsLib = await getPdfjsLib();

    const loadingTask = pdfjsLib.getDocument({
      data: uint8Array,
      useSystemFonts: true,
      verbosity: 0,
      ...(typeof window === "undefined" && {
        isEvalSupported: false,
      }),
    });

    const pdf = await loadingTask.promise;
    expect(pdf.numPages).toBe(3);

    // 应该能够访问所有页面
    for (let i = 1; i <= 3; i++) {
      const page = await pdf.getPage(i);
      expect(page).toBeDefined();
    }

    // 清理
    await pdf.destroy();
  });

  it("不应该抛出 worker 相关的错误", async () => {
    // 创建一个测试 PDF
    const { PDFDocument } = require("pdf-lib");
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595, 842]);
    page.drawText("Test", { x: 50, y: 750, size: 30 });
    const pdfBytes = await pdfDoc.save();
    const uint8Array = new Uint8Array(pdfBytes);

    // 动态加载 pdfjs-dist
    const pdfjsLib = await getPdfjsLib();

    // 捕获所有错误
    let workerError: Error | null = null;
    const originalError = console.error;
    console.error = (...args: any[]) => {
      const message = args.join(" ");
      if (
        message.includes("worker") ||
        message.includes("pdf.worker.js") ||
        message.includes("Setting up fake worker")
      ) {
        workerError = new Error(message);
      }
      originalError(...args);
    };

    try {
      const loadingTask = pdfjsLib.getDocument({
        data: uint8Array,
        useSystemFonts: true,
        verbosity: 0,
        ...(typeof window === "undefined" && {
          isEvalSupported: false,
        }),
      });

      const pdf = await loadingTask.promise;
      await pdf.destroy();
    } finally {
      console.error = originalError;
    }

    // 不应该有 worker 相关错误
    expect(workerError).toBeNull();
  });
});
