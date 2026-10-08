/**
 * 重试失败块组件
 * 允许用户重试翻译失败的文本块
 */

"use client";

import { useState, useRef } from "react";
import { useTranslationStore } from "@/store/useTranslationStore";
import { Button } from "@/components/ui/button";
import { RefreshCw, Loader2, CheckCircle2, XCircle, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface RetryFailedChunksProps {
  failedChunks: {
    chunkId: string;
    pageNumber?: number;
    error: string;
    originalText?: string;
  }[];
  onRetryComplete?: (results: RetryResult[]) => void;
}

interface RetryResult {
  chunkId: string;
  pageNumber?: number;
  status: "success" | "failed" | "skipped";
  translatedText?: string;
  error?: string;
}

export function RetryFailedChunks({ failedChunks, onRetryComplete }: RetryFailedChunksProps) {
  const { uploadState, configState } = useTranslationStore();
  const retryAbortRef = useRef<AbortController | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [retryProgress, setRetryProgress] = useState<{
    completed: number;
    total: number;
    currentChunk?: string;
  } | null>(null);
  const [retryResults, setRetryResults] = useState<RetryResult[] | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);

  // 过滤出有原始文本的块（可以重试的）
  const retryableChunks = failedChunks.filter((c) => c.originalText);

  const handleRetry = async () => {
    if (retryableChunks.length === 0) {
      setRetryError("没有可重试的块（缺少原始文本）");
      return;
    }

    setIsRetrying(true);
    setRetryError(null);
    setRetryResults(null);
    setRetryProgress({ completed: 0, total: retryableChunks.length });
    retryAbortRef.current = new AbortController();

    try {
      const response = await fetch("/api/translate/retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: retryAbortRef.current.signal,
        body: JSON.stringify({
          taskId: uploadState.taskId,
          failedChunks: retryableChunks.map((c) => ({
            chunkId: c.chunkId,
            pageNumber: c.pageNumber,
            originalText: c.originalText,
          })),
          config: {
            sourceLanguage: configState.sourceLanguage,
            targetLanguage: configState.targetLanguage,
            domainContext: configState.domainContext,
            concurrency: Math.min(configState.concurrency, 3), // 重试时降低并发
            rateLimit: Math.max(configState.rateLimit, 5), // 重试时降低速率
          },
        }),
      });

      if (!response.ok) {
        throw new Error("重试请求失败");
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("无法读取响应流");

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const event = JSON.parse(line.slice(6));
              
              if (event.type === "progress") {
                const done = event.data.completedChunks + event.data.failedChunks + (event.data.skippedChunks ?? 0);
                setRetryProgress({
                  completed: done,
                  total: event.data.totalChunks,
                  currentChunk: event.data.processingChunks?.[0],
                });
              } else if (event.type === "retry-complete") {
                setRetryResults(event.data.retryResults);
                onRetryComplete?.(event.data.retryResults);
              } else if (event.type === "error") {
                setRetryError(event.data.message);
              }
            } catch (e) {
              console.error("解析重试事件失败:", e);
            }
          }
        }
      }
    } catch (error: any) {
      const isAbort = error?.name === "AbortError";
      setRetryError(isAbort ? "已取消重试" : error.message || "重试失败");
    } finally {
      retryAbortRef.current = null;
      setIsRetrying(false);
      setRetryProgress(null);
    }
  };

  const handleCancelRetry = () => {
    retryAbortRef.current?.abort();
  };

  if (retryableChunks.length === 0) {
    return (
      <div className="p-4 bg-gray-50 rounded-lg text-sm text-gray-600">
        <AlertCircle className="w-4 h-4 inline mr-2" />
        失败的块缺少原始文本，无法重试。请重新翻译整个文档。
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 重试按钮和状态 */}
      <div className="flex items-center justify-between p-4 bg-amber-50 border border-amber-200 rounded-lg">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-amber-100 rounded-lg">
            <RefreshCw className={cn("w-5 h-5 text-amber-600", isRetrying && "animate-spin")} />
          </div>
          <div>
            <p className="font-medium text-amber-800">
              {retryableChunks.length} 个块可重试
            </p>
            <p className="text-sm text-amber-600">
              点击重试按钮重新翻译失败的文本块
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={handleRetry}
            disabled={isRetrying}
            className="bg-amber-600 hover:bg-amber-700"
          >
            {isRetrying ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                重试中...
              </>
            ) : (
              <>
                <RefreshCw className="w-4 h-4 mr-2" />
                重试失败块
              </>
            )}
          </Button>
          {isRetrying && (
            <Button variant="outline" onClick={handleCancelRetry} className="border-amber-300 text-amber-700">
              取消
            </Button>
          )}
        </div>
      </div>

      {/* 重试进度 */}
      {retryProgress && (
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-blue-800">重试进度</span>
            <span className="flex items-center gap-2">
              <span className="text-sm text-blue-600">
                {retryProgress.completed} / {retryProgress.total}
              </span>
              <Button variant="ghost" size="sm" onClick={handleCancelRetry} className="text-blue-700 h-7">
                取消
              </Button>
            </span>
          </div>
          <div className="w-full bg-blue-200 rounded-full h-2">
            <div
              className="bg-blue-600 h-2 rounded-full transition-all duration-300"
              style={{
                width: `${(retryProgress.completed / retryProgress.total) * 100}%`,
              }}
            />
          </div>
          {retryProgress.currentChunk && (
            <p className="mt-2 text-xs text-blue-600">
              正在处理: {retryProgress.currentChunk}
            </p>
          )}
        </div>
      )}

      {/* 重试结果 */}
      {retryResults && (
        <div className="border rounded-lg overflow-hidden">
          <div className="p-3 bg-slate-50 border-b">
            <h4 className="font-medium text-slate-800">重试结果</h4>
          </div>
          <div className="divide-y max-h-60 overflow-y-auto">
            {retryResults.map((result) => (
              <div
                key={result.chunkId}
                className={cn(
                  "p-3 flex items-center gap-3",
                  result.status === "success" ? "bg-green-50" : "bg-red-50"
                )}
              >
                {result.status === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-green-600 flex-shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-700">
                      {result.chunkId}
                    </span>
                    {result.pageNumber && (
                      <span className="text-xs bg-slate-200 px-1.5 py-0.5 rounded">
                        第 {result.pageNumber} 页
                      </span>
                    )}
                  </div>
                  {result.status === "success" ? (
                    <p className="text-xs text-green-600 mt-0.5">翻译成功</p>
                  ) : (
                    <p className="text-xs text-red-600 mt-0.5 truncate">
                      {result.error}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
          {retryResults.some((r) => r.status === "success") && (
            <div className="p-3 bg-green-50 border-t text-sm text-green-700">
              <CheckCircle2 className="w-4 h-4 inline mr-2" />
              部分块重试成功！刷新页面查看更新后的翻译结果。
            </div>
          )}
        </div>
      )}

      {/* 错误信息 */}
      {retryError && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
          <div>
            <p className="font-medium text-red-800">重试失败</p>
            <p className="text-sm text-red-600 mt-1">{retryError}</p>
          </div>
        </div>
      )}
    </div>
  );
}
