/**
 * 翻译配置表单组件
 * 用于设置翻译参数：领域上下文、语言、模型、高级选项
 */

"use client";

import { useTranslationStore } from "@/store/useTranslationStore";
import { ParseMode } from "@/types/pdf";
import { useState, useEffect } from "react";
import { ImageTranslationSelector } from "@/components/ImageTranslationSelector";

// 服务端配置类型
interface ServerConfig {
  models: {
    translation: { name: string; label: string };
    vision: { name: string; label: string };
    agent?: { name: string; label: string };
  };
  defaults: {
    sourceLanguage: string;
    targetLanguage: string;
    domainContext: string;
  };
  chunking: {
    minSize: number;
    maxSize: number;
    overlap: number;
  };
  concurrency: {
    maxConcurrent: number;
  };
  imageTranslation?: {
    enabled: boolean;
    model: string;
    size: string;
    endpoint: string;
    hasApiKey: boolean;
  };
}

const DOMAIN_PRESETS = [
  { value: "社保政策", label: "社保政策" },
  { value: "法律法规", label: "法律法规" },
  { value: "技术文档", label: "技术文档" },
  { value: "医学文献", label: "医学文献" },
  { value: "金融财经", label: "金融财经" },
  { value: "学术论文", label: "学术论文" },
  { value: "通用", label: "通用" },
];

const LANGUAGE_PRESETS = [
  { value: "zh", label: "中文" },
  { value: "en", label: "英文" },
  { value: "ja", label: "日文" },
  { value: "ko", label: "韩文" },
  { value: "fr", label: "法文" },
  { value: "de", label: "德文" },
  { value: "es", label: "西班牙文" },
];

const PARSE_MODE_OPTIONS = [
  { value: ParseMode.AUTO, label: "自动模式（推荐）" },
  { value: ParseMode.FAST, label: "快速模式" },
  { value: ParseMode.PRECISION, label: "精确模式" },
];

const TERMINOLOGY_STRATEGY_OPTIONS: { value: "none" | "one-shot" | "wave"; label: string }[] = [
  { value: "none", label: "不使用" },
  { value: "one-shot", label: "一次性提取" },
  { value: "wave", label: "波次增量" },
];

