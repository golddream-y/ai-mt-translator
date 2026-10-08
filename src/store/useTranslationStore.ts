/**
 * 翻译应用状态管理 Store
 * 使用 Zustand 管理全局应用状态
 */

import { create } from "zustand";
import { ValidationResult, ComplexityReport, ParseMode } from "@/types/pdf";
import { TranslationProgress } from "@/types/translation";
import { TranslateCompleteData } from "@/types/api";

// 状态接口定义
export interface UploadState {
  file: File | null;
  taskId: string | null;
  validationResult: ValidationResult | null;
  isValidating: boolean;
  detectedLanguage: string | null;
}

export interface AnalysisState {
  report: ComplexityReport | null;
  isAnalyzing: boolean;
  fileType?: "pdf" | "markdown";
  images?: Array<{
    url: string;
    alt: string;
    filename: string;
  }>;
}

export interface ConfigState {
  sourceLanguage: string;
  targetLanguage: string;
  domainContext: string;
  parseMode: ParseMode;
  translationModel: string;
  visionModel: string;
  concurrency: number;
  rateLimit: number;
  maxPages: number | null; // null 表示翻译所有页面
  advancedOptions: {
    chunkSize: number;
    overlap: number;
  };
  /** 术语策略：none | one-shot | wave，默认 one-shot */
  terminologyStrategy?: "none" | "one-shot" | "wave";
  // 图片翻译配置
  imageTranslation?: {
    enabled: boolean;
    mode: "disabled" | "manual" | "auto";
    selectedImages?: string[];
    autoDetectMinLength?: number;
    apiKey: string;
    endpoint?: string;
    model?: string;
    size?: string;
    additionalPrompt?: string;
  };
}

/** 单块实时译文（用于进度页预览） */
export interface LiveChunkEntry {
  chunkId: string;
  translatedText: string;
  pageNumber?: number;
}

export interface TranslationState {
  taskId: string | null;
  isTranslating: boolean;
  progress: TranslationProgress | null;
  error: string | null;
  abortController: AbortController | null;
  /** 实时翻译预览：每块完成时追加，完成或进入结果页时清空 */
  liveChunks: LiveChunkEntry[];
}

export interface TerminologyEntry {
  source: string;
  target: string;
}

export interface ResultState {
  markdown: string | null;
  html: string | null;
  plainText: string | null;
  zipPath: string | null;
  statistics: TranslateCompleteData["statistics"] | null;
  failedChunksDetails?: TranslateCompleteData["failedChunksDetails"];
  /** 本次翻译使用的术语表（源→译），供结果页展示 */
  terminology?: TerminologyEntry[] | null;
}

// Store 接口
export interface TranslationStore {
  // 状态
  uploadState: UploadState;
  analysisState: AnalysisState;
  configState: ConfigState;
  translationState: TranslationState;
  resultState: ResultState;

  // Actions - 上传相关
  setFile: (file: File) => void;
  setTaskId: (taskId: string) => void;
  setValidationResult: (result: ValidationResult) => void;
  setDetectedLanguage: (language: string) => void;
  setIsValidating: (isValidating: boolean) => void;

  // Actions - 分析相关
  setAnalysisReport: (report: ComplexityReport, fileType?: "pdf" | "markdown", images?: Array<{url: string; alt: string; filename: string}>) => void;
  setIsAnalyzing: (isAnalyzing: boolean) => void;

  // Actions - 配置相关
  updateConfig: (config: Partial<ConfigState>) => void;
  resetConfig: () => void;

  // Actions - 翻译相关
  startTranslation: (taskId: string) => void;
  updateProgress: (progress: TranslationProgress) => void;
  setTranslationError: (error: string) => void;
  cancelTranslation: () => void;
  addLiveChunk: (entry: LiveChunkEntry) => void;
  clearLiveChunks: () => void;

  // Actions - 结果相关
  setResult: (result: Partial<ResultState>) => void;

  // Actions - 重置
  reset: () => void;
  resetUpload: () => void;
  resetAnalysis: () => void;
  resetTranslation: () => void;
  resetResult: () => void;
}

