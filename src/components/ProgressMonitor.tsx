/**
 * 进度监控组件
 * 实时显示翻译进度、当前页面、ETA 和解析模式
 * 支持任务取消、失败追踪和重试建议
 */

"use client";

import { useState } from "react";
import { useTranslationStore } from "@/store/useTranslationStore";
import { cn } from "@/lib/utils";
import { 
  AlertCircle, 
  CheckCircle2, 
  ChevronDown, 
  ChevronUp, 
  Clock, 
  FileText, 
  Loader2, 
  XCircle, 
  Zap,
  RefreshCw,
  AlertTriangle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

export interface ProgressMonitorProps {
  onViewResults?: () => void;
  /** 取消后点击「重新开始翻译」时调用 */
  onRestart?: () => void;
}

export function ProgressMonitor({ onViewResults, onRestart }: ProgressMonitorProps) {
  const { translationState, cancelTranslation, resultState } = useTranslationStore();
  const [isFailedExpanded, setIsFailedExpanded] = useState(false);
  const [isLivePreviewExpanded, setIsLivePreviewExpanded] = useState(false);

  // 翻译中、有进度、或已取消（有 error 且为取消）时都显示
  const isCancelled = translationState.error === "任务已取消";
  const shouldShow =
    translationState.isTranslating ||
    translationState.progress ||
    isCancelled;

  if (!shouldShow) {
    return null;
  }

  const { progress, error } = translationState;

  const formatTime = (seconds: number) => {
    if (seconds < 60) {
      return `${seconds} 秒`;
    }
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes} 分 ${remainingSeconds} 秒`;
  };

  // 判断当前阶段
  // 准备阶段：没有进度数据，或者有进度但还没开始实际翻译（completedChunks=0 且 processingChunks 为空）
  const hasRealProgress = progress && (
    progress.completedChunks > 0 || 
    progress.failedChunks > 0 || 
    (progress.processingChunks && progress.processingChunks.length > 0)
  );
  const isPreparingPhase = !progress || !hasRealProgress;
  const isTranslatingPhase = hasRealProgress;
  const statusMessage = progress?.status || "正在启动翻译任务...";
  
  // 计算统计数据
  const successCount = progress?.completedChunks || 0;
  const failedCount = progress?.failedChunks || 0;
  const totalCount = progress?.totalChunks || 0;
  const processingCount = progress?.processingChunks?.length || 0;
  const pendingCount = Math.max(0, totalCount - successCount - failedCount - processingCount);
  
  // 计算真实进度百分比
  const realPercentage = totalCount > 0 
    ? Math.round(((successCount + failedCount) / totalCount) * 100) 
    : 0;

  return (
    <div className="w-full bg-white rounded-xl shadow-sm border overflow-hidden">
      {/* 标题栏 */}
      <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-slate-50 to-white border-b">
        <div className="flex items-center gap-3">
          <div className={cn(
            "p-2 rounded-lg",
            failedCount > 0 ? "bg-amber-100" : "bg-blue-100"
          )}>
            {failedCount > 0 ? (
              <AlertTriangle className="w-5 h-5 text-amber-600" />
            ) : (
              <Zap className="w-5 h-5 text-blue-600" />
            )}
          </div>
          <div>
            <h3 className="text-lg font-semibold text-slate-800">翻译进度</h3>
            {isTranslatingPhase && (
              <p className="text-xs text-slate-500 mt-0.5">
                {successCount > 0 ? `已完成 ${successCount} 个文本块` : "正在处理..."}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isCancelled && onRestart && (
            <Button
              size="sm"
              onClick={onRestart}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              <RefreshCw className="w-4 h-4 mr-1.5" />
              重新开始翻译
            </Button>
          )}
          {translationState.isTranslating && (
            <Button
              variant="outline"
              size="sm"
              onClick={cancelTranslation}
              className="text-red-600 border-red-200 hover:bg-red-50 hover:border-red-300"
            >
              <XCircle className="w-4 h-4 mr-1.5" />
              取消任务
            </Button>
          )}
        </div>
      </div>

      <div className="p-6">
        {error && (
          <div className={cn(
            "mb-4 p-4 rounded-lg border",
            isCancelled ? "bg-amber-50 border-amber-200" : "bg-red-50 border-red-200"
          )}>
            <div className="flex items-start gap-3">
              <AlertCircle className={cn("w-5 h-5 flex-shrink-0 mt-0.5", isCancelled ? "text-amber-500" : "text-red-500")} />
              <div className="flex-1">
                <p className={cn("text-sm font-medium", isCancelled ? "text-amber-800" : "text-red-800")}>
                  {isCancelled ? "任务已取消" : "翻译出错"}
                </p>
                <p className={cn("text-sm mt-1", isCancelled ? "text-amber-700" : "text-red-700")}>{error}</p>
                {isCancelled && progress && (
                  <p className="text-xs text-amber-600 mt-2">
                    已完成 {progress.completedChunks + progress.failedChunks} / {progress.totalChunks} 个文本块，可修改配置后重新开始。
                  </p>
                )}
              </div>
            </div>
            {/* 如果有部分结果，显示查看按钮 */}
            {!isCancelled && (resultState.markdown || resultState.zipPath) && onViewResults && (
              <div className="mt-3 pt-3 border-t border-red-200 flex items-center justify-between">
                <p className="text-xs text-red-600">
                  已完成 {successCount} 个文本块的翻译，可以查看部分结果
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={onViewResults}
                  className="text-blue-600 border-blue-200 hover:bg-blue-50"
                >
                  查看已完成的结果
                </Button>
              </div>
            )}
          </div>
        )}

        {/* 阶段1: 准备阶段 */}
        {isPreparingPhase && translationState.isTranslating && (
          <div className="space-y-4">
            <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden relative">
              <div className="absolute h-full w-1/3 bg-gradient-to-r from-blue-400 via-blue-600 to-blue-400 rounded-full animate-slide-lr" />
            </div>
            
            <div className="flex items-center justify-center py-4">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600 mr-3" />
              <span className="text-sm text-slate-700 font-medium">{statusMessage}</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <StatCard
                icon={<FileText className="w-4 h-4" />}
                label="当前阶段"
                value="准备中"
                variant="default"
              />
              <StatCard
                icon={<Zap className="w-4 h-4" />}
                label={progress?.totalChunks ? "待翻译块数" : "解析模式"}
                value={progress?.totalChunks ? `${progress.totalChunks} 块` : (progress?.currentMode === "precision" ? "精确模式" : "快速模式")}
                variant="default"
              />
            </div>

            <style jsx>{`
              @keyframes slide-lr {
                0% { left: -33%; }
                100% { left: 100%; }
              }
              .animate-slide-lr {
                animation: slide-lr 1.5s ease-in-out infinite;
              }
            `}</style>
          </div>
        )}

        {/* 阶段2: 翻译阶段 */}
        {isTranslatingPhase && (
          <div className="space-y-5">
            {/* 状态消息 */}
            {(progress as any).status && successCount === 0 && failedCount === 0 && (
              <div className="flex items-center justify-center py-2 text-sm text-slate-600">
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
                {(progress as any).status}
              </div>
            )}

            {/* 主进度条 */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-slate-700">整体进度</span>
                <span className="text-sm font-mono text-slate-600">
                  {successCount + failedCount} / {totalCount} 块 ({realPercentage}%)
                </span>
              </div>
              
              {/* 分段进度条 */}
              <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden flex">
                {/* 成功部分 */}
                <div
                  className="bg-emerald-500 h-full transition-all duration-500 ease-out"
                  style={{ width: `${totalCount > 0 ? (successCount / totalCount) * 100 : 0}%` }}
                />
                {/* 失败部分 */}
                <div
                  className="bg-red-500 h-full transition-all duration-500 ease-out"
                  style={{ width: `${totalCount > 0 ? (failedCount / totalCount) * 100 : 0}%` }}
                />
                {/* 处理中部分 */}
                <div
                  className="bg-blue-400 h-full transition-all duration-300 animate-pulse"
                  style={{ width: `${totalCount > 0 ? (processingCount / totalCount) * 100 : 0}%` }}
                />
              </div>

              {/* 图例 */}
              <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span>成功 {successCount}</span>
                </div>
                {failedCount > 0 && (
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-red-500" />
                    <span>失败 {failedCount}</span>
                  </div>
                )}
                {processingCount > 0 && (
                  <div className="flex items-center gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-blue-400 animate-pulse" />
                    <span>处理中 {processingCount}</span>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-slate-200" />
                  <span>待处理 {pendingCount}</span>
                </div>
              </div>
            </div>

            {/* 统计卡片 */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard
                icon={<FileText className="w-4 h-4" />}
                label="当前页面"
                value={progress.currentPage > 0 ? `第 ${progress.currentPage} 页` : "-"}
                variant="default"
              />
              <StatCard
                icon={<Clock className="w-4 h-4" />}
                label="时间"
                value={
                  <div className="flex flex-col text-xs">
                    <span>已用 {formatTime(progress.elapsedTime || 0)}</span>
                    <span className="text-gray-400">剩余 {progress.eta > 0 ? formatTime(progress.eta) : "计算中"}</span>
                  </div>
                }
                variant="default"
              />
              <StatCard
                icon={<Zap className="w-4 h-4" />}
                label="解析模式"
                value={progress.currentMode === "fast" ? "快速模式" : "精确模式"}
                variant="default"
              />
              <StatCard
                icon={failedCount > 0 ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                label="状态"
                value={
                  failedCount > 0 
                    ? `${failedCount} 个失败` 
                    : successCount === 0 
                      ? "等待翻译..." 
                      : realPercentage === 100 
                        ? "即将完成..." 
                        : "翻译中..."
                }
                variant={failedCount > 0 ? "warning" : "success"}
              />
            </div>

            {/* 实时翻译预览（默认折叠） */}
            {translationState.liveChunks && translationState.liveChunks.length > 0 && (
              <Collapsible open={isLivePreviewExpanded} onOpenChange={setIsLivePreviewExpanded}>
                <CollapsibleTrigger asChild>
                  <button className="w-full flex items-center justify-between p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors group">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-slate-500" />
                      <span className="text-sm font-medium text-slate-800">
                        实时翻译预览（{translationState.liveChunks.length} 块）
                      </span>
                    </div>
                    {isLivePreviewExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-500" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-500" />
                    )}
                  </button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className="mt-2 border border-slate-200 rounded-lg overflow-hidden bg-white">
                    <div className="max-h-60 overflow-y-auto p-2">
                      {translationState.liveChunks.map((entry, index) => (
                        <div
                          key={entry.chunkId}
                          className={cn(
                            "p-3 rounded-md text-sm",
                            index !== translationState.liveChunks.length - 1 && "mb-2 border-b border-slate-100"
                          )}
                        >
                          <div className="flex items-center gap-2 mb-1.5 text-slate-500 text-xs">
                            <span className="font-mono">{entry.chunkId}</span>
                            {entry.pageNumber != null && (
                              <span className="bg-slate-100 px-1.5 py-0.5 rounded">第 {entry.pageNumber} 页</span>
                            )}
                          </div>
                          <p className="text-slate-800 whitespace-pre-wrap break-words">{entry.translatedText}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </CollapsibleContent>
              </Collapsible>
            )}

            {/* 失败详情折叠面板 */}
            {progress.failedChunksList && progress.failedChunksList.length > 0 && (
              <Collapsible open={isFailedExpanded} onOpenChange={setIsFailedExpanded}>
                <CollapsibleTrigger asChild>
                  <button className="w-full flex items-center justify-between p-3 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors group">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-red-500" />
                      <span className="text-sm font-medium text-red-800">
                        {progress.failedChunksList.length} 个文本块翻译失败
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-red-600">点击查看详情</span>
                      {isFailedExpanded ? (
                        <ChevronUp className="w-4 h-4 text-red-500" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-red-500" />
                      )}
                    </div>
                  </button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className="mt-2 border border-red-200 rounded-lg overflow-hidden">
                    <div className="max-h-60 overflow-y-auto">
                      {progress.failedChunksList.map((fail, index) => (
                        <div 
                          key={fail.chunkId} 
                          className={cn(
                            "flex items-start gap-3 p-3 text-sm",
                            index !== progress.failedChunksList.length - 1 && "border-b border-red-100"
                          )}
                        >
                          <div className="flex items-center justify-center w-6 h-6 rounded-full bg-red-100 text-red-600 text-xs font-medium flex-shrink-0">
                            {index + 1}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="font-medium text-slate-700">
                                块 {fail.chunkId}
                              </span>
                              {fail.pageNumber && (
                                <span className="text-xs text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                  第 {fail.pageNumber} 页
                                </span>
                              )}
                            </div>
                            <p className="text-red-600 text-xs break-all">{fail.error}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="p-3 bg-amber-50 border-t border-red-200">
                      <div className="flex items-start gap-2">
                        <RefreshCw className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                        <div className="text-xs text-amber-800">
                          <p className="font-medium mb-1">建议操作：</p>
                          <ul className="list-disc list-inside space-y-0.5 text-amber-700">
                            <li>检查网络连接是否稳定</li>
                            <li>降低并发数（当前配置可能过高）</li>
                            <li>翻译完成后可查看失败详情并选择重试</li>
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>
                </CollapsibleContent>
              </Collapsible>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// 统计卡片组件
interface StatCardProps {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  variant?: "default" | "success" | "warning" | "danger";
}

function StatCard({ icon, label, value, variant = "default" }: StatCardProps) {
  const variants = {
    default: "bg-slate-50 text-slate-600",
    success: "bg-emerald-50 text-emerald-600",
    warning: "bg-amber-50 text-amber-600",
    danger: "bg-red-50 text-red-600",
  };

  const textVariants = {
    default: "text-slate-900",
    success: "text-emerald-700",
    warning: "text-amber-700",
    danger: "text-red-700",
  };

  return (
    <div className={cn("p-3 rounded-lg", variants[variant])}>
      <div className="flex items-center gap-1.5 mb-1">
        {icon}
        <span className="text-xs">{label}</span>
      </div>
      <div className={cn("text-base font-semibold", textVariants[variant])}>
        {value}
      </div>
    </div>
  );
}