export function TranslationConfig() {
  const { configState, updateConfig, uploadState, analysisState } = useTranslationStore();
  const [showCustomSourceLang, setShowCustomSourceLang] = useState(false);
  const [showCustomTargetLang, setShowCustomTargetLang] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showImageTransKeyInput, setShowImageTransKeyInput] = useState(false);
  const [serverConfig, setServerConfig] = useState<ServerConfig | null>(null);
  const [isGeneratingDomainSummary, setIsGeneratingDomainSummary] = useState(false);

  // 加载服务端配置
  useEffect(() => {
    fetch("/api/config")
      .then((res) => res.json())
      .then((data) => {
        setServerConfig(data);
        // 自动同步模型配置到 store（如果当前是 default）
        if (configState.translationModel === "default" || !configState.translationModel) {
          updateConfig({ translationModel: data.models.translation.name });
        }
        if (configState.visionModel === "default" || !configState.visionModel) {
          updateConfig({ visionModel: data.models.vision.name });
        }
        // 如果服务端配置了图片翻译，同步到 store
        if (data.imageTranslation && !configState.imageTranslation) {
          updateConfig({
            imageTranslation: {
              enabled: data.imageTranslation.enabled,
              mode: data.imageTranslation.mode || "disabled",
              apiKey: "", // API Key 不从服务端传到前端，保持空
              endpoint: data.imageTranslation.endpoint,
              model: data.imageTranslation.model,
              size: data.imageTranslation.size,
            },
          });
        }
      })
      .catch((err) => console.error("Failed to load server config:", err));
  }, []);

  // 获取语言名称辅助函数
  const getLangLabel = (code: string) => {
    if (code === "auto") return "自动检测";
    const preset = LANGUAGE_PRESETS.find(p => p.value === code);
    return preset ? preset.label : code;
  };

  const handleSourceLangChange = (value: string) => {
    if (value === "custom") {
      setShowCustomSourceLang(true);
    } else {
      setShowCustomSourceLang(false);
      updateConfig({ sourceLanguage: value });
    }
  };

  const handleTargetLangChange = (value: string) => {
    if (value === "custom") {
      setShowCustomTargetLang(true);
    } else {
      setShowCustomTargetLang(false);
      updateConfig({ targetLanguage: value });
    }
  };

  const isDisabled = uploadState.file === null;

  // 生成领域摘要
  const handleGenerateDomainSummary = async () => {
    if (!uploadState.taskId) {
      alert("请先上传文件");
      return;
    }

    setIsGeneratingDomainSummary(true);
    try {
      const response = await fetch("/api/generate-domain-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId: uploadState.taskId }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "生成领域摘要失败");
      }

      const data = await response.json();
      if (data.summary) {
        updateConfig({ domainContext: data.summary });
      }
    } catch (error: any) {
      alert(`生成领域摘要失败: ${error.message}`);
    } finally {
      setIsGeneratingDomainSummary(false);
    }
  };

  return (
    <div className="w-full bg-white rounded-lg shadow p-6 space-y-6">
      <div className="flex items-center justify-between border-b pb-4">
        <h3 className="text-lg font-semibold text-gray-800">翻译参数配置</h3>
        {uploadState.detectedLanguage && uploadState.detectedLanguage !== "unknown" && (
           <div className="px-3 py-1 bg-blue-50 text-blue-700 text-sm rounded-full flex items-center gap-1 border border-blue-100">
             <span>✨ 已检测到语言:</span>
             <span className="font-semibold">{getLangLabel(uploadState.detectedLanguage)}</span>
           </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* 左侧列：基础上下文 */}
        <div className="space-y-6">
            {/* 领域上下文：textarea，可自动生成并填入，用户可手动调整 */}
            <div>
                <div className="flex items-center justify-between mb-2">
                    <label className="block text-sm font-medium text-gray-700">
                        领域上下文
                        <span className="text-gray-500 ml-2" title="指定文档的专业领域，有助于提高专业术语翻译准确性">
                            ℹ️
                        </span>
                    </label>
                    <button
                        type="button"
                        onClick={handleGenerateDomainSummary}
                        disabled={isDisabled || isGeneratingDomainSummary}
                        className="px-3 py-1 text-xs font-medium rounded-md border border-blue-500 bg-blue-50 text-blue-700 hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5"
                    >
                        {isGeneratingDomainSummary ? (
                            <>
                                <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                                生成中...
                            </>
                        ) : (
                            <>
                                <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                                </svg>
                                自动生成
                            </>
                        )}
                    </button>
                </div>
                <textarea
                    rows={3}
                    placeholder="可留空或填写领域描述（如：美国社保退休政策）；点击「自动生成」按钮将根据文档首尾页智能生成"
                    value={configState.domainContext}
                    onChange={(e) => updateConfig({ domainContext: e.target.value })}
                    disabled={isDisabled}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 resize-y min-h-[4rem]"
                />
                <div className="flex flex-wrap gap-2 mt-2">
                    {DOMAIN_PRESETS.map((preset) => (
                        <button
                            key={preset.value}
                            type="button"
                            onClick={() => updateConfig({ domainContext: preset.value })}
                            disabled={isDisabled}
                            className="px-2.5 py-1 text-xs rounded-md border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 hover:border-gray-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            {preset.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* 解析模式 */}
            <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                解析模式
                </label>
                <div className="grid grid-cols-3 gap-2">
                    {PARSE_MODE_OPTIONS.map((option) => (
                        <button
                            key={option.value}
                            onClick={() => updateConfig({ parseMode: option.value })}
                            className={`px-2 py-2 text-sm rounded-md border transition-all ${
                                configState.parseMode === option.value
                                    ? "bg-blue-50 border-blue-500 text-blue-700 font-medium ring-1 ring-blue-500"
                                    : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                            }`}
                        >
                            {option.label.replace("（推荐）", "").replace("模式", "")}
                        </button>
                    ))}
                </div>
                 <p className="text-xs text-gray-500 mt-1">
                    {configState.parseMode === ParseMode.AUTO && "自动根据页面复杂度选择最佳模"}
                    {configState.parseMode === ParseMode.FAST && "仅提取文本，速度快但可能丢失排版"}
                    {configState.parseMode === ParseMode.PRECISION && "使用视觉模型分析，保留排版但速度较慢"}
                </p>
            </div>

            {/* 术语策略 */}
            <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                    术语策略
                    <span className="text-gray-500 ml-2" title="控制如何生成与注入术语表以保持全文术语一致">ℹ️</span>
                </label>
                <select
                    value={configState.terminologyStrategy ?? "one-shot"}
                    onChange={(e) => updateConfig({ terminologyStrategy: e.target.value as "none" | "one-shot" | "wave" })}
                    disabled={isDisabled}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 bg-white"
                >
                    {TERMINOLOGY_STRATEGY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">
                    {configState.terminologyStrategy === "none" && "不提取术语表，仅靠领域上下文"}
                    {(configState.terminologyStrategy === "one-shot" || !configState.terminologyStrategy) && "翻译前首尾采样一次提取术语，所有块共用"}
                    {configState.terminologyStrategy === "wave" && "边翻译边积累术语，按波注入（一致性更好，耗时更长）"}
                </p>
            </div>
        </div>

        {/* 右侧列：语言设置 */}
        <div className="bg-gray-50 p-5 rounded-lg border border-gray-100 space-y-5">
            {/* 源语言 */}
            <div>
                <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center justify-between">
                    <span>源语言</span>
                    {uploadState.detectedLanguage === configState.sourceLanguage && (
                         <span className="text-xs text-green-600 flex items-center">
                             <span className="w-1.5 h-1.5 bg-green-500 rounded-full mr-1"></span>
                             已自动匹配
                         </span>
                    )}
                </label>
                <div className="relative">
                    <select
                    value={configState.sourceLanguage}
                    onChange={(e) => handleSourceLangChange(e.target.value)}
                    disabled={isDisabled}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 appearance-none bg-white"
                    >
                    <option value="auto">自动检测</option>
                    {LANGUAGE_PRESETS.map((lang) => (
                        <option key={lang.value} value={lang.value}>
                        {lang.label}
                        </option>
                    ))}
                    <option value="custom">自定义...</option>
                    </select>
                     <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none text-gray-500">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                    </div>
                </div>
                {showCustomSourceLang && (
                <input
                    type="text"
                    placeholder="请输入语言代码（如：pt, ru, ar）"
                    value={configState.sourceLanguage}
                    onChange={(e) => updateConfig({ sourceLanguage: e.target.value })}
                    disabled={isDisabled}
                    className="w-full mt-2 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                />
                )}
            </div>

            {/* 目标语言 */}
            <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                    目标语言
                </label>
                <div className="relative">
                    <select
                    value={configState.targetLanguage}
                    onChange={(e) => handleTargetLangChange(e.target.value)}
                    disabled={isDisabled}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 appearance-none bg-white"
                    >
                    {LANGUAGE_PRESETS.map((lang) => (
                        <option key={lang.value} value={lang.value}>
                        {lang.label}
                        </option>
                    ))}
                    <option value="custom">自定义...</option>
                    </select>
                     <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none text-gray-500">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                    </div>
                </div>
                 {showCustomTargetLang && (
                <input
                    type="text"
                    placeholder="请输入语言代码（如：fr, de）"
                    value={configState.targetLanguage}
                    onChange={(e) => updateConfig({ targetLanguage: e.target.value })}
                    disabled={isDisabled}
                    className="w-full mt-2 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                />
                )}
            </div>
      </div>
      </div>

      <div className="pt-4 border-t border-gray-100">
        <button 
           onClick={() => setShowAdvanced(!showAdvanced)}
           className="flex items-center text-sm text-gray-500 hover:text-gray-700 transition"
        >
            <span className={`mr-1 transform transition ${showAdvanced ? "rotate-90" : ""}`}>▶</span>
            高级设置 (模型与性能)
        </button>
        
        {showAdvanced && (
            <div className="mt-6 space-y-6 animate-in fade-in slide-in-from-top-2 duration-200">
               
               {/* 1. 模型展示区域 (三卡片布局) */}
               <div>
                 <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 ml-1">模型配置</h4>
                 <div className={`grid grid-cols-1 ${analysisState.fileType === "markdown" ? "lg:grid-cols-3 md:grid-cols-2" : "md:grid-cols-2"} gap-4`}>
                    
                    {/* 翻译模型卡片 */}
                    <div className="relative group p-4 bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md hover:border-blue-200 transition-all duration-200">
                        <div className="flex items-start gap-4">
                            <div className="p-3 bg-blue-50 text-blue-600 rounded-xl group-hover:bg-blue-100 transition-colors shrink-0">
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
                            </svg>
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-xs font-medium text-gray-500 mb-1">翻译模型</p>
                                <p className="text-sm font-semibold text-gray-900 truncate" title={serverConfig?.models?.translation?.label}>
                                    {serverConfig ? serverConfig.models.translation.label : "加载中..."}
                                </p>
                                <div className="mt-2 flex items-center gap-1.5">
                                    <span className="inline-block w-2 h-2 rounded-full bg-green-500"></span>
                                    <span className="text-xs text-gray-500">系统接管</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* 视觉模型卡片 */}
                    <div className="relative group p-4 bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md hover:border-purple-200 transition-all duration-200">
                        <div className="flex items-start gap-4">
                            <div className="p-3 bg-purple-50 text-purple-600 rounded-xl group-hover:bg-purple-100 transition-colors shrink-0">
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                            </svg>
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-xs font-medium text-gray-500 mb-1">视觉模型</p>
                                <p className="text-sm font-semibold text-gray-900 truncate" title={serverConfig?.models?.vision?.label}>
                                    {serverConfig ? serverConfig.models.vision.label : "加载中..."}
                                </p>
                                <div className="mt-2 flex items-center gap-1.5">
                                    <span className="inline-block w-2 h-2 rounded-full bg-green-500"></span>
                                    <span className="text-xs text-gray-500">系统接管</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* 图翻译模型卡片 (仅 Markdown) */}
                    {analysisState.fileType === "markdown" && (
                        <div className="relative group p-4 bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md hover:border-orange-200 transition-all duration-200 flex flex-col">
                            <div className="flex items-start gap-4 flex-1">
                                <div className="p-3 bg-orange-50 text-orange-600 rounded-xl group-hover:bg-orange-100 transition-colors shrink-0">
                                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                </svg>
                                </div>
                                <div className="flex-1 min-w-0 flex flex-col h-full justify-between">
                                    <div>
                                        <p className="text-xs font-medium text-gray-500 mb-1">图翻译模型</p>
                                        <p className="text-sm font-semibold text-gray-900 break-all leading-tight" title={serverConfig?.imageTranslation?.model}>
                                            {serverConfig?.imageTranslation?.model || "加载中..."}
                                        </p>
                                    </div>
                                    
                                    {/* 状态与输入框交互 */}
                                    <div className="pt-3">
                                        {!showImageTransKeyInput ? (
                                            <div 
                                                className="flex items-center gap-1.5 cursor-pointer group/status"
                                                onClick={() => setShowImageTransKeyInput(true)}
                                            >
                                                {serverConfig?.imageTranslation?.hasApiKey || configState.imageTranslation?.apiKey ? (
                                                    <>
                                                        <span className="inline-block w-2 h-2 rounded-full bg-green-500 shrink-0"></span>
                                                        <span className="text-xs text-gray-500 group-hover/status:text-blue-600 transition-colors truncate">
                                                            已配置 (点击修改)
                                                        </span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <span className="inline-block w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0"></span>
                                                        <span className="text-xs text-red-500 font-medium group-hover/status:text-red-700 transition-colors truncate">
                                                            未配置 Key
                                                        </span>
                                                    </>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="animate-in fade-in zoom-in duration-200">
                                                <input
                                                    type="password"
                                                    autoFocus
                                                    placeholder="输入 API Key"
                                                    value={configState.imageTranslation?.apiKey || ""}
                                                    onBlur={() => {
                                                        setTimeout(() => setShowImageTransKeyInput(false), 200);
                                                    }}
                                                    onKeyDown={(e) => {
                                                        if(e.key === 'Enter' || e.key === 'Escape') {
                                                            setShowImageTransKeyInput(false);
                                                        }
                                                    }}
                                                    onChange={(e) => {
                                                        updateConfig({
                                                            imageTranslation: {
                                                                ...configState.imageTranslation,
                                                                enabled: (configState.imageTranslation?.mode || "manual") !== "disabled",
                                                                mode: configState.imageTranslation?.mode || "manual",
                                                                apiKey: e.target.value,
                                                            },
                                                        });
                                                    }}
                                                    className="w-full px-2 py-1 text-xs border border-blue-300 rounded focus:ring-1 focus:ring-blue-500 outline-none bg-blue-50/50"
                                                />
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                 </div>
                 <p className="text-xs text-gray-400 text-right mt-2">
                    * 模型配置来自服务端 ENV
                 </p>
               </div>

                {/* 2. 性能参数配置 */}
                <div>
                    <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 ml-1">性能与限制</h4>
                    <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {/* 并发数配置 */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                并发数
                                <span className="text-gray-500 ml-2" title="同时进行的翻译任务数量，越高翻译越快，但可能触发 API 限流">
                                    ℹ️
                                </span>
                                </label>
                                <div className="flex items-center gap-3">
                                <input
                                    type="range"
                                    min="1"
                                    max="10"
                                    value={configState.concurrency}
                                    onChange={(e) => updateConfig({ concurrency: parseInt(e.target.value) })}
                                    disabled={isDisabled}
                                    className="flex-1 h-2 bg-gray-100 rounded-lg appearance-none cursor-pointer accent-blue-600 disabled:opacity-50 hover:bg-gray-200 transition-colors"
                                />
                                <span className="text-sm font-bold text-gray-700 w-8 text-center tabular-nums">
                                    {configState.concurrency}
                                </span>
                                </div>
                                <p className="text-xs text-gray-400 mt-1.5">
                                建议值：3-5（避免 API 限流）
                                </p>
                            </div>
                            
                            {/* 请求间隔配置 */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                请求间隔
                                <span className="text-gray-500 ml-2" title="每次请求之间的最小间隔时间，越大越慢但更稳定">
                                    ℹ️
                                </span>
                                </label>
                                <div className="flex items-center gap-3">
                                <input
                                    type="range"
                                    min="20"
                                    max="1000"
                                    step="10"
                                    value={Math.round(1000 / (configState.rateLimit || 10))}
                                    onChange={(e) => {
                                    const intervalMs = parseInt(e.target.value);
                                    const qps = 1000 / intervalMs;
                                    updateConfig({ rateLimit: Math.max(1, Math.round(qps)) });
                                    }}
                                    disabled={isDisabled}
                                    className="flex-1 h-2 bg-gray-100 rounded-lg appearance-none cursor-pointer accent-blue-600 disabled:opacity-50 hover:bg-gray-200 transition-colors"
                                />
                                <span className="text-sm font-bold text-gray-700 w-16 text-center tabular-nums">
                                    {Math.round(1000 / (configState.rateLimit || 10))}ms
                                </span>
                                </div>
                                <div className="flex items-center justify-between mt-1.5">
                                <p className="text-xs text-gray-400">
                                    ≈ {configState.rateLimit || 10} 请求/秒
                                </p>
                                {(configState.rateLimit || 10) < (configState.concurrency || 3) * 2 ? (
                                    <span className="text-xs text-green-600 flex items-center gap-1 font-medium">
                                    <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></span>
                                    限流生效
                                    </span>
                                ) : (
                                    <span className="text-xs text-gray-400 flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 bg-gray-300 rounded-full"></span>
                                    未启用 (QPS≥并发×2)
                                    </span>
                                )}
                                </div>
                            </div>
                        </div>

                        {/* 页数限制配置 */}
                        <div className="pt-4 border-t border-gray-100">
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                            {analysisState.fileType === "markdown" ? "翻译块数限制" : "翻译页数限制"}
                            </label>
                            <div className="flex items-center gap-3">
                            <div className="relative rounded-md shadow-sm max-w-xs">
                                <input
                                    type="number"
                                    min="1"
                                    placeholder="不限制"
                                    value={configState.maxPages || ""}
                                    onChange={(e) => {
                                    const value = e.target.value;
                                    updateConfig({ maxPages: value ? parseInt(value) : null });
                                    }}
                                    disabled={isDisabled}
                                    className="block w-full rounded-md border-gray-300 pl-3 pr-12 focus:border-blue-500 focus:ring-blue-500 sm:text-sm py-2 disabled:bg-gray-100 placeholder-gray-400 border"
                                />
                                <div className="absolute inset-y-0 right-0 flex items-center pr-3">
                                    <span className="text-gray-500 sm:text-xs">
                                        {analysisState.fileType === "markdown" ? "个块" : "页"}
                                    </span>
                                </div>
                            </div>
                            
                            <span className="text-sm text-gray-500">
                                {configState.maxPages 
                                ? (analysisState.fileType === "markdown" 
                                    ? `仅翻译前 ${configState.maxPages} 个块` 
                                    : `仅翻译前 ${configState.maxPages} 页`)
                                : (analysisState.fileType === "markdown" ? "翻译全部内容" : "翻译全部页面")}
                            </span>
                            
                            {configState.maxPages && (
                                <button
                                type="button"
                                onClick={() => updateConfig({ maxPages: null })}
                                className="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded hover:bg-gray-200 transition-colors"
                                >
                                清除
                                </button>
                            )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* 3. 图片翻译选择器 (Markdown 模式) */}
                {analysisState.fileType === "markdown" && analysisState.images && analysisState.images.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3 ml-1">图片处理</h4>
                    <div className="bg-white p-1 rounded-xl border border-gray-200 shadow-sm">
                      <ImageTranslationSelector disabled={isDisabled} />
                    </div>
                  </div>
                )}
            </div>
        )}
      </div>
    </div>
  );
}
