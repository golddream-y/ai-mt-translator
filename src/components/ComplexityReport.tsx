/**
 * 复杂度报告组件
 * 显示 PDF 分析结果，使用颜色编码区分简单和复杂页面
 */

"use client";

import { useTranslationStore } from "@/store/useTranslationStore";
import { ParseMode } from "@/types/pdf";

export function ComplexityReport() {
  const { analysisState } = useTranslationStore();

  if (!analysisState.report) {
    return null;
  }

  const { report } = analysisState;
  const { pageComplexity, recommendation, statistics } = report;

  const getComplexityColor = (complexity: "simple" | "complex") => {
    return complexity === "simple"
      ? "bg-green-100 text-green-800 border-green-300"
      : "bg-orange-100 text-orange-800 border-orange-300";
  };

  const getModeLabel = (mode: ParseMode) => {
    const labels: Record<ParseMode, string> = {
      [ParseMode.AUTO]: "自动模式",
      [ParseMode.FAST]: "快速模式",
      [ParseMode.PRECISION]: "精确模式",
    };
    return labels[mode] || mode;
  };

  return (
    <div className="w-full space-y-4">
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold mb-4">复杂度分析报告</h3>

        {/* 统计信息 */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="text-center p-4 bg-gray-50 rounded-lg">
            <div className="text-2xl font-bold text-gray-900">
              {report.totalPages}
            </div>
            <div className="text-sm text-gray-600">总页数</div>
          </div>
          <div className="text-center p-4 bg-green-50 rounded-lg">
            <div className="text-2xl font-bold text-green-700">
              {statistics.simplePages}
            </div>
            <div className="text-sm text-green-600">简单页面</div>
          </div>
          <div className="text-center p-4 bg-orange-50 rounded-lg">
            <div className="text-2xl font-bold text-orange-700">
              {statistics.complexPages}
            </div>
            <div className="text-sm text-orange-600">复杂页面</div>
          </div>
        </div>

        {/* 推荐模式 */}
        <div className="mb-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-blue-900">推荐解析模式</p>
              <p className="text-lg font-semibold text-blue-700 mt-1">
                {getModeLabel(recommendation)}
              </p>
            </div>
          </div>
        </div>

        {/* 页面复杂度列表 */}
        {pageComplexity.length > 0 && (
          <div>
            <h4 className="text-sm font-semibold mb-3">页面详情（前 {report.analyzedPages} 页）</h4>
            <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2 max-h-64 overflow-y-auto pr-2">
              {pageComplexity.map((page) => (
                <div
                  key={page.pageNumber}
                  title={
                    page.complexity === "simple"
                      ? "简单页面"
                      : `复杂原因: ${page.reasons.join(", ")}`
                  }
                  className={`
                    aspect-square flex flex-col items-center justify-center rounded-lg border text-sm font-medium transition-all hover:shadow-md cursor-default
                    ${
                      page.complexity === "simple"
                        ? "bg-green-50 text-green-700 border-green-200 hover:bg-green-100"
                        : "bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100"
                    }
                  `}
                >
                  <span>{page.pageNumber}</span>
                </div>
              ))}
            </div>
            <div className="mt-2 text-xs text-gray-500 flex items-center gap-4">
              <div className="flex items-center gap-1">
                <div className="w-3 h-3 bg-green-50 border border-green-200 rounded"></div>
                <span>简单页面</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="w-3 h-3 bg-orange-50 border border-orange-200 rounded"></div>
                <span>复杂页面 (鼠标悬停查看原因)</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
