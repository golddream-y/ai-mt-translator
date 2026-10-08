/**
 * Markdown 处理器
 * 用于处理 MinerU 生成的 markdown 文件
 * - 解析图片链接
 * - 下载远程图片到本地
 * - 替换图片链接为本地路径
 */

import fs from "fs/promises";
import path from "path";
import axios from "axios";
import { logger } from "@/lib/errors/logger";
import { ImageTranslator, ImageTranslatorConfig } from "@/lib/image/translator";
import { detectTextInImage } from "@/lib/image/text-detector";
import { ModelConfig } from "@/types/translation";

export interface MarkdownImage {
  alt: string;
  url: string;
  localPath?: string;
  filename: string;
  translatedPath?: string; // 翻译后的图片路径
}

export interface ProcessedMarkdown {
  content: string; // 处理后的 markdown 内容（图片链接已替换为本地路径）
  originalContent: string; // 原始内容
  images: MarkdownImage[]; // 提取的图片信息
  metadata: {
    imageCount: number;
    downloadedCount: number;
    failedCount: number;
  };
}

export class MarkdownProcessor {
  // 正则匹配 markdown 图片语法: ![alt](url)
  private static IMAGE_REGEX = /!\[([^\]]*)\]\(([^)]+)\)/g;

  /**
   * 处理 markdown 文件
   * @param markdownPath markdown 文件路径
   * @param outputDir 输出目录（存放下载的图片）
   * @param sendLog 日志回调函数（可选）
   * @param imageTranslationConfig 图片翻译配置（可选）
   * @param translationPrompt 图片翻译提示词（可选）
   * @param visionModel 视觉模型配置（用于自动检测模式）
   */
  async process(
    markdownPath: string, 
    outputDir: string,
    sendLog?: (level: "info" | "warn" | "error" | "debug", message: string, details?: Record<string, any>) => void,
    imageTranslationConfig?: ImageTranslatorConfig & {
      mode?: "disabled" | "manual" | "auto";
      selectedImages?: string[];
      autoDetectMinLength?: number;
    },
    translationPrompt?: string,
    visionModel?: ModelConfig
  ): Promise<ProcessedMarkdown> {
    logger.info("开始处理 markdown 文件", { markdownPath, outputDir });

    // 读取 markdown 内容
    const originalContent = await fs.readFile(markdownPath, "utf-8");

    // 提取所有图片
    const images = this.extractImages(originalContent);
    logger.info("提取到图片", { count: images.length });

    if (images.length === 0) {
      return {
        content: originalContent,
        originalContent,
        images: [],
        metadata: {
          imageCount: 0,
          downloadedCount: 0,
          failedCount: 0,
        },
      };
    }

    // 创建图片目录
    const imagesDir = path.join(outputDir, "images");
    await fs.mkdir(imagesDir, { recursive: true });

    // 推送开始下载日志
    if (sendLog && images.length > 0) {
      sendLog("info", `开始下载 ${images.length} 张远程图片...`, { count: images.length });
    }

    // 下载所有图片
    const downloadResults = await this.downloadImages(images, imagesDir, sendLog);
    const downloadedCount = downloadResults.filter(r => r.success).length;
    const failedCount = downloadResults.filter(r => !r.success).length;

    logger.info("图片下载完成", { downloadedCount, failedCount });
    
    // 推送下载总结日志
    if (sendLog) {
      sendLog("info", `图片下载完成: ${downloadedCount}/${images.length} 张成功`, { 
        downloadedCount, 
        failedCount,
        totalCount: images.length
      });
    }

    // 图片翻译（如果启用）
    const mode = imageTranslationConfig?.mode || "disabled";
    
    if (mode !== "disabled" && imageTranslationConfig?.apiKey && translationPrompt && downloadedCount > 0) {
      if (sendLog) {
        sendLog("info", `开始处理图片翻译（模式: ${mode === "auto" ? "自动检测" : "手动选择"}）...`, { 
          mode, 
          totalImages: downloadedCount 
        });
      }

      const translator = new ImageTranslator(imageTranslationConfig);
      const imagesToProcess = images.filter(img => img.localPath);

      let translatedCount = 0;
      let skippedCount = 0;

      for (let i = 0; i < imagesToProcess.length; i++) {
        const image = imagesToProcess[i];
        if (!image.localPath) continue;

        // 决定是否翻译这张图片
        let shouldTranslate = false;
        let skipReason = "";

        if (mode === "auto") {
          // 自动检测模式：用多模态模型检测是否有文字
          if (sendLog) {
            sendLog("info", `检测图片文字 (${i + 1}/${imagesToProcess.length}): ${image.filename}`, {});
          }

          if (visionModel) {
            const detection = await detectTextInImage({
              imagePath: image.localPath,
              visionModel,
              minTextLength: imageTranslationConfig.autoDetectMinLength || 5,
            });

            shouldTranslate = detection.hasText;
            skipReason = detection.hasText ? "" : "未检测到文字";

            if (sendLog) {
              sendLog(detection.hasText ? "info" : "debug", 
                `图片 ${image.filename} ${detection.hasText ? "包含文字" : "无文字"}`, 
                { hasText: detection.hasText, confidence: detection.confidence }
              );
            }
          } else {
            // 没有视觉模型配置，默认翻译
            shouldTranslate = true;
          }
        } else if (mode === "manual") {
          // 手动模式：检查是否在选中列表中
          shouldTranslate = imageTranslationConfig.selectedImages?.includes(image.url) || false;
          skipReason = shouldTranslate ? "" : "未选中";
        }

        if (!shouldTranslate) {
          skippedCount++;
          if (sendLog) {
            sendLog("debug", `跳过图片翻译: ${image.filename} (${skipReason})`, {});
          }
          continue;
        }

        // 翻译图片
        if (sendLog) {
          sendLog("info", `翻译图片 (${translatedCount + 1}/${imagesToProcess.length - skippedCount}): ${image.filename}`, {
            progress: Math.round(((i + 1) / imagesToProcess.length) * 100),
          });
        }

        const result = await translator.translateImage({
          imagePath: image.localPath,
          prompt: translationPrompt,
          config: imageTranslationConfig,
        });

        if (result.success && result.translatedImagePath) {
          image.translatedPath = result.translatedImagePath;
          translatedCount++;
          if (sendLog) {
            sendLog("info", `图片翻译成功: ${image.filename}`, {
              originalPath: image.localPath,
              translatedPath: result.translatedImagePath,
            });
          }
        } else {
          if (sendLog) {
            sendLog("warn", `图片翻译失败: ${image.filename} - ${result.error}`, {
              error: result.error,
            });
          }
        }

        // 避免请求过快
        if (i < imagesToProcess.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }

      if (sendLog) {
        sendLog("info", `图片处理完成: ${translatedCount} 张翻译成功, ${skippedCount} 张跳过`, {
          translatedCount,
          skippedCount,
          totalCount: imagesToProcess.length,
        });
      }
    }

    // 替换图片链接
    const processedContent = this.replaceImageLinks(originalContent, images);

    return {
      content: processedContent,
      originalContent,
      images,
      metadata: {
        imageCount: images.length,
        downloadedCount,
        failedCount,
      },
    };
  }

  /**
   * 提取 markdown 中的所有图片
   */
  private extractImages(content: string): MarkdownImage[] {
    const images: MarkdownImage[] = [];
    let match;

    const regex = new RegExp(MarkdownProcessor.IMAGE_REGEX.source, "g");
    while ((match = regex.exec(content)) !== null) {
      const alt = match[1] || "";
      const url = match[2];

      // 只处理远程图片（http/https）
      if (url.startsWith("http://") || url.startsWith("https://")) {
        const filename = this.generateImageFilename(url, images.length);
        images.push({
          alt,
          url,
          filename,
        });
      }
    }

    return images;
  }

  /**
   * 生成图片文件名
   */
  private generateImageFilename(url: string, index: number): string {
    try {
      const urlObj = new URL(url);
      const pathname = urlObj.pathname;
      const ext = path.extname(pathname) || ".jpg";
      const basename = path.basename(pathname, ext);
      
      // 使用原始文件名 + 索引，避免重复
      return `${basename}_${index}${ext}`;
    } catch (error) {
      // URL 解析失败，使用默认命名
      return `image_${index}.jpg`;
    }
  }

  /**
   * 下载所有图片
   */
  private async downloadImages(
    images: MarkdownImage[],
    imagesDir: string,
    sendLog?: (level: "info" | "warn" | "error" | "debug", message: string, details?: Record<string, any>) => void
  ): Promise<Array<{ image: MarkdownImage; success: boolean; error?: string }>> {
    const results = await Promise.all(
      images.map(async (image) => {
        try {
          const localPath = path.join(imagesDir, image.filename);
          await this.downloadImage(image.url, localPath);
          image.localPath = localPath;
          logger.info("图片下载成功", { url: image.url, localPath });
          
          // 推送日志到前端
          if (sendLog) {
            sendLog("info", `图片下载成功: ${image.filename}`, { 
              url: image.url, 
              filename: image.filename 
            });
          }
          
          return { image, success: true };
        } catch (error: any) {
          logger.error("图片下载失败", { url: image.url, error: error.message });
          
          // 推送错误日志到前端
          if (sendLog) {
            sendLog("error", `图片下载失败: ${image.filename}`, { 
              url: image.url, 
              error: error.message 
            });
          }
          
          return { image, success: false, error: error.message };
        }
      })
    );

    return results;
  }

  /**
   * 下载单个图片（502/5xx 或网络错误时自动重试最多 3 次，间隔 1s/2s）
   */
  private async downloadImage(url: string, localPath: string): Promise<void> {
    const maxRetries = 3;
    const retryDelays = [1000, 2000]; // 第 2、3 次重试前等待 ms

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const response = await axios.get(url, {
          responseType: "arraybuffer",
          timeout: 30000,
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; PDF-Translator/1.0)",
          },
          validateStatus: (status) => status >= 200 && status < 300,
        });
        await fs.writeFile(localPath, response.data);
        return;
      } catch (error: unknown) {
        const status = axios.isAxiosError(error) ? error.response?.status : undefined;
        const isRetryable =
          status === 502 ||
          status === 503 ||
          status === 504 ||
          (status != null && status >= 500) ||
          (axios.isAxiosError(error) && (error.code === "ECONNRESET" || error.code === "ETIMEDOUT"));
        if (attempt < maxRetries && isRetryable) {
          const delay = retryDelays[attempt - 1] ?? 2000;
          logger.warn("图片下载失败，即将重试", {
            url,
            attempt,
            maxRetries,
            status,
            delayMs: delay,
          });
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
        throw error;
      }
    }
  }

  /**
   * 替换 markdown 中的图片链接为本地路径
   */
  private replaceImageLinks(content: string, images: MarkdownImage[]): string {
    let processedContent = content;

    for (const image of images) {
      if (image.localPath) {
        // 优先使用翻译后的图片，如果存在的话
        const imageFilename = image.translatedPath 
          ? path.basename(image.translatedPath)
          : image.filename;
        
        // 替换为相对路径（相对于 markdown 文件）
        const relativePath = `./images/${imageFilename}`;
        // 转义特殊字符以用于正则表达式
        const escapedUrl = image.url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const regex = new RegExp(
          `!\\[${image.alt}\\]\\(${escapedUrl}\\)`,
          "g"
        );
        processedContent = processedContent.replace(
          regex,
          `![${image.alt}](${relativePath})`
        );
      }
    }

    return processedContent;
  }

  /**
   * 仅提取图片信息（不下载）
   */
  extractImageInfo(content: string): MarkdownImage[] {
    return this.extractImages(content);
  }

  /**
   * 统计 markdown 信息
   */
  analyzeMarkdown(content: string): {
    totalLines: number;
    imageCount: number;
    estimatedPages: number;
  } {
    const lines = content.split("\n");
    const images = this.extractImages(content);
    
    // 粗略估计页数（每 50 行文本约 1 页）
    const estimatedPages = Math.ceil(lines.length / 50);

    return {
      totalLines: lines.length,
      imageCount: images.length,
      estimatedPages,
    };
  }
}