// 获取默认配置
function getDefaultConfig(): ConfigState {
  // 始终返回固定的默认配置，避免 hydration 不匹配
  // 环境变量配置通过 API 获取后再更新
  return {
    sourceLanguage: "auto",
    targetLanguage: "zh-CN",
    domainContext: "通用",
    parseMode: ParseMode.AUTO,
    translationModel: "default",
    visionModel: "default",
    concurrency: 5,
    rateLimit: 10,
    maxPages: null, // 默认翻译所有页面
    advancedOptions: {
      chunkSize: 3000,
      overlap: 200,
    },
    terminologyStrategy: "one-shot",
  };
}

// 初始状态
const initialState = {
  uploadState: {
    file: null,
    taskId: null,
    validationResult: null,
    isValidating: false,
    detectedLanguage: null,
  },
  analysisState: {
    report: null,
    isAnalyzing: false,
  },
  configState: getDefaultConfig(),
  translationState: {
    taskId: null,
    isTranslating: false,
    progress: null,
    error: null,
    abortController: null,
    liveChunks: [],
  },
  resultState: {
    markdown: null,
    html: null,
    plainText: null,
    zipPath: null,
    statistics: null,
    terminology: null,
  },
};

// 创建 Store
export const useTranslationStore = create<TranslationStore>((set, get) => ({
  ...initialState,

  // 上传相关 Actions
  setFile: (file) =>
    set((state) => ({
      uploadState: { ...state.uploadState, file },
    })),

  setTaskId: (taskId) =>
    set((state) => ({
      uploadState: { ...state.uploadState, taskId },
    })),

  setValidationResult: (result) =>
    set((state) => ({
      uploadState: { ...state.uploadState, validationResult: result },
    })),

  setDetectedLanguage: (language) =>
    set((state) => ({
      uploadState: { ...state.uploadState, detectedLanguage: language },
    })),

  setIsValidating: (isValidating) =>
    set((state) => ({
      uploadState: { ...state.uploadState, isValidating },
    })),

  // 分析相关 Actions
  setAnalysisReport: (report, fileType, images) =>
    set((state) => ({
      analysisState: { ...state.analysisState, report, fileType, images },
    })),

  setIsAnalyzing: (isAnalyzing) =>
    set((state) => ({
      analysisState: { ...state.analysisState, isAnalyzing },
    })),

  // 配置相关 Actions
  updateConfig: (config) =>
    set((state) => ({
      configState: { ...state.configState, ...config },
    })),

  resetConfig: () =>
    set({
      configState: getDefaultConfig(),
    }),

  // 翻译相关 Actions
  startTranslation: (taskId) =>
    set((state) => ({
      translationState: {
        ...state.translationState,
        taskId,
        isTranslating: true,
        progress: null,
        error: null,
        abortController: new AbortController(),
        liveChunks: [],
      },
    })),

  updateProgress: (progress) =>
    set((state) => ({
      translationState: {
        ...state.translationState,
        progress,
      },
    })),

  setTranslationError: (error) =>
    set((state) => ({
      translationState: {
        ...state.translationState,
        isTranslating: false,
        error,
      },
    })),

  cancelTranslation: () => {
    const state = get();
    if (state.translationState.abortController) {
      state.translationState.abortController.abort();
    }
    set((state) => ({
      translationState: {
        ...state.translationState,
        isTranslating: false,
        progress: state.translationState.progress,
        error: "任务已取消",
        abortController: null,
      },
    }));
  },

  addLiveChunk: (entry) =>
    set((state) => ({
      translationState: {
        ...state.translationState,
        liveChunks: [...state.translationState.liveChunks, entry],
      },
    })),

  clearLiveChunks: () =>
    set((state) => ({
      translationState: {
        ...state.translationState,
        liveChunks: [],
      },
    })),

  // 结果相关 Actions
  setResult: (result) =>
    set((state) => ({
      resultState: { ...state.resultState, ...result },
      translationState: {
        ...state.translationState,
        isTranslating: false,
        liveChunks: [],
      },
    })),

  // 重置相关 Actions
  reset: () => set(initialState),

  resetUpload: () =>
    set((state) => ({
      uploadState: initialState.uploadState,
    })),

  resetAnalysis: () =>
    set((state) => ({
      analysisState: initialState.analysisState,
    })),

  resetTranslation: () =>
    set((state) => {
      if (state.translationState.abortController) {
        state.translationState.abortController.abort();
      }
      return {
        translationState: initialState.translationState,
      };
    }),

  resetResult: () =>
    set((state) => ({
      resultState: initialState.resultState,
    })),
}));
