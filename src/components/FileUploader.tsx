/**
 * 文件上传组件
 * 支持拖放和点击上传，显示上传进度和验证反馈
 */

"use client";

import { useCallback, useState } from "react";
import { useTranslationStore } from "@/store/useTranslationStore";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Upload, FileText, CheckCircle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function FileUploader() {
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const { 
    setFile, 
    setIsValidating, 
    setTaskId, 
    setValidationResult, 
    setDetectedLanguage,
    uploadState
  } = useTranslationStore();

  const handleFile = useCallback(
    async (file: File) => {
      const isPdf = file.name.endsWith(".pdf");
      const isMarkdown = file.name.endsWith(".md");
      
      if (!isPdf && !isMarkdown) {
        alert("仅支持 PDF 或 Markdown 格式");
        return;
      }

      setFile(file);
      setIsValidating(true);
      setUploadProgress(0);

      // Simulate progress for UX
      const interval = setInterval(() => {
        setUploadProgress((prev) => {
          if (prev >= 90) {
            clearInterval(interval);
            return 90;
          }
          return prev + 10;
        });
      }, 500);

      try {
        const formData = new FormData();
        formData.append("file", file);

        const response = await fetch("/api/analyze", {
          method: "POST",
          body: formData,
        });

        const data = await response.json();
        
        clearInterval(interval);
        setUploadProgress(100);

        if (data.success) {
          setTaskId(data.taskId);
          setValidationResult(data.validation);
          setDetectedLanguage(data.detectedLanguage);
          useTranslationStore.getState().setAnalysisReport(
            data.complexity, 
            data.fileType,
            data.markdownInfo?.images // 传递图片列表
          );
        } else {
          alert(`文件验证失败: ${data.error || "未知错误"}`);
          useTranslationStore.getState().resetUpload();
        }
      } catch (error: any) {
        clearInterval(interval);
        alert(`上传失败: ${error.message}`);
        useTranslationStore.getState().resetUpload();
      } finally {
        setIsValidating(false);
      }
    },
    [setFile, setIsValidating, setTaskId, setValidationResult, setDetectedLanguage]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDragging(false);

      const file = e.dataTransfer.files[0];
      if (file) {
        handleFile(file);
      }
    },
    [handleFile]
  );

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        handleFile(file);
      }
    },
    [handleFile]
  );

  return (
    <Card className="w-full max-w-3xl mx-auto shadow-sm hover:shadow-md transition-shadow">
      <CardHeader>
        <CardTitle>上传文档</CardTitle>
        <CardDescription>
          请上传需要翻译的 PDF 文档，我们将进行智能分析。
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div
          className={cn(
            "relative flex flex-col items-center justify-center w-full min-h-[220px] rounded-lg border-2 border-dashed transition-all duration-300 cursor-pointer overflow-hidden",
            isDragging ? "border-primary bg-primary/5 scale-[0.99]" : "border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/30",
            uploadState.file ? "border-primary bg-background" : "bg-muted/5"
          )}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => document.getElementById("file-upload")?.click()}
        >
          <input
            id="file-upload"
            type="file"
            accept=".pdf,.md"
            className="hidden"
            onChange={handleFileInput}
            disabled={uploadState.isValidating}
          />

          {uploadState.file ? (
            <div className="flex flex-col items-center space-y-5 p-8 w-full max-w-md animate-in fade-in zoom-in duration-300">
              <div className="p-4 bg-primary/10 rounded-full shadow-sm">
                <FileText className="w-10 h-10 text-primary" />
              </div>
              <div className="text-center space-y-1">
                <p className="text-lg font-medium text-foreground truncate max-w-[300px]">{uploadState.file.name}</p>
                <p className="text-xs text-muted-foreground font-mono">
                  {(uploadState.file.size / 1024 / 1024).toFixed(2)} MB
                </p>
              </div>
              
              {uploadState.isValidating ? (
                <div className="w-full space-y-3">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-primary"/> 
                        <span className="animate-pulse">正在深度分析文档结构...</span>
                    </span>
                    <span className="font-mono">{uploadProgress}%</span>
                  </div>
                  <Progress value={uploadProgress} className="h-2 w-full" />
                </div>
              ) : (
                 <div className="flex flex-col gap-3 mt-2 w-full items-center">
                     <Badge variant="secondary" className="px-3 py-1 text-sm font-normal">
                        <CheckCircle className="w-3.5 h-3.5 mr-1.5 text-green-600" />
                        解析完成，准备就绪
                     </Badge>
                     <Button 
                        variant="ghost" 
                        size="sm" 
                        className="text-muted-foreground hover:text-foreground"
                        onClick={(e) => {
                            e.stopPropagation();
                            useTranslationStore.getState().resetUpload();
                        }}
                     >
                         更换文件
                     </Button>
                 </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center space-y-4 p-8 text-center" suppressHydrationWarning>
              <div className={cn(
                  "p-4 rounded-full bg-background border shadow-sm transition-transform duration-300",
                  isDragging ? "scale-110 border-primary" : ""
              )}>
                <Upload className={cn("w-8 h-8 text-muted-foreground", isDragging ? "text-primary" : "")} />
              </div>
              <div className="space-y-1">
                 <p className="text-lg font-medium text-foreground">
                    点击或拖拽文件到此处
                 </p>
                 <p className="text-sm text-muted-foreground">
                    支持 PDF 和 Markdown 格式 (最大 200MB)
                 </p>
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
