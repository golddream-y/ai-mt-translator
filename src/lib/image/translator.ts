/**
 * 图片翻译服务
 * 使用豆包图生图 API 翻译图片中的文字内容
 */

import fs from "fs/promises";
import path from "path";
import { existsSync } from "fs";

export interface ImageTranslatorConfig {
  apiKey: string;
  endpoint?: string;
  model?: string;
  size?: string;
  enabled?: boolean;
}

export interface TranslateImageOptions {
  imagePath: string;
  prompt: string;
  outputPath?: string;
  config: ImageTranslatorConfig;
}

export interface TranslateImageResult {
  success: boolean;
  translatedImagePath?: string;
  originalImagePath: string;
  error?: string;
}

/**
 * 图片翻译器类
 */
export class ImageTranslator {
  private config: ImageTranslatorConfig;

  constructor(config: ImageTranslatorConfig) {
    this.config = {
      endpoint: "https://ark.cn-beijing.volces.com/api/v3/images/generations",
      model: "doubao-seedream-4-5-251128",
      size: "2K",
      enabled: true,
      ...config,
    };
  }

  /**
   * 翻译单张图片
   */
  async translateImage(options: TranslateImageOptions): Promise<TranslateImageResult> {
    const { imagePath, prompt, outputPath, config } = options;

    try {
      // 检查配置
      if (!config.enabled) {
        return {
          success: false,
          originalImagePath: imagePath,
          error: "图片翻译功能未启用",
        };
      }

      if (!config.apiKey) {
        return {
          success: false,
          originalImagePath: imagePath,
          error: "缺少 API Key",
        };
      }

      // 检查图片是否存在
      if (!existsSync(imagePath)) {
        return {
          success: false,
          originalImagePath: imagePath,
          error: "图片文件不存在",
        };
      }

      // 读取图片并转换为 base64
      const imageBuffer = await fs.readFile(imagePath);
      const base64Image = imageBuffer.toString("base64");
      const mimeType = this.getMimeType(imagePath);

      // 构建请求体
      const requestBody = {
        model: config.model || this.config.model,
        prompt: prompt,
        image: `data:${mimeType};base64,${base64Image}`,
        sequential_image_generation: "disabled",
        response_format: "url",
        size: config.size || this.config.size,
        stream: false,
        watermark: true,
      };

      // 调用 API
      const response = await fetch(config.endpoint || this.config.endpoint!, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`API 请求失败: ${response.status} - ${errorText}`);
      }

      const result = await response.json();

      // 检查响应
      if (!result.data || !result.data[0] || !result.data[0].url) {
        throw new Error("API 返回数据格式错误");
      }

      const imageUrl = result.data[0].url;

      // 下载生成的图片
      const imageResponse = await fetch(imageUrl);
      if (!imageResponse.ok) {
        throw new Error(`下载生成图片失败: ${imageResponse.status}`);
      }

      const generatedImageBuffer = Buffer.from(await imageResponse.arrayBuffer());

      // 确定输出路径
      const finalOutputPath = outputPath || this.generateOutputPath(imagePath);

      // 保存图片
      await fs.writeFile(finalOutputPath, generatedImageBuffer);

      return {
        success: true,
        translatedImagePath: finalOutputPath,
        originalImagePath: imagePath,
      };
    } catch (error) {
      console.error("图片翻译失败:", error);
      return {
        success: false,
        originalImagePath: imagePath,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * 批量翻译图片
   */
  async translateImages(
    images: Array<{ path: string; prompt: string }>,
    config: ImageTranslatorConfig,
    onProgress?: (completed: number, total: number, current: string) => void
  ): Promise<TranslateImageResult[]> {
    const results: TranslateImageResult[] = [];

    for (let i = 0; i < images.length; i++) {
      const { path: imagePath, prompt } = images[i];

      onProgress?.(i, images.length, imagePath);

      const result = await this.translateImage({
        imagePath,
        prompt,
        config,
      });

      results.push(result);

      // 避免请求过快，添加延迟
      if (i < images.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }

    onProgress?.(images.length, images.length, "完成");

    return results;
  }

  /**
   * 生成输出路径
   */
  private generateOutputPath(originalPath: string): string {
    const dir = path.dirname(originalPath);
    const ext = path.extname(originalPath);
    const basename = path.basename(originalPath, ext);
    return path.join(dir, `${basename}_translated${ext}`);
  }

  /**
   * 获取图片 MIME 类型
   */
  private getMimeType(filePath: string): string {
    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes: Record<string, string> = {
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".gif": "image/gif",
      ".bmp": "image/bmp",
      ".webp": "image/webp",
    };
    return mimeTypes[ext] || "image/jpeg";
  }

  /**
   * 生成翻译提示词
   */
  static generateTranslationPrompt(
    sourceLanguage: string,
    targetLanguage: string,
    additionalInstructions?: string
  ): string {
    const languageMap: Record<string, string> = {
      zh: "中文",
      "zh-CN": "简体中文",
      "zh-TW": "繁体中文",
      en: "英文",
      ja: "日文",
      ko: "韩文",
      fr: "法文",
      de: "德文",
      es: "西班牙文",
      ru: "俄文",
    };

    const sourceLang = languageMap[sourceLanguage] || sourceLanguage;
    const targetLang = languageMap[targetLanguage] || targetLanguage;

    let prompt = `请将图片中的${sourceLang}文字翻译成${targetLang}，保持图片的原始风格、布局和视觉效果不变。`;

    if (additionalInstructions) {
      prompt += ` ${additionalInstructions}`;
    }

    return prompt;
  }
}

/**
 * 创建图片翻译器实例
 */
export function createImageTranslator(config: ImageTranslatorConfig): ImageTranslator {
  return new ImageTranslator(config);
}
