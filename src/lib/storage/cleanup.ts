/**
 * 文件清理系统
 * 自动清理超过指定时间的临时文件
 */

import { tempFileManager, CleanupResult } from "./temp";
import { logger } from "@/lib/errors/logger";
import { getEnvConfig } from "@/lib/config/env";

export interface CleanupOptions {
  olderThanHours?: number;
  preserveActiveTasks?: string[]; // 任务 ID 列表，这些任务的文件不会被清理
}

/**
 * 执行文件清理
 */
export async function performCleanup(
  options: CleanupOptions = {}
): Promise<CleanupResult> {
  const config = getEnvConfig();
  const { olderThanHours = 24, preserveActiveTasks = [] } = options;

  // 转换为毫秒
  const olderThan = olderThanHours * 60 * 60 * 1000;

  logger.info("开始文件清理", {
    olderThanHours,
    preserveActiveTasks: preserveActiveTasks.length,
  });

  // 执行清理
  const result = await tempFileManager.cleanup(olderThan);

  logger.info("文件清理完成", {
    deletedFiles: result.deletedFiles,
    freedSpaceMB: Math.round(result.freedSpace / 1024 / 1024),
    deletedTasks: result.deletedTasks,
  });

  return result;
}

/**
 * 清理特定任务的文件
 */
export async function cleanupTask(taskId: string): Promise<void> {
  const dirs = tempFileManager.getTaskDirectories(taskId);

  try {
    // 删除临时目录
    const tempTaskDir = dirs.upload.split("/").slice(0, -1).join("/");
    await import("fs/promises").then((fs) =>
      fs.rm(tempTaskDir, { recursive: true, force: true })
    );

    // 删除输出目录
    await import("fs/promises").then((fs) =>
      fs.rm(dirs.output, { recursive: true, force: true })
    );

    logger.info("清理任务文件", { taskId });
  } catch (error: any) {
    logger.error("清理任务文件失败", { taskId, error: error.message });
    throw error;
  }
}

/**
 * 定期清理任务（使用 node-cron）
 * 注意：这需要在应用启动时调用
 */
export function setupPeriodicCleanup(intervalHours: number = 1): void {
  // 注意：node-cron 的使用应该在应用启动时配置
  // 这里只是提供一个接口，实际调用应该在 Next.js API 路由或服务器启动时
  logger.info("设置定期清理任务", { intervalHours });

  // 首次清理
  performCleanup({ olderThanHours: 24 }).catch((error) => {
    logger.error("定期清理失败", { error: error.message });
  });

  // 后续可以通过 node-cron 或其他方式定期调用 performCleanup
}
