/**
 * 图片文字检测服务
 * 使用多模态模型检测图片中是否包含文字
 */

import fs from "fs/promises";
import { existsSync } from "fs";
import { ModelConfig } from "@/types/translation";

export interface TextDetectionResult {
  hasText: boolean;
  textLength: number;
  confidence: number; // 0-1
  reason?: string;
}

export interface DetectTextOptions {
  imagePath?: string;
  imageUrl?: string; // 支持远程 URL
  visionModel: ModelConfig;
  minTextLength?: number;
}

/**
 * 检测图片中是否包含文字
 */
export async function detectTextInImage(
  options: DetectTextOptions
): Promise<TextDetectionResult> {
  const { imagePath, imageUrl, visionModel, minTextLength = 5 } = options;

  try {
    let base64Image: string;
    let mimeType: string;

    if (imageUrl) {
      // 从远程 URL 下载图片
      const response = await fetch(imageUrl);
      if (!response.ok) {
        throw new Error(`下载图片失败: ${response.status}`);
      }
      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      base64Image = buffer.toString("base64");
      mimeType = response.headers.get("content-type") || "image/jpeg";
    } else if (imagePath) {
      // 从本地文件读取
      if (!existsSync(imagePath)) {
        return {
          hasText: false,
          textLength: 0,
          confidence: 0,
          reason: "图片文件不存在",
        };
      }
      const imageBuffer = await fs.readFile(imagePath);
      base64Image = imageBuffer.toString("base64");
      mimeType = getMimeType(imagePath);
    } else {
      throw new Error("必须提供 imagePath 或 imageUrl");
    }

    // 构建请求
    const response = await fetch(`${visionModel.baseURL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${visionModel.apiKey}`,
      },
      body: JSON.stringify({
        model: visionModel.modelName,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image_url",
                image_url: {
                  url: `data:${mimeType};base64,${base64Image}`,
                },
              },
              {
                type: "text",
                text: `请检测这张图片中是否包含文字内容（如文本、标签、标题、说明等）。
                
要求：
1. 如果图片中有清晰可读的文字，回答"有文字"
2. 如果图片中没有文字或文字极少（少于3个字符），回答"无文字"
3. 请简洁回答，格式：有文字 / 无文字

请回答：`,
              },
            ],
          },
        ],
        max_tokens: 50,
        temperature: 0.1,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`API 请求失败: ${response.status} - ${errorText}`);
    }

    const result = await response.json();
    const answer = result.choices?.[0]?.message?.content?.trim() || "";

    // 解析回答
    const hasText =
      answer.includes("有文字") ||
      answer.includes("包含文字") ||
      answer.includes("有文本") ||
      answer.toLowerCase().includes("yes") ||
      answer.toLowerCase().includes("contains text");

    const noText =
      answer.includes("无文字") ||
      answer.includes("没有文字") ||
      answer.includes("无文本") ||
      answer.toLowerCase().includes("no") ||
      answer.toLowerCase().includes("no text");

    // 估算文字长度（基于回答的确信程度）
    let textLength = 0;
    let confidence = 0.5;

    if (hasText && !noText) {
      textLength = 50; // 假设有文字
      confidence = 0.8;
    } else if (noText && !hasText) {
      textLength = 0;
      confidence = 0.9;
    } else {
      // 不确定
      textLength = minTextLength / 2;
      confidence = 0.3;
    }

    return {
      hasText: textLength >= minTextLength,
      textLength,
      confidence,
      reason: answer,
    };
  } catch (error) {
    console.error("检测图片文字失败:", error);
    return {
      hasText: true, // 出错时默认为有文字，避免跳过
      textLength: minTextLength,
      confidence: 0,
      reason: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * 批量检测图片
 */
export async function detectTextInImages(
  images: Array<{ path?: string; url?: string }>,
  visionModel: ModelConfig,
  onProgress?: (current: number, total: number, result: TextDetectionResult) => void
): Promise<TextDetectionResult[]> {
  const results: TextDetectionResult[] = [];

  for (let i = 0; i < images.length; i++) {
    const image = images[i];
    const result = await detectTextInImage({
      imagePath: image.path,
      imageUrl: image.url,
      visionModel,
    });

    results.push(result);
    onProgress?.(i + 1, images.length, result);

    // 避免请求过快
    if (i < images.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  return results;
}

/**
 * 获取图片 MIME 类型
 */
function getMimeType(filePath: string): string {
  const ext = filePath.toLowerCase().split(".").pop();
  const mimeTypes: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    gif: "image/gif",
    bmp: "image/bmp",
    webp: "image/webp",
  };
  return mimeTypes[ext || "jpg"] || "image/jpeg";
}
