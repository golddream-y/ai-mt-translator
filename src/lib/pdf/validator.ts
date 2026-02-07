/**
 * PDF 文件验证器
 * 验证上传的 PDF 文件是否符合系统要求
 */

import { PDFDocument } from "pdf-lib";
import { ValidationResult, ValidationError } from "@/types/pdf";
import { getEnvConfig } from "@/lib/config/env";
import fs from "fs/promises";

export interface FileValidator {
  validate(filePath: string): Promise<ValidationResult>;
}

export class PDFValidator implements FileValidator {
  private maxFileSize: number;
  private maxPages: number;

  constructor() {
    const config = getEnvConfig();
    this.maxFileSize = config.limits.maxFileSize;
    this.maxPages = config.limits.maxPages;
  }

  /**
   * 验证 PDF 文件
   */
  async validate(filePath: string): Promise<ValidationResult> {
    try {
      // 1. 检查文件是否存在
      const stats = await fs.stat(filePath);
      const fileSize = stats.size;

      // 2. 验证文件大小
      if (fileSize > this.maxFileSize) {
        return {
          valid: false,
          error: ValidationError.FILE_TOO_LARGE,
        };
      }

      // 3. 读取文件并验证格式
      const fileBuffer = await fs.readFile(filePath);

      // 4. 使用 pdf-lib 验证 PDF 格式和加密状态
      let pdfDoc: PDFDocument;
      try {
        pdfDoc = await PDFDocument.load(fileBuffer, {
          ignoreEncryption: false,
        });
      } catch (error: any) {
        // 检查是否是加密错误
        if (error.message?.includes("encrypted") || error.message?.includes("password")) {
          return {
            valid: false,
            error: ValidationError.ENCRYPTED_PDF,
          };
        }
        // 其他格式错误
        return {
          valid: false,
          error: ValidationError.CORRUPTED_FILE,
        };
      }

      // 5. 检查页数
      const pageCount = pdfDoc.getPageCount();
      if (pageCount > this.maxPages) {
        return {
          valid: false,
          error: ValidationError.TOO_MANY_PAGES,
        };
      }

      // 6. 验证通过
      return {
        valid: true,
        metadata: {
          pageCount,
          fileSize,
          isEncrypted: false, // pdf-lib 已经处理了加密检查
        },
      };
    } catch (error: any) {
      // 文件读取错误或格式错误
      if (error.code === "ENOENT") {
        return {
          valid: false,
          error: ValidationError.INVALID_FORMAT,
        };
      }

      // 其他未知错误
      return {
        valid: false,
        error: ValidationError.CORRUPTED_FILE,
      };
    }
  }

  /**
   * 验证文件扩展名（快速检查）
   */
  static validateFileExtension(filename: string): boolean {
    return filename.toLowerCase().endsWith(".pdf");
  }
}
