/**
 * 图片翻译选择器组件
 * 支持三种模式：不翻译、手动选择、自动检测
 */

"use client";

import { useState } from "react";
import { Loader2, CheckCircle2, XCircle, ImageIcon, Sparkles } from "lucide-react";
import { useTranslationStore } from "@/store/useTranslationStore";

interface ImageSelectorProps {
  disabled?: boolean;
}

export function ImageTranslationSelector({ disabled = false }: ImageSelectorProps) {
  const { analysisState, configState, updateConfig, uploadState } = useTranslationStore();
  const [isDetecting, setIsDetecting] = useState(false);
  const [detectionResults, setDetectionResults] = useState<Record<string, boolean>>({});

  const images = analysisState.images || [];
  const mode = configState.imageTranslation?.mode || "manual";
  const selectedImages = configState.imageTranslation?.selectedImages || [];

  // 只在 Markdown 模式下显示
  if (analysisState.fileType !== "markdown" || images.length === 0) {
    return null;
  }

  // 处理模式切换
  const handleModeChange = (newMode: "disabled" | "manual" | "auto") => {
    updateConfig({
      imageTranslation: {
        ...configState.imageTranslation,
        enabled: newMode !== "disabled",
        mode: newMode,
        apiKey: configState.imageTranslation?.apiKey || "",
      },
    });
  };

  // 处理图片选择
  const handleImageToggle = (url: string) => {
    const newSelected = selectedImages.includes(url)
      ? selectedImages.filter(u => u !== url)
      : [...selectedImages, url];
    
    updateConfig({
      imageTranslation: {
        ...configState.imageTranslation,
        enabled: true,
        mode: "manual",
        selectedImages: newSelected,
        apiKey: configState.imageTranslation?.apiKey || "",
      },
    });
  };

  // 全选/取消全选
  const handleSelectAll = () => {
    const allUrls = images.map(img => img.url);
    updateConfig({
      imageTranslation: {
        ...configState.imageTranslation,
        enabled: true,
        mode: "manual",
        selectedImages: allUrls,
        apiKey: configState.imageTranslation?.apiKey || "",
      },
    });
  };

  const handleSelectNone = () => {
    updateConfig({
      imageTranslation: {
        ...configState.imageTranslation,
        enabled: true,
        mode: "manual",
        selectedImages: [],
        apiKey: configState.imageTranslation?.apiKey || "",
      },
    });
  };

  // 智能推荐
  const handleSmartRecommend = async () => {
    if (!uploadState.taskId) return;

    setIsDetecting(true);
    try {
      const response = await fetch("/api/detect-image-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId: uploadState.taskId,
          imageUrls: images.map(img => img.url),
        }),
      });

      const data = await response.json();
      
      if (data.success) {
        // 保存检测结果
        const results: Record<string, boolean> = {};
        data.results.forEach((r: any) => {
          results[r.url] = r.hasText;
        });
        setDetectionResults(results);

        // 自动选中有文字的图片
        const recommended = data.results
          .filter((r: any) => r.hasText)
          .map((r: any) => r.url);
        
        updateConfig({
          imageTranslation: {
            ...configState.imageTranslation,
            enabled: true,
            mode: "manual",
            selectedImages: recommended,
            apiKey: configState.imageTranslation?.apiKey || "",
          },
        });
      } else {
        alert("检测失败: " + data.error);
      }
    } catch (error) {
      console.error("智能推荐失败:", error);
      alert("智能推荐失败，请稍后重试");
    } finally {
      setIsDetecting(false);
    }
  };

  const selectedCount = selectedImages.length;

  return (
    <div className="pt-2 mt-2">
      <div className="space-y-4">
        {/* 模式选择 */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-3">
            <ImageIcon className="inline-block w-4 h-4 mr-2" />
            图片翻译模式
            <span className="text-gray-400 ml-2 font-normal">（检测到 {images.length} 张图片）</span>
          </label>
          
          <div className="grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => handleModeChange("disabled")}
              disabled={disabled}
              className={`p-3 rounded-lg border-2 transition text-left ${
                mode === "disabled"
                  ? "border-gray-400 bg-gray-50"
                  : "border-gray-200 hover:border-gray-300"
              } ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
            >
              <div className="font-medium text-sm">不翻译</div>
              <div className="text-xs text-gray-500 mt-1">保留原始图片</div>
            </button>

            <button
              type="button"
              onClick={() => handleModeChange("manual")}
              disabled={disabled}
              className={`p-3 rounded-lg border-2 transition text-left ${
                mode === "manual"
                  ? "border-blue-500 bg-blue-50"
                  : "border-gray-200 hover:border-gray-300"
              } ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
            >
              <div className="font-medium text-sm">手动选择（默认）</div>
              <div className="text-xs text-gray-500 mt-1">勾选要翻译的图片</div>
            </button>

            <button
              type="button"
              onClick={() => handleModeChange("auto")}
              disabled={disabled}
              className={`p-3 rounded-lg border-2 transition text-left ${
                mode === "auto"
                  ? "border-green-500 bg-green-50"
                  : "border-gray-200 hover:border-gray-300"
              } ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
            >
              <div className="font-medium text-sm flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                自动检测
              </div>
              <div className="text-xs text-gray-500 mt-1">AI 判断有无文字</div>
            </button>
          </div>
        </div>

        {/* 自动模式说明 */}
        {mode === "auto" && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm">
            <div className="font-medium text-green-800 mb-1">🤖 智能检测模式</div>
            <div className="text-green-700">
              翻译前会使用多模态模型自动检测每张图片是否包含文字内容。
              <br />
              只翻译有文字的图片，无文字图片自动跳过，节省成本。
            </div>
          </div>
        )}

        {/* 手动模式 - 图片选择器 */}
        {mode === "manual" && (
          <div className="space-y-3">
            {/* 操作栏 */}
            <div className="flex items-center justify-between bg-gray-50 p-3 rounded-lg">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  disabled={disabled}
                  className="text-sm text-blue-600 hover:text-blue-800 disabled:opacity-50"
                >
                  全选
                </button>
                <span className="text-gray-300">|</span>
                <button
                  type="button"
                  onClick={handleSelectNone}
                  disabled={disabled}
                  className="text-sm text-blue-600 hover:text-blue-800 disabled:opacity-50"
                >
                  全不选
                </button>
                <span className="text-gray-300">|</span>
                <button
                  type="button"
                  onClick={handleSmartRecommend}
                  disabled={disabled || isDetecting}
                  className="text-sm text-purple-600 hover:text-purple-800 disabled:opacity-50 flex items-center gap-1"
                >
                  {isDetecting ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      检测中...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3 h-3" />
                      智能推荐
                    </>
                  )}
                </button>
              </div>
              
              <div className="text-sm">
                <span className="font-medium text-blue-600">{selectedCount}</span>
                <span className="text-gray-500"> / {images.length} 张图片</span>
              </div>
            </div>

            {/* 图片网格 */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 max-h-96 overflow-y-auto p-2">
              {images.map((img, index) => {
                const isSelected = selectedImages.includes(img.url);
                const hasTextDetected = detectionResults[img.url];
                
                return (
                  <div
                    key={img.url}
                    className={`relative group cursor-pointer border-2 rounded-lg overflow-hidden transition ${
                      isSelected
                        ? "border-blue-500 shadow-md"
                        : "border-gray-200 hover:border-gray-300"
                    }`}
                    onClick={() => !disabled && handleImageToggle(img.url)}
                  >
                    {/* 图片 */}
                    <div className="aspect-square bg-gray-100 relative">
                      <img
                        src={img.url}
                        alt={img.alt || `图片 ${index + 1}`}
                        className="w-full h-full object-cover"
                        loading="lazy"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' fill='%23f1f5f9'/%3E%3Ctext x='50' y='50' font-family='Arial' font-size='12' fill='%2364748b' text-anchor='middle' dy='.3em'%3E无法加载%3C/text%3E%3C/svg%3E";
                        }}
                      />
                      
                      {/* 选中标记 */}
                      {isSelected && (
                        <div className="absolute top-1 right-1 bg-blue-500 text-white rounded-full p-1">
                          <CheckCircle2 className="w-4 h-4" />
                        </div>
                      )}

                      {/* 检测结果标记 */}
                      {hasTextDetected !== undefined && (
                        <div className={`absolute top-1 left-1 rounded-full p-1 text-white text-xs ${
                          hasTextDetected ? "bg-green-500" : "bg-gray-400"
                        }`}>
                          {hasTextDetected ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            <XCircle className="w-4 h-4" />
                          )}
                        </div>
                      )}
                    </div>

                    {/* 文件名 */}
                    <div className="p-2 bg-white text-xs text-gray-600 truncate">
                      {img.alt || img.filename || `图片 ${index + 1}`}
                    </div>
                  </div>
                );
              })}
            </div>

            {selectedCount === 0 && (
              <div className="text-center py-4 text-sm text-gray-500">
                请选择要翻译的图片，或点击"智能推荐"自动筛选
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
