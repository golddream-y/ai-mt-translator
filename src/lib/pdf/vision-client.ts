/**
 * 视觉模型客户端
 * 支持多种视觉 API 格式（OpenAI 兼容和火山引擎）
 */

import { ModelConfig } from "@/types/translation";
import { logger } from "@/lib/errors/logger";
import fs from "fs/promises";

export interface VisionClient {
  /**
   * 从图像中提取文本
   * @param imagePath 图像文件路径
   * @param prompt 可选的提示文本
   * @returns 提取的文本内容
   */
  extractTextFromImage(imagePath: string, prompt?: string): Promise<string>;
}

/**
 * 检测是否为火山引擎 API
 */
function isVolcanoEngine(baseURL: string): boolean {
  return baseURL.includes("volces.com") || baseURL.includes("volcano");
}

/**
 * 将图像文件转换为 base64
 */
async function imageToBase64(imagePath: string): Promise<string> {
  const imageBuffer = await fs.readFile(imagePath);
  return imageBuffer.toString("base64");
}

/**
 * 检测图像格式并返回 MIME 类型
 */
function getImageMimeType(imagePath: string): string {
  const ext = imagePath.toLowerCase().split(".").pop();
  switch (ext) {
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "gif":
      return "image/gif";
    case "webp":
      return "image/webp";
    default:
      return "image/png";
  }
}

/**
 * OpenAI 兼容的视觉客户端
 */
class OpenAICompatibleVisionClient implements VisionClient {
  constructor(private config: ModelConfig) {}

  async extractTextFromImage(
    imagePath: string,
    prompt: string = "请提取这张图片中的所有文本内容，保持原有格式和结构。"
  ): Promise<string> {
    const OpenAI = require("openai").default;
    const openai = new OpenAI({
      apiKey: this.config.apiKey,
      baseURL: this.config.baseURL,
    });

    const imageBase64 = await imageToBase64(imagePath);
    const mimeType = getImageMimeType(imagePath);
    const imageUrl = `data:${mimeType};base64,${imageBase64}`;

    try {
      const response = await openai.chat.completions.create({
        model: this.config.modelName,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: prompt,
              },
              {
                type: "image_url",
                image_url: {
                  url: imageUrl,
                },
              },
            ],
          },
        ],
        max_tokens: 4096,
      });

      const text = response.choices[0]?.message?.content || "";
      if (!text) {
        throw new Error("视觉模型未返回文本内容");
      }

      return text;
    } catch (error: any) {
      logger.error("OpenAI 视觉 API 调用失败", {
        error: error.message,
        model: this.config.modelName,
      });
      throw error;
    }
  }
}

/**
 * 火山引擎视觉客户端
 */
class VolcanoVisionClient implements VisionClient {
  constructor(private config: ModelConfig) {}

  async extractTextFromImage(
    imagePath: string,
    prompt: string = "请提取这张图片中的所有文本内容，保持原有格式和结构。"
  ): Promise<string> {
    // 火山引擎使用 /api/v3/responses 端点
    const baseURL = this.config.baseURL.replace(/\/$/, "");
    const apiUrl = `${baseURL}/responses`;

    const imageBase64 = await imageToBase64(imagePath);
    const mimeType = getImageMimeType(imagePath);

    // 火山引擎 API 格式
    const requestBody = {
      model: this.config.modelName,
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_image",
              image_url: `data:${mimeType};base64,${imageBase64}`,
            },
            {
              type: "input_text",
              text: prompt,
            },
          ],
        },
      ],
    };

    try {
      const response = await fetch(apiUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `火山引擎视觉 API 调用失败: ${response.status} ${errorText}`
        );
      }

      const data = await response.json();
      
      // 解析响应格式（根据火山引擎实际响应格式调整）
      // 假设响应格式类似：{ output: { choices: [{ message: { content: "..." } }] } }
      let text = "";
      if (data.output?.choices?.[0]?.message?.content) {
        text = data.output.choices[0].message.content;
      } else if (data.choices?.[0]?.message?.content) {
        text = data.choices[0].message.content;
      } else if (typeof data.output === "string") {
        text = data.output;
      } else if (typeof data.text === "string") {
        text = data.text;
      } else {
        // 尝试从响应中提取文本
        text = JSON.stringify(data);
        logger.warn("无法从响应中提取文本，返回原始响应", { data });
      }

      if (!text) {
        throw new Error("视觉模型未返回文本内容");
      }

      return text;
    } catch (error: any) {
      logger.error("火山引擎视觉 API 调用失败", {
        error: error.message,
        model: this.config.modelName,
        apiUrl,
      });
      throw error;
    }
  }
}

/**
 * 创建视觉客户端
 */
export function createVisionClient(config: ModelConfig): VisionClient {
  if (isVolcanoEngine(config.baseURL)) {
    logger.info("使用火山引擎视觉客户端", {
      baseURL: config.baseURL,
      model: config.modelName,
    });
    return new VolcanoVisionClient(config);
  } else {
    logger.info("使用 OpenAI 兼容视觉客户端", {
      baseURL: config.baseURL,
      model: config.modelName,
    });
    return new OpenAICompatibleVisionClient(config);
  }
}
