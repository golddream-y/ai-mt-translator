/**
 * PDF 页面渲染器
 * 使用 canvas 将 PDF 页面渲染为图像（150-200 DPI）
 */

// 首先加载 PDF.js 初始化配置（必须在其他导入之前）
import "./pdfjs-init";

import { getPdfjsLib } from "./pdfjs-loader";
import fs from "fs/promises";
import path from "path";

// 动态导入 canvas，使其成为可选依赖
let createCanvas: any = null;
let canvasAvailable = false;

async function loadCanvas() {
  if (createCanvas !== null) return canvasAvailable;
  try {
    const canvasModule = await import("canvas");
    createCanvas = canvasModule.createCanvas;
    canvasAvailable = true;
  } catch (e) {
    console.warn("[PDFRenderer] canvas 模块不可用，页面渲染功能将被禁用");
    canvasAvailable = false;
  }
  return canvasAvailable;
}

export interface RenderOptions {
  dpi?: number; // 默认 175 (150-200 之间)
  format?: "png" | "jpeg";
  quality?: number; // JPEG 质量，默认 0.85
}

export interface RenderedPage {
  pageNumber: number;
  imagePath: string;
  width: number;
  height: number;
  format: "png" | "jpeg";
}

/**
 * PDF 页面渲染器
 */
export class PDFRenderer {
  private defaultDPI: number = 175; // 150-200 之间的平衡值

  /**
   * 检查 canvas 是否可用
   */
  async isAvailable(): Promise<boolean> {
    return await loadCanvas();
  }

  /**
   * 将 PDF 页面渲染为图像
   */
  async renderPage(
    pdfPath: string,
    pageNumber: number,
    outputPath: string,
    options: RenderOptions = {}
  ): Promise<RenderedPage> {
    // 确保 canvas 已加载
    const available = await loadCanvas();
    if (!available) {
      throw new Error("canvas 模块不可用，无法渲染 PDF 页面。请运行 pnpm rebuild canvas 或确保已安装必要的系统依赖。");
    }

    const dpi = options.dpi || this.defaultDPI;
    const format = options.format || "png";
    const quality = options.quality || 0.85;

    // 读取 PDF 文件
    const fileBuffer = await fs.readFile(pdfPath);
    const uint8Array = new Uint8Array(fileBuffer);

    // 动态加载 pdfjs-dist（避免模块加载时的 worker 初始化问题）
    const pdfjsLib = await getPdfjsLib();

    // 加载 PDF 文档
    // 在 Node.js 环境中禁用 worker，避免路径解析问题
    const loadingTask = pdfjsLib.getDocument({
      data: uint8Array,
      useSystemFonts: true,
      // 禁用 worker，在主线程中运行
      verbosity: 0, // 减少日志输出
      ...(typeof window === "undefined" && {
        // 服务端特定选项：尝试禁用 worker
        isEvalSupported: false,
      }),
    });
    const pdf = await loadingTask.promise;

    // 获取指定页面
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale: dpi / 72 }); // 72 DPI 是 PDF 的标准分辨率

    // 创建 canvas
    const canvas = createCanvas(viewport.width, viewport.height);
    const context = canvas.getContext("2d");

    // 渲染页面到 canvas
    const renderContext = {
      canvasContext: context as any,
      viewport: viewport,
    };

    await page.render(renderContext).promise;

    // 保存图像
    const outputDir = path.dirname(outputPath);
    await fs.mkdir(outputDir, { recursive: true });

    if (format === "jpeg") {
      const buffer = canvas.toBuffer("image/jpeg", { quality });
      await fs.writeFile(outputPath, buffer);
    } else {
      const buffer = canvas.toBuffer("image/png");
      await fs.writeFile(outputPath, buffer);
    }

    return {
      pageNumber,
      imagePath: outputPath,
      width: viewport.width,
      height: viewport.height,
      format,
    };
  }

  /**
   * 批量渲染多个页面
   */
  async renderPages(
    pdfPath: string,
    pageNumbers: number[],
    outputDir: string,
    options: RenderOptions = {}
  ): Promise<RenderedPage[]> {
    const results: RenderedPage[] = [];

    for (const pageNumber of pageNumbers) {
      const filename = `page_${String(pageNumber).padStart(3, "0")}.${
        options.format || "png"
      }`;
      const outputPath = path.join(outputDir, filename);

      const rendered = await this.renderPage(
        pdfPath,
        pageNumber,
        outputPath,
        options
      );
      results.push(rendered);
    }

    return results;
  }
}
