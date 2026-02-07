/**
 * 临时文件管理器
 * 管理临时文件的创建、存储和清理
 */

import fs from "fs/promises";
import path from "path";
import { logger } from "@/lib/errors/logger";
import { getEnvConfig } from "@/lib/config/env";

export interface TaskDirectories {
  upload: string;
  processing: string;
  images: string;
  output: string;
}

export interface CleanupResult {
  deletedFiles: number;
  freedSpace: number; // 字节
  deletedTasks: number;
}

export interface TempFileManager {
  createTaskDirectory(taskId: string): Promise<TaskDirectories>;
  saveUploadedFile(filePath: string, taskId: string): Promise<string>;
  saveExtractedImage(
    imageData: Buffer,
    taskId: string,
    pageNumber: number,
    index: number
  ): Promise<string>;
  cleanup(olderThan: number): Promise<CleanupResult>;
  getTaskDirectories(taskId: string): TaskDirectories;
}

export class FileSystemTempFileManager implements TempFileManager {
  private baseTempDir: string;
  private baseOutputDir: string;

  constructor() {
    const config = getEnvConfig();
    this.baseTempDir = config.storage.tempDir;
    this.baseOutputDir = config.storage.outputDir;
  }

  /**
   * 创建任务目录结构
   */
  async createTaskDirectory(taskId: string): Promise<TaskDirectories> {
    const dirs = this.getTaskDirectories(taskId);

    // 创建所有必要的目录
    await fs.mkdir(dirs.upload, { recursive: true });
    await fs.mkdir(dirs.processing, { recursive: true });
    await fs.mkdir(dirs.images, { recursive: true });
    await fs.mkdir(dirs.output, { recursive: true });

    logger.info("创建任务目录", { taskId, dirs });

    return dirs;
  }

  /**
   * 获取任务目录路径（不创建）
   */
  getTaskDirectories(taskId: string): TaskDirectories {
    return {
      upload: path.join(this.baseTempDir, taskId, "upload"),
      processing: path.join(this.baseTempDir, taskId, "processing"),
      images: path.join(this.baseTempDir, taskId, "images"),
      output: path.join(this.baseOutputDir, taskId),
    };
  }

  /**
   * 保存上传的文件
   */
  async saveUploadedFile(filePath: string, taskId: string): Promise<string> {
    const dirs = await this.createTaskDirectory(taskId);
    const filename = path.basename(filePath);
    const destPath = path.join(dirs.upload, filename);

    // 复制文件到上传目录
    await fs.copyFile(filePath, destPath);

    logger.info("保存上传文件", { taskId, sourcePath: filePath, destPath });

    return destPath;
  }

  /**
   * 保存提取的图像
   */
  async saveExtractedImage(
    imageData: Buffer,
    taskId: string,
    pageNumber: number,
    index: number
  ): Promise<string> {
    const dirs = await this.createTaskDirectory(taskId);
    const filename = `page_${String(pageNumber).padStart(3, "0")}_img_${String(index).padStart(3, "0")}.png`;
    const imagePath = path.join(dirs.images, filename);

    // 保存图像数据
    await fs.writeFile(imagePath, imageData);

    logger.info("保存提取的图像", { taskId, pageNumber, index, imagePath });

    return imagePath;
  }

  /**
   * 清理旧文件
   */
  async cleanup(olderThan: number): Promise<CleanupResult> {
    const now = Date.now();
    const cutoffTime = now - olderThan;
    let deletedFiles = 0;
    let freedSpace = 0;
    let deletedTasks = 0;

    try {
      // 清理临时目录
      const tempTasks = await fs.readdir(this.baseTempDir).catch(() => []);
      for (const taskId of tempTasks) {
        const taskDir = path.join(this.baseTempDir, taskId);
        const stats = await fs.stat(taskDir).catch(() => null);

        if (stats && stats.mtimeMs < cutoffTime) {
          // 检查是否是目录
          if (stats.isDirectory()) {
            // 删除整个任务目录
            const size = await this.getDirectorySize(taskDir);
            await fs.rm(taskDir, { recursive: true, force: true });
            freedSpace += size;
            deletedTasks++;
            logger.info("清理任务目录", { taskId, size });
          }
        }
      }

      // 清理输出目录
      const outputTasks = await fs.readdir(this.baseOutputDir).catch(() => []);
      for (const taskId of outputTasks) {
        const taskDir = path.join(this.baseOutputDir, taskId);
        const stats = await fs.stat(taskDir).catch(() => null);

        if (stats && stats.mtimeMs < cutoffTime) {
          if (stats.isDirectory()) {
            const size = await this.getDirectorySize(taskDir);
            await fs.rm(taskDir, { recursive: true, force: true });
            freedSpace += size;
            deletedTasks++;
            logger.info("清理输出目录", { taskId, size });
          }
        }
      }

      logger.info("文件清理完成", {
        deletedFiles,
        freedSpace,
        deletedTasks,
        olderThanHours: olderThan / (1000 * 60 * 60),
      });
    } catch (error: any) {
      logger.error("文件清理失败", { error: error.message });
    }

    return {
      deletedFiles,
      freedSpace,
      deletedTasks,
    };
  }

  /**
   * 计算目录大小
   */
  private async getDirectorySize(dirPath: string): Promise<number> {
    let size = 0;
    try {
      const entries = await fs.readdir(dirPath, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);
        if (entry.isDirectory()) {
          size += await this.getDirectorySize(fullPath);
        } else {
          const stats = await fs.stat(fullPath);
          size += stats.size;
        }
      }
    } catch (error) {
      // 忽略错误
    }
    return size;
  }
}

// 导出默认实例
export const tempFileManager = new FileSystemTempFileManager();
