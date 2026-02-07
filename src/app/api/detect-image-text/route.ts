/**
 * 智能推荐图片翻译 API
 * POST /api/detect-image-text
 * 批量检测图片是否包含文字，用于智能推荐
 */

import { NextRequest, NextResponse } from "next/server";
import { getEnvConfig } from "@/lib/config/env";
import { getVisionModelConfig } from "@/lib/config/models";
import { detectTextInImages } from "@/lib/image/text-detector";
import path from "path";
import { existsSync } from "fs";

interface DetectImageTextRequest {
  taskId: string;
  imageUrls: string[]; // 图片 URL 列表
}

export async function POST(request: NextRequest) {
  try {
    const body: DetectImageTextRequest = await request.json();
    const { taskId, imageUrls } = body;

    if (!taskId || !imageUrls || imageUrls.length === 0) {
      return NextResponse.json(
        { error: "缺少必需参数" },
        { status: 400 }
      );
    }

    // 获取视觉模型配置
    const envConfig = getEnvConfig();
    const visionModel = getVisionModelConfig(envConfig);

    // 批量检测（直接使用远程 URL）
    const images = imageUrls.map(url => ({ url }));
    const results = await detectTextInImages(images, visionModel);

    // 返回结果，包含原始 URL 和检测结果的映射
    const detectionResults = imageUrls.map((url, index) => ({
      url,
      hasText: results[index]?.hasText ?? true, // 默认为有文字
      textLength: results[index]?.textLength ?? 10,
      confidence: results[index]?.confidence ?? 0.5,
      reason: results[index]?.reason,
    }));

    // 统计
    const hasTextCount = detectionResults.filter(r => r.hasText).length;
    const noTextCount = detectionResults.filter(r => !r.hasText).length;

    return NextResponse.json({
      success: true,
      results: detectionResults,
      statistics: {
        total: imageUrls.length,
        hasText: hasTextCount,
        noText: noTextCount,
        processed: results.length,
      },
    });
  } catch (error) {
    console.error("检测图片文字失败:", error);
    return NextResponse.json(
      {
        error: "检测失败",
        message: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
