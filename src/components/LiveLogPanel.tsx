/**
 * 实时日志面板组件
 * 显示翻译过程中的详细日志信息
 */

"use client";

import { useEffect, useRef, useState, useMemo } from "react";
import { cn } from "@/lib/utils";
import { 
  Terminal, 
  ChevronDown, 
  ChevronUp, 
  Trash2,
  Download,
  Clock,
  AlertCircle,
  Info,
  AlertTriangle,
  Search,
  ArrowDown,
  Filter,
  X
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface LogEntry {
  id: string;
  timestamp: Date;
  level: "info" | "warn" | "error" | "debug";
  message: string;
  details?: Record<string, any>;
}

interface LiveLogPanelProps {
  logs: LogEntry[];
  onClear?: () => void;
  maxHeight?: string;
  className?: string;
}

export function LiveLogPanel({ 
  logs, 
  onClear,
  maxHeight = "400px",
  className 
}: LiveLogPanelProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [autoScroll, setAutoScroll] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeFilters, setActiveFilters] = useState<Set<string>>(
    new Set(["info", "warn", "error", "debug"])
  );
  const [showFilters, setShowFilters] = useState(false);
  const logContainerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // 过滤日志
  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      const matchesSearch = log.message.toLowerCase().includes(searchTerm.toLowerCase()) || 
                           (log.details && JSON.stringify(log.details).toLowerCase().includes(searchTerm.toLowerCase()));
      const matchesLevel = activeFilters.has(log.level);
      return matchesSearch && matchesLevel;
    });
  }, [logs, searchTerm, activeFilters]);

  // 统计信息
  const stats = useMemo(() => {
    return {
      total: logs.length,
      error: logs.filter(l => l.level === "error").length,
      warn: logs.filter(l => l.level === "warn").length,
    };
  }, [logs]);

  // 自动滚动逻辑
  useEffect(() => {
    if (autoScroll && isExpanded && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [filteredLogs.length, autoScroll, isExpanded]);

  const handleScroll = () => {
    if (logContainerRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = logContainerRef.current;
      const isAtBottom = scrollHeight - scrollTop - clientHeight < 50;
      
      // 只有当用户向上滚动时才禁用自动滚动
      if (!isAtBottom && autoScroll) {
        setAutoScroll(false);
      }
      // 如果用户手动滚动到底部，重新启用自动滚动
      if (isAtBottom && !autoScroll) {
        setAutoScroll(true);
      }
    }
  };

  const toggleFilter = (level: string) => {
    const newFilters = new Set(activeFilters);
    if (newFilters.has(level)) {
      newFilters.delete(level);
    } else {
      newFilters.add(level);
    }
    setActiveFilters(newFilters);
  };

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      fractionalSecondDigits: 3,
    });
  };

  const getLevelIcon = (level: LogEntry["level"]) => {
    switch (level) {
      case "info":
        return <Info className="w-3.5 h-3.5 text-blue-400" />;
      case "warn":
        return <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />;
      case "error":
        return <AlertCircle className="w-3.5 h-3.5 text-red-400" />;
      case "debug":
        return <Clock className="w-3.5 h-3.5 text-slate-400" />;
      default:
        return <Info className="w-3.5 h-3.5 text-slate-400" />;
    }
  };

  const downloadLogs = () => {
    const content = logs
      .map((log) => {
        const time = formatTime(log.timestamp);
        const details = log.details ? ` ${JSON.stringify(log.details)}` : "";
        return `[${time}] [${log.level.toUpperCase()}] ${log.message}${details}`;
      })
      .join("\n");
    
    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `translation-logs-${new Date().toISOString().slice(0, 19)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={cn("flex flex-col rounded-xl overflow-hidden border border-slate-700 shadow-xl bg-[#1e1e1e]", className)}>
      {/* 顶部工具栏 */}
      <div className="flex flex-col bg-[#252526] border-b border-slate-700">
        <div 
          className="flex items-center justify-between px-4 py-3 cursor-pointer select-none hover:bg-[#2a2d2e] transition-colors"
          onClick={() => setIsExpanded(!isExpanded)}
        >
          <div className="flex items-center gap-3">
            <div className={`p-1.5 rounded-md ${stats.error > 0 ? "bg-red-900/30 text-red-400" : "bg-blue-900/30 text-blue-400"}`}>
              <Terminal className="w-4 h-4" />
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-slate-200">运行日志</span>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">{stats.total} 条记录</span>
                {stats.error > 0 && (
                  <span className="text-red-400 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span>
                    {stats.error} 错误
                  </span>
                )}
                {stats.warn > 0 && (
                  <span className="text-amber-400 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                    {stats.warn} 警告
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
             <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-slate-400 hover:text-slate-100 hover:bg-slate-700"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowFilters(!showFilters);
                }}
                title="过滤日志"
              >
                <Filter className={`w-4 h-4 ${showFilters || searchTerm || activeFilters.size < 4 ? "text-blue-400" : ""}`} />
              </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-slate-400 hover:text-slate-100 hover:bg-slate-700"
              onClick={(e) => {
                e.stopPropagation();
                downloadLogs();
              }}
              title="下载日志"
            >
              <Download className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-slate-400 hover:text-red-400 hover:bg-red-900/20"
              onClick={(e) => {
                e.stopPropagation();
                onClear?.();
              }}
              title="清空日志"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
            <div className="w-px h-4 bg-slate-700 mx-1"></div>
            {isExpanded ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </div>
        </div>

        {/* 扩展的过滤器面板 */}
        {isExpanded && showFilters && (
          <div className="px-4 py-2 bg-[#1e1e1e] border-t border-slate-800 flex flex-wrap items-center gap-4 animate-in slide-in-from-top-2 duration-200">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
              <Input 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="搜索日志内容..."
                className="h-8 pl-9 bg-[#252526] border-slate-700 text-xs text-slate-200 placeholder:text-slate-500 focus-visible:ring-1 focus-visible:ring-blue-500"
              />
              {searchTerm && (
                <button 
                  onClick={() => setSearchTerm("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            
            <div className="flex items-center gap-2 border-l border-slate-700 pl-4">
              <span className="text-xs text-slate-500 font-medium mr-1">级别:</span>
              <FilterTag 
                label="Info" 
                color="blue" 
                active={activeFilters.has("info")} 
                onClick={() => toggleFilter("info")} 
              />
              <FilterTag 
                label="Warn" 
                color="amber" 
                active={activeFilters.has("warn")} 
                onClick={() => toggleFilter("warn")} 
              />
              <FilterTag 
                label="Error" 
                color="red" 
                active={activeFilters.has("error")} 
                onClick={() => toggleFilter("error")} 
              />
              <FilterTag 
                label="Debug" 
                color="slate" 
                active={activeFilters.has("debug")} 
                onClick={() => toggleFilter("debug")} 
              />
            </div>
            
            <div className="flex-1"></div>
            
            <Button 
              variant="ghost" 
              size="sm" 
              className="h-6 text-[10px] text-slate-400 hover:text-slate-200"
              onClick={() => {
                setSearchTerm("");
                setActiveFilters(new Set(["info", "warn", "error", "debug"]));
              }}
            >
              重置
            </Button>
          </div>
        )}
      </div>

      {/* 日志内容区域 */}
      {isExpanded && (
        <div className="relative group">
          <div
            ref={logContainerRef}
            onScroll={handleScroll}
            className="overflow-y-auto font-mono text-xs bg-[#1e1e1e] scrollbar-thin scrollbar-thumb-slate-700 scrollbar-track-transparent"
            style={{ maxHeight }}
          >
            {logs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-slate-500">
                <Terminal className="w-8 h-8 mb-3 opacity-20" />
                <p>等待任务开始...</p>
              </div>
            ) : filteredLogs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-slate-500">
                <Search className="w-8 h-8 mb-3 opacity-20" />
                <p>没有匹配的日志记录</p>
                <Button 
                  variant="link" 
                  className="h-auto p-0 text-blue-400 mt-2 text-xs"
                  onClick={() => {
                    setSearchTerm("");
                    setActiveFilters(new Set(["info", "warn", "error", "debug"]));
                  }}
                >
                  清除过滤条件
                </Button>
              </div>
            ) : (
              <div className="py-2">
                {filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className={cn(
                      "px-4 py-1.5 flex items-start gap-3 hover:bg-[#2a2d2e] transition-colors border-l-2 border-transparent",
                      log.level === "error" && "border-l-red-500 bg-red-900/5",
                      log.level === "warn" && "border-l-amber-500 bg-amber-900/5",
                      log.level === "debug" && "opacity-80"
                    )}
                  >
                    <div className="flex-shrink-0 w-[85px] text-slate-500 text-[11px] font-medium pt-0.5 tracking-tight font-mono select-none">
                      {formatTime(log.timestamp)}
                    </div>
                    
                    <div className="flex-shrink-0 pt-0.5" title={log.level.toUpperCase()}>
                      {getLevelIcon(log.level)}
                    </div>
                    
                    <div className="flex-1 min-w-0 break-all">
                      <span className={cn(
                        "leading-relaxed",
                        log.level === "error" ? "text-red-300" :
                        log.level === "warn" ? "text-amber-300" :
                        log.level === "debug" ? "text-slate-400" :
                        "text-slate-300"
                      )}>
                        {log.message}
                      </span>
                      
                      {log.details && Object.keys(log.details).length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-2 text-[10px] text-slate-500 font-sans">
                          {Object.entries(log.details).map(([key, value]) => (
                            <span key={key} className="bg-[#2a2d2e] px-1.5 py-0.5 rounded border border-slate-800">
                              <span className="text-slate-400 mr-1">{key}:</span>
                              <span className="text-slate-300">{formatDetailValue(value)}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {/* 底部锚点 */}
                <div ref={bottomRef} className="h-px" />
              </div>
            )}
          </div>

          {/* 浮动操作栏：滚动到底部 */}
          {!autoScroll && logs.length > 0 && (
            <div className="absolute bottom-4 right-4 z-10 animate-in fade-in zoom-in duration-200">
              <Button 
                size="sm" 
                variant="secondary"
                className="h-8 shadow-lg bg-blue-600 hover:bg-blue-700 text-white border-none rounded-full px-3 gap-1.5"
                onClick={() => {
                  setAutoScroll(true);
                  // 强制滚动
                  if (bottomRef.current) {
                    bottomRef.current.scrollIntoView({ behavior: "smooth" });
                  }
                }}
              >
                <ArrowDown className="w-3.5 h-3.5" />
                <span className="text-xs">滚动到底部</span>
                {logs.length - filteredLogs.length > 0 && (
                   <span className="ml-1 bg-blue-800 px-1.5 rounded-full text-[10px]">New</span>
                )}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function FilterTag({ 
  label, 
  color, 
  active, 
  onClick 
}: { 
  label: string; 
  color: "blue" | "amber" | "red" | "slate"; 
  active: boolean; 
  onClick: () => void; 
}) {
  const colorClasses = {
    blue: active ? "bg-blue-500/20 text-blue-300 border-blue-500/30" : "text-slate-500 hover:text-blue-400",
    amber: active ? "bg-amber-500/20 text-amber-300 border-amber-500/30" : "text-slate-500 hover:text-amber-400",
    red: active ? "bg-red-500/20 text-red-300 border-red-500/30" : "text-slate-500 hover:text-red-400",
    slate: active ? "bg-slate-500/20 text-slate-300 border-slate-500/30" : "text-slate-500 hover:text-slate-300",
  };

  return (
    <button
      onClick={onClick}
      className={cn(
        "px-2.5 py-0.5 rounded text-[11px] font-medium border border-transparent transition-all",
        colorClasses[color]
      )}
    >
      {label}
    </button>
  );
}

function formatDetailValue(value: any): string {
  if (typeof value === "number") {
    return value.toString();
  }
  if (typeof value === "object") {
    return JSON.stringify(value); 
  }
  return String(value);
}

// 日志管理 Hook
export function useLogManager() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const idCounter = useRef(0);

  const addLog = (
    level: LogEntry["level"],
    message: string,
    details?: Record<string, any>
  ) => {
    // 限制最大日志数量，防止浏览器卡顿
    setLogs((prev) => {
      const newLog: LogEntry = {
        id: `log_${idCounter.current++}`,
        timestamp: new Date(),
        level,
        message,
        details,
      };
      
      // 保留最近 1000 条
      if (prev.length >= 1000) {
        return [...prev.slice(1), newLog];
      }
      return [...prev, newLog];
    });
  };

  const clearLogs = () => {
    setLogs([]);
  };

  return {
    logs,
    addLog,
    clearLogs,
    info: (msg: string, details?: any) => addLog("info", msg, details),
    warn: (msg: string, details?: any) => addLog("warn", msg, details),
    error: (msg: string, details?: any) => addLog("error", msg, details),
    debug: (msg: string, details?: any) => addLog("debug", msg, details),
  };
}
