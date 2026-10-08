/**
 * 主应用页面
 * 单页面应用，步骤式流程：上传 → 分析 → 配置 → 翻译 → 结果
 */

"use client";

import { useEffect, useState, useRef } from "react";
import { FileUploader } from "@/components/FileUploader";
import { ComplexityReport } from "@/components/ComplexityReport";
import { TranslationConfig } from "@/components/TranslationConfig";
import { ProgressMonitor } from "@/components/ProgressMonitor";
import { ResultPreview } from "@/components/ResultPreview";
import { TranslationCompletePrompt } from "@/components/TranslationCompletePrompt";
import { LiveLogPanel, useLogManager } from "@/components/LiveLogPanel";
import { useTranslationStore } from "@/store/useTranslationStore";
import { TranslateRequest } from "@/types/api";

export default function Home() {
  const {
    uploadState,
    analysisState,
    configState,
    translationState,
    resultState,
    startTranslation,
    updateProgress,
    setResult,
    setTranslationError,
    updateConfig,
    addLiveChunk,
  } = useTranslationStore();

  const [currentStep, setCurrentStep] = useState<"upload" | "analyze" | "config" | "translate" | "result">("upload");

  // 结果跳转倒计时状态
  const [autoRedirectSeconds, setAutoRedirectSeconds] = useState<number | null>(null);
  const [isStayOnPage, setIsStayOnPage] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // 日志管理
  const logManager = useLogManager();

  // 监听状态变化，自动推进步骤
  useEffect(() => {
    if (uploadState.file && uploadState.validationResult?.valid && analysisState.report) {
      setCurrentStep("config");
    } else if (uploadState.file && uploadState.validationResult?.valid) {
      setCurrentStep("analyze");
    }
  }, [uploadState.file, uploadState.validationResult, analysisState.report]);

  // 监听检测到的语言，自动更新配置
  useEffect(() => {
    if (uploadState.detectedLanguage && uploadState.detectedLanguage !== "unknown") {
      updateConfig({ sourceLanguage: uploadState.detectedLanguage });
    }
  }, [uploadState.detectedLanguage, updateConfig]);

  useEffect(() => {
    // 只有在没有手动停留，且没有处于倒计时状态的时候，才自动跳转
    if (translationState.isTranslating) {
      setCurrentStep("translate");
    } else if ((resultState.markdown || resultState.zipPath) && autoRedirectSeconds === null && !isStayOnPage) {
      // 这里的逻辑稍微调整：如果已经有结果了，不自动跳，而是依赖 complete 事件里的 setAutoRedirectSeconds 触发
      // 所以这里只保留 isTranslating 的跳转
    }
  }, [translationState.isTranslating, resultState.markdown, resultState.zipPath, autoRedirectSeconds, isStayOnPage]);

  // 处理倒计时逻辑
  useEffect(() => {
    if (autoRedirectSeconds !== null && autoRedirectSeconds > 0) {
      timerRef.current = setTimeout(() => {
        setAutoRedirectSeconds((prev) => (prev !== null ? prev - 1 : null));
      }, 1000);
    } else if (autoRedirectSeconds === 0) {
      setCurrentStep("result");
      setAutoRedirectSeconds(null);
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [autoRedirectSeconds]);

  // 启动翻译
  const handleStartTranslation = async () => {
    if (!uploadState.taskId) {
      alert("请先上传并分析文件");
      return;
    }

    // 重置倒计时状态和日志
    setAutoRedirectSeconds(null);
    setIsStayOnPage(false);
    logManager.clearLogs();
    
    startTranslation(uploadState.taskId);

    try {
      const request: TranslateRequest = {
        taskId: uploadState.taskId,
        config: {
          sourceLanguage: configState.sourceLanguage,
          targetLanguage: configState.targetLanguage,
          domainContext: configState.domainContext,
          parseMode: configState.parseMode,
          translationModel: configState.translationModel,
          visionModel: configState.visionModel,
          chunkSize: configState.advancedOptions.chunkSize,
          overlap: configState.advancedOptions.overlap,
          concurrency: configState.concurrency,
          rateLimit: configState.rateLimit,
          maxPages: configState.maxPages,
          terminologyStrategy: configState.terminologyStrategy ?? "one-shot",
        },
      };

      const response = await fetch("/api/translate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(request),
        signal: translationState.abortController?.signal,
      });

      if (!response.ok) {
        throw new Error(`翻译请求失败: ${response.statusText}`);
      }

      // 处理 SSE 流
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        throw new Error("无法读取响应流");
      }

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const event = JSON.parse(line.slice(6));

              if (event.type === "status") {
                const statusText = event.data.status as string;
                
                // 尝试从状态消息中提取 chunk 数量
                // 例如: "配置完成，并发数: 5，准备翻译 1 个文本块"
                // 或: "开始翻译，并发数: 5，共 1 块"
                let totalChunks = 0;
                const chunkMatch = statusText.match(/(?:准备翻译|共)\s*(\d+)\s*(?:个文本块|块)/);
                if (chunkMatch) {
                  totalChunks = parseInt(chunkMatch[1], 10);
                }
                
                // 显示状态消息
                updateProgress({
                  completedChunks: 0,
                  totalChunks,
                  currentPage: 0,
                  percentage: 0,
                  eta: 0,
                  elapsedTime: 0,
                  currentMode: "fast",
                  failedChunks: 0,
                  failedChunksList: [],
                  processingChunks: [],
                  status: statusText,
                });
              } else if (event.type === "progress") {
                updateProgress(event.data);
              } else if (event.type === "chunk-complete") {
                addLiveChunk(event.data);
              } else if (event.type === "complete") {
                console.log("收到 complete 事件", event.data);
                // 从服务器获取结果文件
                const taskId = uploadState.taskId;
                if (taskId) {
                  try {
                    // 获取 Markdown 内容
                    const markdownRes = await fetch(`/api/output/${taskId}/translation.md`);
                    const markdown = markdownRes.ok ? await markdownRes.text() : null;
                    console.log("获取 markdown:", markdownRes.ok);

                    const htmlRes = await fetch(`/api/output/${taskId}/translation.html`);
                    const html = htmlRes.ok ? await htmlRes.text() : null;

                    const txtRes = await fetch(`/api/output/${taskId}/translation.txt`);
                    const plainText = txtRes.ok ? await txtRes.text() : null;

                    setResult({
                      markdown,
                      html,
                      plainText,
                      zipPath: event.data.outputPaths.zip,
                      statistics: event.data.statistics,
                      failedChunksDetails: event.data.failedChunksDetails,
                      terminology: event.data.terminology ?? null,
                    });
                    console.log("setResult 完成");
                  } catch (e) {
                    console.error("获取结果文件失败:", e);
                    // 如果获取失败，至少设置统计信息
                    setResult({
                      markdown: null,
                      html: null,
                      plainText: null,
                      zipPath: event.data.outputPaths.zip,
                      statistics: event.data.statistics,
                      failedChunksDetails: event.data.failedChunksDetails,
                      terminology: event.data.terminology ?? null,
                    });
                  }
                }
                
                // 触发自动跳转倒计时 (5秒)
                setAutoRedirectSeconds(5);
                setIsStayOnPage(false);
                
              } else if (event.type === "log") {
                // 处理实时日志事件
                const { level, message, details } = event.data;
                logManager.addLog(level, message, details);
              } else if (event.type === "error") {
                setTranslationError(event.data.message);
                logManager.addLog("error", `翻译失败: ${event.data.message}`);
              }
            } catch (e) {
              console.error("解析 SSE 事件失败:", e);
            }
          }
        }
      }
    } catch (error: any) {
      if (error.name === "AbortError") {
        console.log("翻译任务已取消");
        // 取消后留在当前步骤，ProgressMonitor 会显示「已取消」和「重新开始翻译」
        setCurrentStep("translate");
      } else {
        setTranslationError(error.message || "翻译失败");
      }
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        {/* 标题 */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">AI MT Translator</h1>
          <p className="text-lg text-gray-600">
            基于大语言模型的高质量 PDF 文档翻译系统
          </p>
        </div>

        {/* 步骤指示器 */}
        <div className="mb-8">
          <div className="flex w-full">
            {[
              { key: "upload", label: "上传文件" },
              { key: "analyze", label: "分析" },
              { key: "config", label: "配置" },
              { key: "translate", label: "翻译" },
              { key: "result", label: "结果" },
            ].map((step, index, arr) => {
              const stepKey = step.key as typeof currentStep;
              const isActive = currentStep === stepKey;
              const isCompleted =
                (stepKey === "upload" && uploadState.file) ||
                (stepKey === "analyze" && analysisState.report) ||
                (stepKey === "config" && currentStep !== "upload" && currentStep !== "analyze") ||
                (stepKey === "translate" && (translationState.isTranslating || resultState.markdown || resultState.zipPath)) ||
                (stepKey === "result" && resultState.markdown);

              return (
                <div key={step.key} className={`flex ${index < arr.length - 1 ? "flex-1" : ""} items-start`}>
                  {/* Step Circle & Label */}
                  <div className="relative flex flex-col items-center min-w-[80px]">
                    <div className="relative flex items-center justify-center w-12 h-12">
                      {isActive ? (
                        <>
                            {/* 流光动画圆环 */}
                            <div className="absolute inset-0">
                                <svg className="w-full h-full animate-spin" style={{ animationDuration: '3s' }} viewBox="0 0 100 100">
                                    <defs>
                                        <linearGradient id={`gradient-ring-${index}`} x1="0%" y1="0%" x2="100%" y2="0%">
                                            <stop offset="0%" stopColor="#2563EB" stopOpacity="0" />
                                            <stop offset="100%" stopColor="#2563EB" stopOpacity="1" />
                                        </linearGradient>
                                    </defs>
                                    <circle cx="50" cy="50" r="46" fill="none" strokeWidth="4" stroke="#e5e7eb" />
                                    <circle cx="50" cy="50" r="46" fill="none" strokeWidth="4" stroke={`url(#gradient-ring-${index})`} strokeLinecap="round" strokeDasharray="180 200" />
                                </svg>
                            </div>
                            {/* 中心数字 */}
                            <div className="relative z-10 w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-md">
                                {index + 1}
                            </div>
                        </>
                      ) : (
                        <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm transition-colors duration-300 ${
                              isCompleted
                                ? "bg-green-500 text-white"
                                : "bg-gray-200 text-gray-400"
                            }`}
                        >
                          {isCompleted ? "✓" : index + 1}
                        </div>
                      )}
                    </div>
                    <span
                      className={`mt-2 text-xs font-medium ${
                        isActive ? "text-blue-600" : isCompleted ? "text-green-600" : "text-gray-500"
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>

                  {/* Connector Line */}
                  {index < arr.length - 1 && (
                    <div className="flex-1 h-1 mx-2 relative mt-6">
                       {/* Background Line */}
                      <div className="absolute top-0 left-0 w-full h-full bg-gray-200 rounded"></div>
                      {/* Progress Line */}
                      <div 
                        className={`absolute top-0 left-0 h-full bg-green-500 rounded transition-all duration-500 ${
                          isCompleted ? "w-full" : "w-0"
                        }`}
                      ></div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 步骤1: 上传文件 */}
        {currentStep === "upload" && (
          <div className="space-y-6">
            <FileUploader />
          </div>
        )}

        {/* 步骤2: 分析结果 */}
        {currentStep === "analyze" && (
          <div className="space-y-6">
            <ComplexityReport />
            {analysisState.report && (
              <button
                onClick={() => setCurrentStep("config")}
                className="w-full px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors"
              >
                继续配置
              </button>
            )}
          </div>
        )}

        {/* 步骤3: 配置 */}
        {currentStep === "config" && (
          <div className="space-y-6">
            <ComplexityReport />
            <TranslationConfig />
            <button
              onClick={handleStartTranslation}
              disabled={!uploadState.taskId || translationState.isTranslating}
              className="w-full px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
            >
              {translationState.isTranslating ? "翻译中..." : "开始翻译"}
            </button>
          </div>
        )}

        {/* 步骤4: 翻译进度 */}
        {currentStep === "translate" && (
          <div className="space-y-6">
            <ProgressMonitor 
              onViewResults={() => {
                setAutoRedirectSeconds(null);
                setCurrentStep("result");
              }}
              onRestart={handleStartTranslation}
            />

            {/* 实时日志面板 */}
            <LiveLogPanel
              logs={logManager.logs}
              onClear={logManager.clearLogs}
              maxHeight="300px"
            />
            
            {(autoRedirectSeconds !== null || isStayOnPage) && (
              <TranslationCompletePrompt
                seconds={autoRedirectSeconds || 0}
                isAutoRedirecting={autoRedirectSeconds !== null}
                onViewResults={() => {
                   setAutoRedirectSeconds(null);
                   setCurrentStep("result");
                }}
                onStay={() => {
                  setAutoRedirectSeconds(null);
                  setIsStayOnPage(true);
                }}
              />
            )}
          </div>
        )}

        {/* 步骤5: 结果 */}
        {currentStep === "result" && (
          <div className="space-y-6">
            <ResultPreview />
            <button
              onClick={() => {
                useTranslationStore.getState().reset();
                setCurrentStep("upload");
              }}
              className="w-full px-6 py-3 bg-gray-600 text-white rounded-lg font-semibold hover:bg-gray-700 transition-colors"
            >
              开始新翻译
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
