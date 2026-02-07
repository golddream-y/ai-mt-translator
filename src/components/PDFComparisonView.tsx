/**
 * PDF 对照预览组件
 * 左侧显示原始 PDF，右侧显示翻译结果，支持同步滚动
 */

"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import ReactMarkdown from "react-markdown";
import * as pdfjsLib from "pdfjs-dist";
import { 
  ChevronLeft, 
  ChevronRight, 
  Link as LinkIcon, 
  Link2Off, 
  Columns, 
  Loader2,
  CheckCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

// PDF.js Worker 配置
if (typeof window !== "undefined") {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
}

interface PagePosition {
  pageNumber: number;
  offsetTop: number;
}

interface PDFComparisonViewProps {
  pdfUrl: string;
  markdownContent: string;
}

export function PDFComparisonView({ pdfUrl, markdownContent }: PDFComparisonViewProps) {
  // PDF 相关状态
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [renderedPages, setRenderedPages] = useState<Set<number>>(new Set());
  const [pagePositions, setPagePositions] = useState<PagePosition[]>([]);
  
  // 渲染任务管理 - 使用 ref 避免状态更新延迟导致的重复渲染
  const renderTasksRef = useRef<Map<number, pdfjsLib.RenderTask>>(new Map());
  const renderedPagesRef = useRef<Set<number>>(new Set());
  
  // UI 状态
  const [syncScroll, setSyncScroll] = useState(true); // 默认开启同步滚动
  const [splitRatio, setSplitRatio] = useState(50); // 左右分屏比例
  const [currentPage, setCurrentPage] = useState(1);
  
  // Refs
  const pdfContainerRef = useRef<HTMLDivElement>(null);
  const translationContainerRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const isScrollingRef = useRef(false);
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const pdfScrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const translationScrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // 加载 PDF 文档
  useEffect(() => {
    const loadPDF = async () => {
      if (!pdfUrl) return;

      try {
        const loadingTask = pdfjsLib.getDocument(pdfUrl);
        const pdf = await loadingTask.promise;
        
        setPdfDoc(pdf);
        setNumPages(pdf.numPages);
      } catch (error) {
        console.error("加载 PDF 失败:", error);
      }
    };

    loadPDF();

    // 清理：取消所有渲染任务
    return () => {
      renderTasksRef.current.forEach((task) => {
        task.cancel();
      });
      renderTasksRef.current.clear();
      renderedPagesRef.current.clear();
    };
  }, [pdfUrl]);

  // 渲染单个 PDF 页面
  const renderPage = useCallback(async (pageNum: number) => {
    if (!pdfDoc) return;
    
    // 检查是否已渲染或正在渲染
    if (renderedPagesRef.current.has(pageNum) || renderTasksRef.current.has(pageNum)) {
      return;
    }

    try {
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.5 });

      const canvas = document.getElementById(`pdf-page-${pageNum}`) as HTMLCanvasElement;
      if (!canvas) return;

      const context = canvas.getContext("2d");
      if (!context) return;

      canvas.height = viewport.height;
      canvas.width = viewport.width;

      const renderTask = page.render({
        canvasContext: context,
        viewport: viewport,
      });

      // 保存渲染任务引用
      renderTasksRef.current.set(pageNum, renderTask);

      await renderTask.promise;

      // 渲染成功后清理任务引用并标记为已渲染
      renderTasksRef.current.delete(pageNum);
      renderedPagesRef.current.add(pageNum);
      setRenderedPages(prev => new Set([...prev, pageNum]));
    } catch (error: any) {
      // 忽略取消错误
      if (error.name !== 'RenderingCancelledException') {
        console.error(`渲染页面 ${pageNum} 失败:`, error);
      }
      renderTasksRef.current.delete(pageNum);
    }
  }, [pdfDoc]);

  // 懒加载：渲染可见页面及相邻页面
  useEffect(() => {
    const container = pdfContainerRef.current;
    if (!container || !numPages) return;

    let scrollTimeout: NodeJS.Timeout;
    const handleScroll = () => {
      clearTimeout(scrollTimeout);
      scrollTimeout = setTimeout(() => {
        const containerTop = container.scrollTop;
        const containerHeight = container.clientHeight;
        const containerBottom = containerTop + containerHeight;

        // 计算可见页面范围
        const pageHeight = container.scrollHeight / numPages;
        const firstVisiblePage = Math.max(1, Math.floor(containerTop / pageHeight) + 1);
        const lastVisiblePage = Math.min(numPages, Math.ceil(containerBottom / pageHeight));

        // 渲染可见页面及前后各 1 页（减少同时渲染数量）
        for (let i = Math.max(1, firstVisiblePage - 1); i <= Math.min(numPages, lastVisiblePage + 1); i++) {
          renderPage(i);
        }

        // 更新当前页码
        setCurrentPage(firstVisiblePage);
      }, 150); // 150ms debounce
    };

    container.addEventListener("scroll", handleScroll);
    handleScroll(); // 初始渲染

    return () => {
      clearTimeout(scrollTimeout);
      container.removeEventListener("scroll", handleScroll);
    };
  }, [numPages, renderPage]);

  // 标记翻译内容容器是否已挂载
  const [translationMounted, setTranslationMounted] = useState(false);
  
  // 使用 callback ref 来检测 DOM 挂载
  const translationRefCallback = useCallback((node: HTMLDivElement | null) => {
    if (node) {
      (translationContainerRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
      setTranslationMounted(true);
    }
  }, []);

  // 解析翻译内容中的页码锚点（基于 h2 标题）
  useEffect(() => {
    if (!markdownContent || !translationMounted) return;

    const container = translationContainerRef.current;
    if (!container) return;

    // 等待 ReactMarkdown 渲染完成
    const timer = setTimeout(() => {
      const positions: PagePosition[] = [];
      
      // 查找所有 h2 标题（"第 N 页"格式）
      const headings = container.querySelectorAll("h2");
      
      headings.forEach((el) => {
        const text = el.textContent || "";
        const match = text.match(/第\s*(\d+)\s*页/);
        if (match) {
          const pageNumber = parseInt(match[1], 10);
          const offsetTop = (el as HTMLElement).offsetTop;
          positions.push({ pageNumber, offsetTop });
        }
      });

      setPagePositions(positions);
    }, 500);
    
    return () => clearTimeout(timer);
  }, [markdownContent, translationMounted]);

  // 自动滚动侧边栏以保持当前页码可见
  useEffect(() => {
    const sidebar = sidebarRef.current;
    if (!sidebar) return;

    // 确保 currentPage 有效
    if (currentPage < 1 || !sidebar.children[currentPage - 1]) return;

    const activeItem = sidebar.children[currentPage - 1] as HTMLElement;
    if (activeItem) {
      const sidebarHeight = sidebar.clientHeight;
      const itemTop = activeItem.offsetTop; 
      const itemHeight = activeItem.clientHeight;
      const scrollTop = sidebar.scrollTop;
      
      // 如果当前项不在可视区域中间，或者完全不可见，则滚动居中
      if (itemTop < scrollTop || itemTop + itemHeight > scrollTop + sidebarHeight) {
        sidebar.scrollTo({
          top: itemTop - sidebarHeight / 2 + itemHeight / 2,
          behavior: 'smooth'
        });
      }
    }
  }, [currentPage]);

  // 同步滚动处理 - 基于页码的智能同步
  const handlePDFScroll = useCallback(() => {
    if (!syncScroll || isScrollingRef.current) return;
    
    if (pdfScrollTimeoutRef.current) clearTimeout(pdfScrollTimeoutRef.current);
    
    pdfScrollTimeoutRef.current = setTimeout(() => {
      const pdfContainer = pdfContainerRef.current;
      const translationContainer = translationContainerRef.current;
      if (!pdfContainer || !translationContainer) return;

      isScrollingRef.current = true;

      // 计算当前 PDF 可见的页码（基于滚动位置）
      const scrollTop = pdfContainer.scrollTop;
      const containerHeight = pdfContainer.clientHeight;
      const pageHeight = pdfContainer.scrollHeight / numPages;
      const currentPdfPage = Math.max(1, Math.floor((scrollTop + containerHeight / 3) / pageHeight) + 1);

      // 如果有页码锚点，使用锚点定位
      if (pagePositions.length > 0) {
        // 找到对应或最近的翻译页码锚点
        let targetPosition = pagePositions.find(p => p.pageNumber === currentPdfPage);
        if (!targetPosition) {
          // 找最近的较小页码
          const smaller = pagePositions.filter(p => p.pageNumber <= currentPdfPage);
          targetPosition = smaller.length > 0 ? smaller[smaller.length - 1] : pagePositions[0];
        }
        if (targetPosition) {
          translationContainer.scrollTop = Math.max(0, targetPosition.offsetTop - 60);
        }
      } else {
        // 降级到比例滚动
        const scrollHeight = pdfContainer.scrollHeight - pdfContainer.clientHeight;
        const scrollPercent = scrollHeight > 0 ? scrollTop / scrollHeight : 0;
        const translationScrollHeight = translationContainer.scrollHeight - translationContainer.clientHeight;
        translationContainer.scrollTop = scrollPercent * translationScrollHeight;
      }

      setTimeout(() => { isScrollingRef.current = false; }, 80);
    }, 32);
  }, [syncScroll, numPages, pagePositions]);

  const handleTranslationScroll = useCallback(() => {
    if (!syncScroll || isScrollingRef.current) return;
    
    if (translationScrollTimeoutRef.current) clearTimeout(translationScrollTimeoutRef.current);
    
    translationScrollTimeoutRef.current = setTimeout(() => {
      const pdfContainer = pdfContainerRef.current;
      const translationContainer = translationContainerRef.current;
      if (!pdfContainer || !translationContainer) return;

      isScrollingRef.current = true;

      // 计算翻译内容当前可见的页码
      const scrollTop = translationContainer.scrollTop;
      const containerHeight = translationContainer.clientHeight;
      const viewportCenter = scrollTop + containerHeight / 3;
      
      let targetPage = 1;
      if (pagePositions.length > 0) {
        // 找当前可见的页码
        for (const pos of pagePositions) {
          if (pos.offsetTop <= viewportCenter) {
            targetPage = pos.pageNumber;
          } else {
            break;
          }
        }
        
        // 滚动 PDF 到对应页
        const pageHeight = pdfContainer.scrollHeight / numPages;
        const targetScrollTop = Math.max(0, (targetPage - 1) * pageHeight);
        pdfContainer.scrollTop = targetScrollTop;
      } else {
        // 降级到比例滚动
        const scrollHeight = translationContainer.scrollHeight - translationContainer.clientHeight;
        const scrollPercent = scrollHeight > 0 ? scrollTop / scrollHeight : 0;
        const pdfScrollHeight = pdfContainer.scrollHeight - pdfContainer.clientHeight;
        pdfContainer.scrollTop = scrollPercent * pdfScrollHeight;
      }

      setTimeout(() => { isScrollingRef.current = false; }, 80);
    }, 32);
  }, [syncScroll, numPages, pagePositions]);

  // 页码跳转
  const jumpToPage = (pageNum: number) => {
    const pdfContainer = pdfContainerRef.current;
    const translationContainer = translationContainerRef.current;
    if (!pdfContainer || !translationContainer) return;

    // 跳转 PDF
    const pageHeight = pdfContainer.scrollHeight / numPages;
    pdfContainer.scrollTo({
      top: (pageNum - 1) * pageHeight,
      behavior: "smooth",
    });

    // 跳转翻译内容
    const targetPosition = pagePositions.find(p => p.pageNumber === pageNum);
    if (targetPosition) {
      translationContainer.scrollTo({
        top: targetPosition.offsetTop - 20,
        behavior: "smooth",
      });
    }
  };

  if (!pdfDoc || !markdownContent) {
    return (
      <div className="flex flex-col items-center justify-center h-96 text-muted-foreground bg-muted/10 rounded-xl border border-dashed border-muted-foreground/20 animate-in fade-in zoom-in duration-500">
        <Loader2 className="h-8 w-8 animate-spin mb-4 text-primary" />
        <p className="font-medium">正在准备对照预览...</p>
        <p className="text-sm mt-2 opacity-70">加载 PDF 文档和解析布局结构</p>
      </div>
    );
  }

  return (
    <div className="w-full h-[85vh] flex flex-col bg-background rounded-xl border shadow-sm overflow-hidden ring-1 ring-border/50">
      {/* 工具栏 */}
      <div className="flex items-center justify-between px-4 py-2 bg-muted/30 border-b backdrop-blur-sm sticky top-0 z-20 h-14">
        {/* 左侧控制区 */}
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSyncScroll(!syncScroll)}
            className={cn(
              "gap-2 transition-all duration-300",
              syncScroll 
                ? "bg-primary/10 text-primary hover:bg-primary/20" 
                : "text-muted-foreground hover:bg-muted"
            )}
          >
            {syncScroll ? <LinkIcon size={16} /> : <Link2Off size={16} />}
            <span className="font-medium text-xs">
              {syncScroll ? "同步滚动" : "独立滚动"}
            </span>
          </Button>

          <div className="h-4 w-px bg-border mx-2" />

          <div className="flex items-center gap-3 group">
            <Columns size={16} className="text-muted-foreground" />
            <div className="flex items-center gap-2">
              <input
                type="range"
                min="30"
                max="70"
                value={splitRatio}
                onChange={(e) => setSplitRatio(parseInt(e.target.value))}
                className="w-24 h-1.5 bg-secondary rounded-lg appearance-none cursor-pointer accent-primary hover:accent-primary/90 transition-all opacity-70 group-hover:opacity-100"
              />
              <span className="text-xs text-muted-foreground font-mono w-12 tabular-nums">
                {splitRatio}% PDF
              </span>
            </div>
          </div>
        </div>

        {/* 右侧导航区 */}
        <div className="flex items-center gap-1 bg-background rounded-md border shadow-sm p-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            disabled={currentPage <= 1}
            onClick={() => jumpToPage(currentPage - 1)}
          >
            <ChevronLeft size={16} />
          </Button>
          
          <div className="flex items-center gap-1 px-2 border-x border-border/50 mx-1">
            <Input
              type="number"
              min={1}
              max={numPages}
              value={currentPage}
              onChange={(e) => {
                const val = parseInt(e.target.value);
                if (!isNaN(val) && val >= 1 && val <= numPages) {
                  jumpToPage(val);
                }
              }}
              className="w-12 h-6 p-0 text-center border-none shadow-none focus-visible:ring-0 font-mono text-sm"
            />
            <span className="text-muted-foreground text-xs font-mono">/ {numPages}</span>
          </div>

          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            disabled={currentPage >= numPages}
            onClick={() => jumpToPage(currentPage + 1)}
          >
            <ChevronRight size={16} />
          </Button>
        </div>
      </div>

      {/* 分屏内容 */}
      <div className="flex flex-1 overflow-hidden relative">
        {/* 左侧: PDF 预览 */}
        <div
          ref={pdfContainerRef}
          onScroll={handlePDFScroll}
          className="overflow-y-auto bg-slate-100/80 p-6"
          style={{ width: `${splitRatio}%`, transition: "width 0.1s ease-out" }}
        >
          <div className="max-w-2xl mx-auto space-y-6">
            {Array.from({ length: numPages }, (_, i) => i + 1).map((pageNum) => (
              <div 
                key={pageNum} 
                className={cn(
                  "bg-white shadow-sm hover:shadow-md transition-all duration-300 rounded-lg overflow-hidden border border-border/40 group relative",
                  renderedPages.has(pageNum) ? "opacity-100 scale-100" : "opacity-50 scale-[0.99]"
                )}
              >
                {/* 悬浮页码标签 */}
                <div className="absolute top-2 left-2 z-10 opacity-0 group-hover:opacity-100 transition-opacity bg-black/60 text-white text-[10px] px-2 py-0.5 rounded-full font-medium backdrop-blur-sm">
                  Page {pageNum}
                </div>
                
                <canvas
                  id={`pdf-page-${pageNum}`}
                  className="w-full mix-blend-multiply"
                  style={{ display: "block" }}
                />
                
                {/* 加载占位符 */}
                {!renderedPages.has(pageNum) && (
                  <div className="aspect-[1/1.414] w-full flex items-center justify-center bg-muted/10">
                    <Loader2 className="h-8 w-8 text-muted-foreground/20 animate-spin" />
                  </div>
                )}
              </div>
            ))}
            <div className="h-20" /> {/* 底部留白 */}
          </div>
        </div>

        {/* 分隔线 */}
        <div className="w-px bg-border shadow-sm z-10" />

        {/* 右侧: 翻译内容 + 页码导航 */}
        <div 
          className="flex relative"
          style={{ width: `${100 - splitRatio}%`, transition: "width 0.1s ease-out" }}
        >
          <div
            ref={translationRefCallback}
            onScroll={handleTranslationScroll}
            className="flex-1 overflow-y-auto bg-white p-8"
          >
            <div className="prose prose-slate max-w-3xl mx-auto prose-headings:font-semibold prose-h1:text-2xl prose-h2:text-xl prose-p:leading-relaxed prose-li:my-0">
              <ReactMarkdown
                components={{
                  h1: ({node, ...props}) => <h1 className="mt-8 mb-4 border-b pb-2 text-primary/80" {...props} />,
                  h2: ({node, ...props}) => <h2 className="mt-6 mb-3 text-primary/70" {...props} />,
                  p: ({node, ...props}) => <p className="mb-4 text-slate-700" {...props} />,
                  blockquote: ({node, ...props}) => <blockquote className="border-l-4 border-primary/30 bg-primary/5 pl-4 py-1 rounded-r-lg my-4 italic" {...props} />,
                  code({node, inline, className, children, ...props}: any) {
                    return !inline ? (
                      <div className="relative my-4 rounded-lg bg-slate-900 border border-slate-700/50 shadow-inner overflow-hidden">
                        <div className="flex items-center px-4 py-1.5 bg-white/5 border-b border-white/5 text-[10px] text-slate-400">
                          Code
                        </div>
                        <code className="block p-4 text-sm text-slate-200 font-mono bg-transparent overflow-x-auto" {...props}>
                          {children}
                        </code>
                      </div>
                    ) : (
                      <code className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-800 font-mono text-sm border border-slate-200/50" {...props}>
                        {children}
                      </code>
                    )
                  }
                }}
              >
                {markdownContent}
              </ReactMarkdown>
              <div className="h-20 flex items-center justify-center mt-10 border-t border-dashed pt-10">
                <p className="text-sm text-muted-foreground flex items-center gap-2">
                  <CheckCircle size={16} className="text-green-500" />
                  翻译已完成
                </p>
              </div>
            </div>
          </div>

          {/* 右侧页码导航条 - 垂直进度指示器 */}
          <div 
            ref={sidebarRef}
            className="hidden md:flex w-12 flex-none border-l border-border/40 bg-slate-50/50 backdrop-blur-sm flex-col items-center py-6 gap-0.5 overflow-y-auto no-scrollbar z-10 select-none relative"
          >
            {Array.from({ length: numPages }, (_, i) => i + 1).map((pageNum) => (
              <div
                key={pageNum}
                onClick={() => jumpToPage(pageNum)}
                className={cn(
                  "w-full h-3 flex items-center justify-center cursor-pointer group tooltip-trigger relative",
                  "hover:bg-primary/5"
                )}
                title={`第 ${pageNum} 页`}
              >
                {/* 刻度线 */}
                <div 
                   className={cn(
                     "rounded-full transition-all duration-300",
                     currentPage === pageNum 
                       ? "w-5 h-1 bg-primary shadow-sm shadow-primary/30" // 当前页: 长条、高亮
                       : "w-1.5 h-0.5 bg-slate-300 group-hover:w-3 group-hover:bg-primary/50" // 普通页: 短线
                   )} 
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
