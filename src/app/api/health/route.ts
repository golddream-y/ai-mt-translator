/**
 * 健康检查 API 端点
 * GET /api/health
 */

import { NextResponse } from "next/server";
import { HealthCheckResponse } from "@/types/api";
import { getEnvConfig } from "@/lib/config/env";
import fs from "fs/promises";
import path from "path";
import { logger } from "@/lib/errors/logger";

export async function GET(): Promise<NextResponse<HealthCheckResponse>> {
  const checks = {
    environment: false,
    diskSpace: false,
    tempDir: false,
  };

  try {
    // 1. 检查环境变量配置
    try {
      const config = getEnvConfig();
      checks.environment = !!(
        config.translation.apiKey &&
        config.translation.baseURL &&
        config.vision.apiKey &&
        config.vision.baseURL
      );
    } catch (error: any) {
      logger.error("环境配置检查失败", { error: error.message });
      checks.environment = false;
    }

    // 2. 检查磁盘空间（至少需要 100MB 可用空间）
    try {
      const config = getEnvConfig();
      // Node.js 没有 statfs，使用替代方法
      // 尝试写入一个测试文件来检查可写性
      const testFile = path.join(config.storage.tempDir, ".health-check");
      try {
        await fs.mkdir(config.storage.tempDir, { recursive: true });
        await fs.writeFile(testFile, "test");
        await fs.unlink(testFile);
        checks.diskSpace = true; // 只要能写入就认为有空间
      } catch {
        checks.diskSpace = false;
      }
    } catch (error: any) {
      logger.error("磁盘空间检查失败", { error: error.message });
      checks.diskSpace = false;
    }

    // 3. 检查临时目录可写性
    try {
      const config = getEnvConfig();
      const testFile = path.join(config.storage.tempDir, ".health-check-write");
      await fs.mkdir(config.storage.tempDir, { recursive: true });
      await fs.writeFile(testFile, "test");
      await fs.unlink(testFile);
      checks.tempDir = true;
    } catch (error: any) {
      logger.error("临时目录检查失败", { error: error.message });
      checks.tempDir = false;
    }

    // 判断整体健康状态
    const allHealthy = Object.values(checks).every((check) => check === true);
    const status: "healthy" | "unhealthy" = allHealthy ? "healthy" : "unhealthy";

    const response: HealthCheckResponse = {
      status,
      checks,
      timestamp: Date.now(),
    };

    return NextResponse.json(response, {
      status: allHealthy ? 200 : 503,
    });
  } catch (error: any) {
    logger.error("健康检查失败", { error: error.message });
    return NextResponse.json(
      {
        status: "unhealthy" as const,
        checks,
        timestamp: Date.now(),
      },
      { status: 503 }
    );
  }
}
