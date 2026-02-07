
"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowRight, CheckCircle2, PauseCircle, Timer } from "lucide-react";
import { cn } from "@/lib/utils";

interface TranslationCompletePromptProps {
  seconds: number;
  isAutoRedirecting: boolean;
  onViewResults: () => void;
  onStay: () => void;
}

const COUNTDOWN_TOTAL = 5; // 总倒计时秒数

export function TranslationCompletePrompt({
  seconds,
  isAutoRedirecting,
  onViewResults,
  onStay,
}: TranslationCompletePromptProps) {
  // 直接根据 seconds 计算进度百分比
  const progressPercent = isAutoRedirecting ? (seconds / COUNTDOWN_TOTAL) * 100 : 0;

  return (
    <Card className="w-full overflow-hidden border-emerald-100 shadow-lg animate-in slide-in-from-bottom-4 duration-500 mt-4">
      {/* 顶部进度条 (仅在自动跳转时显示) */}
      {isAutoRedirecting && (
        <div className="h-1 w-full bg-emerald-100">
          <div 
            className="h-full bg-emerald-500 transition-all duration-1000 ease-linear"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      )}

      <div className="p-6 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-start gap-4">
          <div className="p-3 bg-emerald-100 text-emerald-600 rounded-full shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
              翻译任务已完成
              {isAutoRedirecting && (
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-50 text-emerald-600 border border-emerald-100">
                  <Timer className="w-3 h-3 mr-1" />
                  {seconds}s 后跳转
                </span>
              )}
            </h3>
            <p className="text-slate-600 mt-1">
              所有文档已生成完毕，您可以查看对比结果或下载文件。
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          {isAutoRedirecting ? (
            <Button 
              variant="outline" 
              onClick={onStay}
              className="flex-1 md:flex-none border-slate-200 hover:bg-slate-50 text-slate-600"
            >
              <PauseCircle className="w-4 h-4 mr-2" />
              留在此页
            </Button>
          ) : (
            <span className="text-sm text-slate-500 hidden md:inline-block">
              已暂停跳转
            </span>
          )}
          
          <Button 
            onClick={onViewResults}
            className={cn(
              "flex-1 md:flex-none bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-200",
              !isAutoRedirecting && "w-full md:w-auto px-8"
            )}
          >
            立即查看结果
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </div>
      </div>
    </Card>
  );
}
