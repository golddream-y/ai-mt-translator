/**
 * 结果预览组件
 * 支持 Markdown 渲染、滚动浏览和下载功能
 * 支持两种预览模式：简单预览和 PDF 对照预览
 */

"use client";

import { useState } from "react";
import { useTranslationStore } from "@/store/useTranslationStore";
import ReactMarkdown from "react-markdown";
import { 
  Clock, 
  File, 
  Layers, 
  CheckCircle, 
  XCircle, 
  AlertCircle,
  FileText,
  Columns,
  RefreshCw,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { PDFComparisonView } from "./PDFComparisonView";
import { RetryFailedChunks } from "./RetryFailedChunks";

type PreviewMode = "simple" | "comparison";

export function ResultPreview() {
  const { resultState, uploadState, analysisState } = useTranslationStore();
  const [previewMode, setPreviewMode] = useState<PreviewMode>("simple");

  if (!resultState.markdown && !resultState.html && !resultState.zipPath) {
    return null;
  }

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}分 ${secs}秒`;
  };

  const handleDownload = (format: "markdown" | "html" | "txt" | "zip") => {
    if (format === "zip" && resultState.zipPath) {
      // zipPath 已经是完整的 API 路径，如 /api/output/taskId/result.zip
      window.open(resultState.zipPath, "_blank");
      return;
    }

    let content = "";
    let filename = "";
    let mimeType = "";

    switch (format) {
      case "markdown":
        content = resultState.markdown || "";
        filename = "translation.md";
        mimeType = "text/markdown";
        break;
      case "html":
        content = resultState.html || "";
        filename = "translation.html";
        mimeType = "text/html";
        break;
      case "txt":
        content = resultState.plainText || "";
        filename = "translation.txt";
        mimeType = "text/plain";
        break;
      default:
        return;
    }

    if (!content) return;

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full bg-white rounded-lg shadow">
      {/* 头部：下载按钮和预览模式切换 */}
      <div className="border-b border-gray-200 p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h3 className="text-lg font-semibold">翻译结果</h3>
          
          {/* 预览模式切换 - Markdown 模式下禁用对照预览 */}
          <div className="flex gap-1 bg-gray-100 p-1 rounded-lg">
            <button
              onClick={() => setPreviewMode("simple")}
              className={`flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded transition-colors ${
                previewMode === "simple"
                  ? "bg-white text-blue-600 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <FileText size={16} />
              简单预览
            </button>
            {analysisState.fileType !== "markdown" && (
              <button
                onClick={() => setPreviewMode("comparison")}
                className={`flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded transition-colors ${
                  previewMode === "comparison"
                    ? "bg-white text-blue-600 shadow-sm"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <Columns size={16} />
                对照预览
              </button>
            )}
          </div>
        </div>
        
        <div className="flex gap-2">
          {resultState.markdown && (
            <button
              onClick={() => handleDownload("markdown")}
              className="px-4 py-2 text-sm font-medium text-blue-600 bg-blue-50 rounded-md hover:bg-blue-100 transition-colors"
            >
              下载 Markdown
            </button>
          )}
          {resultState.html && (
            <button
              onClick={() => handleDownload("html")}
              className="px-4 py-2 text-sm font-medium text-blue-600 bg-blue-50 rounded-md hover:bg-blue-100 transition-colors"
            >
              下载 HTML
            </button>
          )}
          {resultState.plainText && (
            <button
              onClick={() => handleDownload("txt")}
              className="px-4 py-2 text-sm font-medium text-blue-600 bg-blue-50 rounded-md hover:bg-blue-100 transition-colors"
            >
              下载 TXT
            </button>
          )}
          {resultState.zipPath && (
            <button
              onClick={() => handleDownload("zip")}
              className="px-4 py-2 text-sm font-medium text-green-600 bg-green-50 rounded-md hover:bg-green-100 transition-colors"
            >
              下载 ZIP 包
            </button>
          )}
        </div>
      </div>

      {/* 统计信息 */}
      {resultState.statistics && (
        <div className="border-b border-gray-200 p-6 bg-gray-50">
          <h4 className="text-sm font-semibold text-gray-700 mb-4 uppercase tracking-wide">翻译任务统计</h4>
          
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {/* 耗时 */}
            <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col items-center justify-center space-y-2 hover:shadow-md transition-shadow">
              <div className="p-2 bg-blue-50 text-blue-600 rounded-full">
                <Clock size={20} />
              </div>
              <div className="text-xl font-bold text-gray-900">
                {formatDuration(resultState.statistics.duration)}
              </div>
              <div className="text-xs text-gray-500 font-medium">总耗时</div>
            </div>

            {/* 总页数 */}
            <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col items-center justify-center space-y-2 hover:shadow-md transition-shadow">
              <div className="p-2 bg-purple-50 text-purple-600 rounded-full">
                <File size={20} />
              </div>
              <div className="text-xl font-bold text-gray-900">
                {resultState.statistics.totalPages}
              </div>
              <div className="text-xs text-gray-500 font-medium">总页数</div>
            </div>

            {/* 总块数 */}
            <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col items-center justify-center space-y-2 hover:shadow-md transition-shadow">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-full">
                <Layers size={20} />
              </div>
              <div className="text-xl font-bold text-gray-900">
                {resultState.statistics.totalChunks}
              </div>
              <div className="text-xs text-gray-500 font-medium">总文本块</div>
            </div>

            {/* 成功 */}
            <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col items-center justify-center space-y-2 hover:shadow-md transition-shadow">
              <div className="p-2 bg-green-50 text-green-600 rounded-full">
                <CheckCircle size={20} />
              </div>
              <div className="text-xl font-bold text-green-600">
                {resultState.statistics.successfulChunks}
              </div>
              <div className="text-xs text-gray-500 font-medium">翻译成功</div>
            </div>

            {/* 失败 (仅在有失败时高亮显示) */}
            {resultState.statistics.failedChunks > 0 ? (
              <Dialog>
                <DialogTrigger asChild>
                  <div className="cursor-pointer bg-white p-4 rounded-xl shadow-sm border border-red-200 bg-red-50/30 flex flex-col items-center justify-center space-y-2 hover:shadow-md hover:bg-red-50 transition-all group">
                    <div className="p-2 rounded-full bg-red-100 text-red-600 group-hover:bg-red-200 transition-colors">
                      <XCircle size={20} />
                    </div>
                    <div className="text-xl font-bold text-red-600 underline decoration-dotted underline-offset-4">
                      {resultState.statistics.failedChunks}
                    </div>
                    <div className="text-xs text-red-600/80 font-medium flex flex-col items-center gap-1.5 w-full">
                      <span>翻译失败</span>
                      <span className="text-[10px] bg-red-100 text-red-700 px-2 py-0.5 rounded-full group-hover:bg-red-200 transition-colors whitespace-nowrap opacity-90 scale-95 origin-center">
                        查看原因
                      </span>
                    </div>
                  </div>
                </DialogTrigger>
                <DialogContent className="max-w-3xl max-h-[80vh] flex flex-col">
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-red-600">
                      <AlertCircle className="h-5 w-5" />
                      翻译失败详情
                    </DialogTitle>
                    <DialogDescription>
                      共发现 {resultState.statistics.failedChunks} 个翻译错误
                    </DialogDescription>
                  </DialogHeader>
                  
                  <div className="flex-1 overflow-y-auto mt-4 space-y-4">
                    {/* 重试组件 */}
                    {resultState.failedChunksDetails && resultState.failedChunksDetails.length > 0 && (
                      <RetryFailedChunks
                        failedChunks={resultState.failedChunksDetails}
                        onRetryComplete={(results) => {
                          const successCount = results.filter(r => r.status === 'success').length;
                          if (successCount > 0) {
                            // 重试成功后，用户可以刷新页面查看更新
                            console.log(`重试成功 ${successCount} 个块`);
                          }
                        }}
                      />
                    )}

                    {/* 失败详情列表 */}
                    {resultState.failedChunksDetails && resultState.failedChunksDetails.length > 0 ? (
                      <div className="space-y-3">
                        <h4 className="text-sm font-medium text-slate-700 px-1">失败块详情</h4>
                        {resultState.failedChunksDetails.map((fail, index) => (
                          <div key={index} className="bg-red-50 border border-red-100 rounded-lg p-4 text-sm hover:bg-red-50/80 transition-colors">
                            <div className="flex items-center justify-between mb-2">
                              <div className="flex items-center gap-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span>
                                <span className="font-semibold text-red-900">
                                  {fail.chunkId}
                                </span>
                                {fail.pageNumber && (
                                  <span className="text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded">
                                    第 {fail.pageNumber} 页
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="bg-white p-3 rounded border border-red-100 text-red-600 font-mono text-xs break-all whitespace-pre-wrap leading-relaxed">
                              {fail.error}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-12 text-gray-500 bg-gray-50 rounded-lg border border-dashed">
                        暂无详细错误日志
                      </div>
                    )}
                  </div>
                </DialogContent>
              </Dialog>
            ) : (
              <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col items-center justify-center space-y-2 hover:shadow-md transition-shadow">
                <div className="p-2 rounded-full bg-gray-100 text-gray-400">
                  <XCircle size={20} />
                </div>
                <div className="text-xl font-bold text-gray-400">
                  0
                </div>
                <div className="text-xs text-gray-500 font-medium">翻译失败</div>
              </div>
            )}

            {/* 跳过 (仅在有跳过时高亮显示) */}
            <div className={`bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col items-center justify-center space-y-2 hover:shadow-md transition-shadow ${resultState.statistics.skippedChunks > 0 ? 'border-amber-200 bg-amber-50/30' : ''}`}>
              <div className={`p-2 rounded-full ${resultState.statistics.skippedChunks > 0 ? 'bg-amber-100 text-amber-600' : 'bg-gray-100 text-gray-400'}`}>
                <AlertCircle size={20} />
              </div>
              <div className={`text-xl font-bold ${resultState.statistics.skippedChunks > 0 ? 'text-amber-600' : 'text-gray-400'}`}>
                {resultState.statistics.skippedChunks}
              </div>
              <div className={`text-xs font-medium ${resultState.statistics.skippedChunks > 0 ? 'text-amber-500' : 'text-gray-400'}`}>已跳过</div>
            </div>
          </div>
        </div>
      )}

      {/* 本次使用的术语表 */}
      {resultState.terminology && resultState.terminology.length > 0 && (
        <div className="border-b border-gray-200 p-6 bg-slate-50">
          <h4 className="text-sm font-semibold text-gray-700 mb-3 uppercase tracking-wide flex items-center gap-2">
            <FileText size={16} className="text-slate-500" />
            本次使用的术语表
          </h4>
          <p className="text-xs text-gray-500 mb-3">
            以下术语在翻译中被优先采用；若发现译法有误，可留作下次改进或使用「自定义术语」覆盖（规划中）。
          </p>
          <div className="max-h-[280px] overflow-y-auto rounded-lg border border-gray-200 bg-white">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-gray-100 border-b border-gray-200">
                <tr>
                  <th className="text-left py-2 px-3 font-medium text-gray-600">源语</th>
                  <th className="text-left py-2 px-3 font-medium text-gray-600">译语</th>
                </tr>
              </thead>
              <tbody>
                {resultState.terminology.map((entry, i) => (
                  <tr key={i} className="border-b border-gray-100 last:border-0 hover:bg-gray-50">
                    <td className="py-2 px-3 text-gray-900">{entry.source}</td>
                    <td className="py-2 px-3 text-gray-700">{entry.target}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 内容展示区域 - 根据预览模式切换 */}
      {previewMode === "simple" ? (
        <>
          {/* Markdown 预览 */}
          {resultState.markdown && (
            <div className="p-6 max-h-[600px] overflow-y-auto">
              <div className="prose prose-sm max-w-none">
                <ReactMarkdown
                  components={{
                    // 自定义图片组件，修复图片路径
                    img: ({ node, ...props }) => {
                      let src = props.src || '';
                      // 将相对路径转换为 API 路径
                      if (typeof src === 'string' && src.startsWith('./images/') && uploadState.taskId) {
                        src = `/api/output/${uploadState.taskId}/${src.slice(2)}`;
                      }
                      return <img {...props} src={src} alt={props.alt || ''} />;
                    },
                  }}
                >
                  {resultState.markdown}
                </ReactMarkdown>
              </div>
            </div>
          )}

          {!resultState.markdown && (
            <div className="p-6 text-center text-gray-500">
              暂无预览内容
            </div>
          )}
        </>
      ) : (
        <>
          {/* PDF 对照预览 - 仅 PDF 模式可用 */}
          {analysisState.fileType === "markdown" ? (
            <div className="p-6 text-center text-gray-500">
              <AlertCircle size={48} className="mx-auto mb-4 text-gray-400" />
              <p className="text-lg font-medium mb-2">对照预览仅支持 PDF 文件</p>
              <p className="text-sm">Markdown 文件请使用“简单预览”模式查看翻译结果</p>
            </div>
          ) : uploadState.taskId ? (
            <PDFComparisonView
              pdfUrl={`/api/output/${uploadState.taskId}/original.pdf`}
              markdownContent={resultState.markdown || ''}
            />
          ) : (
            <div className="p-6 text-center text-gray-500">
              无法加载 PDF 对照预览：任务 ID 不存在
            </div>
          )}
        </>
      )}
    </div>
  );
}
