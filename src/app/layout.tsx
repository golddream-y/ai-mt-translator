/**
 * 根布局
 * 使用 Tailwind CSS 和响应式设计
 */

import type { Metadata } from "next";
// 在应用启动时初始化 PDF.js 配置（必须在任何 pdfjs-dist 相关模块之前）
import "@/lib/pdf/pdfjs-init";
import "@/lib/pdf/pdfjs-worker-mock";
import "./globals.css";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "AI MT Translator",
  description: "基于大语言模型的高质量 PDF 文档翻译系统",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="description" content="基于大语言模型的高质量 PDF 文档翻译系统" />
      </head>
      <body className={cn("min-h-screen bg-background font-sans antialiased")}>
        {children}
      </body>
    </html>
  );
}
