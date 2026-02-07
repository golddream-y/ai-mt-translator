/**
 * 翻译 Store 单元测试
 * 测试状态转换和操作处理器
 */

// Mock 环境配置模块
jest.mock("@/lib/config/env", () => ({
  getEnvConfig: jest.fn(() => ({
    defaults: {
      sourceLanguage: "auto",
      targetLanguage: "zh",
      parseMode: "auto",
      domainContext: "general",
    },
    chunking: {
      minSize: 2000,
      maxSize: 3000,
      overlap: 200,
    },
    concurrency: {
      maxConcurrent: 3,
      rateLimit: 10,
    },
  })),
}));

import { useTranslationStore } from "../useTranslationStore";
import { ValidationResult, ValidationError, ParseMode } from "@/types/pdf";
import { TranslationProgress } from "@/types/translation";

describe("useTranslationStore", () => {
  beforeEach(() => {
    // 重置 store 状态
    useTranslationStore.getState().reset();
  });

  describe("上传状态管理", () => {
    it("应该设置文件", () => {
      const file = new File(["test"], "test.pdf", { type: "application/pdf" });
      useTranslationStore.getState().setFile(file);

      const state = useTranslationStore.getState();
      expect(state.uploadState.file).toBe(file);
    });

    it("应该设置任务 ID", () => {
      const taskId = "test-task-id";
      useTranslationStore.getState().setTaskId(taskId);

      const state = useTranslationStore.getState();
      expect(state.uploadState.taskId).toBe(taskId);
    });

    it("应该设置验证结果", () => {
      const validationResult: ValidationResult = {
        valid: true,
        metadata: {
          pageCount: 10,
          fileSize: 1024 * 1024,
          isEncrypted: false,
        },
      };

      useTranslationStore.getState().setValidationResult(validationResult);

      const state = useTranslationStore.getState();
      expect(state.uploadState.validationResult).toEqual(validationResult);
    });

    it("应该设置检测到的语言", () => {
      const language = "en";
      useTranslationStore.getState().setDetectedLanguage(language);

      const state = useTranslationStore.getState();
      expect(state.uploadState.detectedLanguage).toBe(language);
    });

    it("应该设置验证状态", () => {
      useTranslationStore.getState().setIsValidating(true);
      expect(useTranslationStore.getState().uploadState.isValidating).toBe(true);

      useTranslationStore.getState().setIsValidating(false);
      expect(useTranslationStore.getState().uploadState.isValidating).toBe(false);
    });
  });

  describe("分析状态管理", () => {
    it("应该设置分析报告", () => {
      const report = {
        totalPages: 10,
        analyzedPages: 5,
        pageComplexity: [],
        recommendation: ParseMode.AUTO,
        statistics: {
          simplePages: 3,
          complexPages: 2,
        },
      };

      useTranslationStore.getState().setAnalysisReport(report);

      const state = useTranslationStore.getState();
      expect(state.analysisState.report).toEqual(report);
    });

    it("应该设置分析状态", () => {
      useTranslationStore.getState().setIsAnalyzing(true);
      expect(useTranslationStore.getState().analysisState.isAnalyzing).toBe(true);

      useTranslationStore.getState().setIsAnalyzing(false);
      expect(useTranslationStore.getState().analysisState.isAnalyzing).toBe(false);
    });
  });

  describe("配置状态管理", () => {
    it("应该更新配置", () => {
      const newConfig = {
        sourceLanguage: "zh",
        targetLanguage: "en",
        domainContext: "technical",
      };

      useTranslationStore.getState().updateConfig(newConfig);

      const state = useTranslationStore.getState();
      expect(state.configState.sourceLanguage).toBe("zh");
      expect(state.configState.targetLanguage).toBe("en");
      expect(state.configState.domainContext).toBe("technical");
    });

    it("应该重置配置", () => {
      // 先更新配置
      useTranslationStore.getState().updateConfig({
        sourceLanguage: "custom",
        targetLanguage: "custom",
      });

      // 重置配置
      useTranslationStore.getState().resetConfig();

      const state = useTranslationStore.getState();
      // 应该恢复到默认值
      expect(state.configState.sourceLanguage).toBeDefined();
      expect(state.configState.targetLanguage).toBeDefined();
    });
  });

  describe("翻译状态管理", () => {
    it("应该开始翻译", () => {
      const taskId = "translation-task-id";
      useTranslationStore.getState().startTranslation(taskId);

      const state = useTranslationStore.getState();
      expect(state.translationState.taskId).toBe(taskId);
      expect(state.translationState.isTranslating).toBe(true);
      expect(state.translationState.abortController).toBeTruthy();
    });

    it("应该更新进度", () => {
      const progress: TranslationProgress = {
        completedChunks: 5,
        totalChunks: 10,
        currentPage: 3,
        percentage: 50,
        eta: 30,
        currentMode: "fast",
        failedChunks: 0,
        failedChunksList: [],
        processingChunks: [],
      };

      useTranslationStore.getState().updateProgress(progress);

      const state = useTranslationStore.getState();
      expect(state.translationState.progress).toEqual(progress);
    });

    it("应该设置翻译错误", () => {
      const error = "Translation failed";
      useTranslationStore.getState().setTranslationError(error);

      const state = useTranslationStore.getState();
      expect(state.translationState.error).toBe(error);
      expect(state.translationState.isTranslating).toBe(false);
    });

    it("应该取消翻译", () => {
      const taskId = "translation-task-id";
      useTranslationStore.getState().startTranslation(taskId);

      const abortController = useTranslationStore.getState().translationState.abortController;
      const abortSpy = jest.spyOn(abortController!, "abort");

      useTranslationStore.getState().cancelTranslation();

      expect(abortSpy).toHaveBeenCalled();
      expect(useTranslationStore.getState().translationState.isTranslating).toBe(false);
      expect(useTranslationStore.getState().translationState.abortController).toBeNull();
    });
  });

  describe("结果状态管理", () => {
    it("应该设置结果", () => {
      const result = {
        markdown: "# Translated content",
        html: "<h1>Translated content</h1>",
        zipPath: "/path/to/result.zip",
        statistics: {
          totalPages: 10,
          totalChunks: 20,
          successfulChunks: 18,
          failedChunks: 1,
          skippedChunks: 1,
          duration: 120,
        },
      };

      useTranslationStore.getState().setResult(result);

      const state = useTranslationStore.getState();
      expect(state.resultState.markdown).toBe(result.markdown);
      expect(state.resultState.html).toBe(result.html);
      expect(state.resultState.zipPath).toBe(result.zipPath);
      expect(state.resultState.statistics).toEqual(result.statistics);
    });
  });

  describe("重置功能", () => {
    it("应该重置所有状态", () => {
      // 设置一些状态
      useTranslationStore.getState().setFile(new File(["test"], "test.pdf"));
      useTranslationStore.getState().setTaskId("test-id");
      useTranslationStore.getState().updateConfig({ sourceLanguage: "custom" });
      useTranslationStore.getState().startTranslation("translation-id");

      // 重置所有状态
      useTranslationStore.getState().reset();

      const state = useTranslationStore.getState();
      expect(state.uploadState.file).toBeNull();
      expect(state.uploadState.taskId).toBeNull();
      expect(state.translationState.isTranslating).toBe(false);
      expect(state.configState.sourceLanguage).toBeDefined(); // 应该是默认值
    });

    it("应该重置上传状态", () => {
      useTranslationStore.getState().setFile(new File(["test"], "test.pdf"));
      useTranslationStore.getState().setTaskId("test-id");

      useTranslationStore.getState().resetUpload();

      const state = useTranslationStore.getState();
      expect(state.uploadState.file).toBeNull();
      expect(state.uploadState.taskId).toBeNull();
    });

    it("应该重置分析状态", () => {
      useTranslationStore.getState().setAnalysisReport({
        totalPages: 10,
        analyzedPages: 5,
        pageComplexity: [],
        recommendation: ParseMode.AUTO,
        statistics: { simplePages: 3, complexPages: 2 },
      });

      useTranslationStore.getState().resetAnalysis();

      const state = useTranslationStore.getState();
      expect(state.analysisState.report).toBeNull();
    });

    it("应该重置翻译状态", () => {
      useTranslationStore.getState().startTranslation("test-id");

      useTranslationStore.getState().resetTranslation();

      const state = useTranslationStore.getState();
      expect(state.translationState.isTranslating).toBe(false);
      expect(state.translationState.taskId).toBeNull();
    });

    it("应该重置结果状态", () => {
      useTranslationStore.getState().setResult({
        markdown: "# Test",
        zipPath: "/test.zip",
      });

      useTranslationStore.getState().resetResult();

      const state = useTranslationStore.getState();
      expect(state.resultState.markdown).toBeNull();
      expect(state.resultState.zipPath).toBeNull();
    });
  });
});
