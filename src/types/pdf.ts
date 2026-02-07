/**
 * PDF 相关类型定义
 */

export enum ValidationError {
  FILE_TOO_LARGE = "FILE_TOO_LARGE",
  TOO_MANY_PAGES = "TOO_MANY_PAGES",
  ENCRYPTED_PDF = "ENCRYPTED_PDF",
  CORRUPTED_FILE = "CORRUPTED_FILE",
  INVALID_FORMAT = "INVALID_FORMAT",
}

export interface ValidationResult {
  valid: boolean;
  error?: ValidationError;
  metadata?: {
    pageCount: number;
    fileSize: number;
    isEncrypted: boolean;
  };
}

export enum ParseMode {
  AUTO = "auto",
  FAST = "fast",
  PRECISION = "precision",
}

export interface PageComplexity {
  pageNumber: number;
  complexity: "simple" | "complex";
  reasons: string[];
  recommendedMode: ParseMode;
}

export interface ComplexityReport {
  totalPages: number;
  analyzedPages: number;
  pageComplexity: PageComplexity[];
  recommendation: ParseMode;
  statistics: {
    simplePages: number;
    complexPages: number;
  };
}

export interface ProcessedPage {
  pageNumber: number;
  text: string;
  parseMode: "fast" | "precision";
  imageRefs: string[];
}

export interface ExtractedImage {
  filename: string;
  path: string;
  pageNumber: number;
  format: "png" | "jpeg";
}

export interface DocumentMetadata {
  totalPages: number;
  detectedLanguage: string;
  languageConfidence: number;
}

export interface ProcessedDocument {
  pages: ProcessedPage[];
  images: ExtractedImage[];
  metadata: DocumentMetadata;
}
