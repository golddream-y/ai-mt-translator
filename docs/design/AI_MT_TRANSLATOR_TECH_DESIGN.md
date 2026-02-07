# AI MT Translator - 技术设计文档 (TDD)

## 1. 系统架构

### 1.1 总体架构图

```
┌─────────────────────────────────────────────────────────────┐
│                      用户层 (Client)                         │
│   [浏览器 Web App]  Next.js Frontend                         │
│   - 上传组件  - 配置面板  - 预览渲染器  - 下载管理器           │
└──────────────────────────┬──────────────────────────────────┘
                           │ HTTP / SSE
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                      服务层 (Server)                         │
│   [Next.js API Routes]                                      │
└────────┬───────────────────────────────────────┬────────────┘
         │                                       │
         ▼                                       ▼
┌────────────────────────┐           ┌────────────────────────┐
│   Agent核心引擎         │           │   文件/资源管理模块      │
│ (@openai/agents SDK)   │<──引用───┤ - 图片提取存               │
│ [DocumentTranslator]   │           │ - 临时文件清理           │
└────────┬───────────────┘           │ - ZIP 打包              │
         │                           └────────────────────────┘
         │ 编排调用
         ▼
┌─────────────────────────────────────────────────────────────┐
│                      工具/能力层 (Tools)                     │
│ ┌──────────────┐  ┌──────────────┐  ┌──────────────┐        │
│ │ PDF解析器     │  │ 文本处理器     │  │ LLM 客户端    │        │
│ │ - LocalParser│  │ - TextChunker│  │ - Translator │        │
│ │ - VisionParse│  │ - HTMLBuilder│  │ - Analyzer   │        │
│ └──────────────┘  └──────────────┘  └──────────────┘        │
└──────────────────────────┬──────────────────────────────────┘
                           │ 外部 API 调用
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                      基础设施层 (Infra)                      │
│ [阿里云百炼 / 火山引擎] (OpenAI Compatible API)                │
│ - Qwen-Max (Translation)                                    │
│ - Qwen-VL-Max (Vision)                                      │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. 技术栈选型

| 模块 | 技术选型 | 说明 |
|------|----------|------|
| **Web 框架** | **Next.js 14+ (App Router)** | 全栈框架，支持流式响应 (SSE) 和 API Routes。 |
| **语言** | **TypeScript** | 强类型支持，提高代码可维护性。 |
| **Agent 框架** | **@openai/agents** | 轻量级 Agent 编排，支持工具定义和流程控制。需配置自定义 Model Provider 接入百炼/火山引擎。 |
| **PDF 处理** | **pdf-lib / pdf-parse** | 基础 PDF 操作和简单文本提取。 |
| **PDF 渲染** | **pdfjs-dist + canvas** | 后端将 PDF 页面渲染为图片（PNG, 150-200 DPI），供多模态模型使用。 |
| **UI 组件库** | **shadcn/ui + Tailwind CSS** | 快速构建美观的配置面板和进度条。 |
| **状态管理** | **Zustand** | 简单易用的前端状态管理。 |
| **Markdown** | **react-markdown / remark** | 前端 Markdown 渲染和预览。 |

---

## 3. 核心模块设计

### 3.1 PDF 解析引擎（混合策略）

设计一个 `PDFParserFactory`，根据策略分发处理：

- **Analyzer (预检)**：
  - 加载 PDF 前 N 页。
  - 使用启发式规则（图片数量 > 阈值, 文本密度 < 阈值）快速打标签。
  - 返回 `PageComplexity[]` 数组。

- **Strategies (策略模式)**：
  - `LocalStrategy`: 使用 `pdf-parse` 提取纯文本。速度快，丢失排版。
  - `VisionStrategy`:
    1. 将 PDF 页面渲染为高清图片：
       - 使用 `pdfjs-dist` + `node-canvas` 在 Node.js 环境渲染
       - 分辨率：150-200 DPI（平衡清晰度与文件大小）
       - 格式：JPEG（quality=85）或 PNG
       - 单页图片大小控制在 500KB-1MB
    2. 调用 Vision LLM (如 qwen-vl-max)，传入 Prompt：
       ```
       请分析这个文档页面，提取所有文本内容并保持原有结构。
       输出格式要求：Markdown
       - 标题使用 #、## 等标记
       - 表格使用 Markdown 表格语法
       - 列表使用 - 或 1. 标记
       - 保留段落分隔
       ```
    3. 返回结构化 Markdown 文本。

- **Router (路由)**：
  - 根据用户配置 (`auto` | `fast` | `vision`) 和检测结果，决定每页使用哪种策略。

### 3.2 Agent 设计

**Agent 名称**: `DocumentTranslator`

**Tools 定义**:
1. `analyze_pdf_range`: 分析指定页码范围的复杂度。
2. `parse_page_local`: 本地解析指定页码。
3. `parse_page_vision`: 视觉解析指定页码。
4. `translate_text_chunk`: 翻译文本块。

**Workflow**:
虽然使用 `@openai/agents`，但在本场景下流程相对固定，可采用 **"直通式工作流"** 而非完全自主决策，以提高稳定性：
1. **Init**: 接收文件和配置。
2. **Analysis**: (可选) 如果用户未确认模式，先运行分析工具。
3. **Execution Loop**:
   - 并行处理页面解析 (Batch Processing)。
   - 文本流汇聚 -> `TextChunker` (分块)。
   - 并行分发翻译任务 (Rate Limit Controlled)。
   - 结果收集 -> `ResultBuilder`。

### 3.3 翻译流水线

```typescript
interface TranslationTask {
    chunks: TextChunk[];
    concurrency: number;
}

// 核心类: TranslationPipeline
class TranslationPipeline {
    // 文本切分：支持段落优先，句子兜底
    chunkText(text: string, options: ChunkOptions): TextChunk[] { ... }

    // 并发控制器：使用 p-limit 或类似机制限制并发数
    async execute(task: TranslationTask, onProgress: (p) => void) {
        const limit = pLimit(task.concurrency);
        // ...
    }

    // 上下文注入：将领域背景 (Document Context) 注入到 System Prompt
    buildPrompt(chunk: string, context: string): string { ... }
}
```

---

## 4. API 接口设计

### 4.1 文件上传与分析

`POST /api/analyze`
- **Request**: `FormData` (file)
- **Response**:
  ```json
  {
    "totalPages": 42,
    "previewAnalysis": [
      { "page": 1, "complexity": "high", "hasImages": true, "reason": "detected table" },
      { "page": 2, "complexity": "low", "hasImages": false, "reason": "text only" }
    ]
  }
  ```

### 4.2 启动翻译 (SSE)

`POST /api/translate`
- **Request**:
  ```json
  {
    "filePath": "temp/uploads/xxx.pdf",
    "config": {
      "mode": "auto",
      "targetLang": "zh-CN",
      "domainContext": "Java Concurrency",
      "models": { ... }
    }
  }
  ```
- **Response**: Server-Sent Events (Stream)
  - `event: progress`, data: `{ "stage": "parsing", "page": 5, "percentage": 10 }`
  - `event: progress`, data: `{ "stage": "translating", "chunk": 8, "percentage": 45 }`
  - `event: completed`, data: `{ "resultUrl": "/api/download/xxx" }`
  - `event: error`, data: `{ "message": "API Quota Exceeded" }`

---

## 5. 数据存储设计

本系统为无状态/轻状态设计，主要依赖文件系统：

- **上传目录**: `/tmp/ai-mt-translator/uploads/`
- **处理中目录**: `/tmp/ai-mt-translator/processing/{taskId}/`
  - `images/`: 提取的图片资源
  - `pages/`: 中间解析结果
- **输出目录**: `/output/{taskId}/`
  - `result.md`
  - `result.html`
  - `result.txt`
  - `images/` (复制过来的图片)

*注：设置定时任务 (Cron) 清理超过 24 小时的临时文件。*

---

## 6. 环境变量配置 (.env)

应遵循"按能力命名"原则，而非厂商命名：

```bash
# ============================================================
# Translation Model (文本翻译)
# ============================================================
TRANSLATION_MODEL_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
TRANSLATION_MODEL_API_KEY=sk-xxx
TRANSLATION_MODEL_NAME=qwen-max

# ============================================================
# Vision Model (复杂页面理解/OCR)
# ============================================================
VISION_MODEL_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
VISION_MODEL_API_KEY=sk-xxx
VISION_MODEL_NAME=qwen-vl-max

# ============================================================
# Agent Model (可选，用于 @openai/agents 编排推理)
# 如果不配置，默认使用 Translation Model
# ============================================================
AGENT_MODEL_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
AGENT_MODEL_API_KEY=sk-xxx
AGENT_MODEL_NAME=qwen-plus

# ============================================================
# 默认翻译配置
# ============================================================
DEFAULT_SOURCE_LANGUAGE=auto          # auto | en | zh | ja | ko | ...
DEFAULT_TARGET_LANGUAGE=zh-CN         # zh-CN | en | ja | ko | ...
DEFAULT_PARSE_MODE=auto               # auto | fast | vision
DEFAULT_DOMAIN_CONTEXT=通用            # 预设领域

# ============================================================
# 分块与并发配置
# ============================================================
DEFAULT_CHUNK_MIN_SIZE=500
DEFAULT_CHUNK_MAX_SIZE=800
DEFAULT_CHUNK_OVERLAP=50
DEFAULT_CONCURRENT_WORKERS=3
DEFAULT_MAX_RETRIES=3
DEFAULT_RETRY_DELAY_BASE=5            # 秒

# ============================================================
# 系统限制
# ============================================================
MAX_FILE_SIZE_MB=50
MAX_PAGE_COUNT=200
PREVIEW_PAGE_COUNT=5                  # 预检分析的页数

# ============================================================
# 临时文件管理
# ============================================================
TEMP_DIR=/tmp/ai-mt-translator
OUTPUT_DIR=./output
CLEANUP_AFTER_HOURS=24                # 自动清理超过N小时的临时文件
```

---

## 7. 自定义 Model Provider 配置

由于 `@openai/agents` 默认使用 OpenAI API，需要配置自定义 provider 以接入百炼/火山引擎：

```typescript
// lib/llm/customProvider.ts
import { OpenAI } from 'openai';

// 创建兼容 OpenAI 协议的客户端
export function createLLMClient(config: {
  baseURL: string;
  apiKey: string;
}) {
  return new OpenAI({
    baseURL: config.baseURL,
    apiKey: config.apiKey,
  });
}

// Agent 使用的模型配置
export const agentModelConfig = {
  model: process.env.AGENT_MODEL_NAME || process.env.TRANSLATION_MODEL_NAME,
  client: createLLMClient({
    baseURL: process.env.AGENT_MODEL_BASE_URL || process.env.TRANSLATION_MODEL_BASE_URL!,
    apiKey: process.env.AGENT_MODEL_API_KEY || process.env.TRANSLATION_MODEL_API_KEY!,
  }),
};
```

---

## 8. 错误处理与重试策略

### 8.1 错误分类

| 错误类型 | HTTP Code | 处理策略 |
|---------|-----------|---------|
| **速率限制** | 429 | 指数退避重试，最多3次，间隔 5s → 10s → 20s |
| **服务过载** | 503 | 等待 30s 后重试 |
| **认证失败** | 401/403 | 立即终止，提示用户检查 API Key |
| **余额不足** | 402 | 立即终止，提示用户充值 |
| **请求超时** | - | 重试2次，超时时间递增 |
| **内容过滤** | 400 | 跳过当前块，标记为"内容审核未通过" |

### 8.2 重试实现

```typescript
// lib/utils/retry.ts
async function withRetry<T>(
  fn: () => Promise<T>,
  options: {
    maxRetries: number;
    baseDelay: number;
    onRetry?: (attempt: number, error: Error) => void;
  }
): Promise<T> {
  let lastError: Error;
  for (let attempt = 1; attempt <= options.maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      if (isNonRetryableError(error)) throw error;
      
      const delay = options.baseDelay * Math.pow(2, attempt - 1);
      options.onRetry?.(attempt, lastError);
      await sleep(delay * 1000);
    }
  }
  throw lastError!;
}
```

---

## 9. 日志设计

### 9.1 日志级别

- **INFO**: 任务启动/完成、页面处理进度
- **WARN**: 重试发生、非关键错误
- **ERROR**: 任务失败、API 异常

### 9.2 日志格式

```json
{
  "timestamp": "2026-01-31T10:30:00.000Z",
  "level": "INFO",
  "taskId": "task_abc123",
  "stage": "translating",
  "message": "Chunk 5/20 completed",
  "metadata": {
    "page": 3,
    "chunkIndex": 5,
    "duration": 2.3,
    "model": "qwen-max"
  }
}
```

### 9.3 前端日志展示

翻译进度界面提供"日志控制台"区域，实时展示处理过程，便于用户了解进度和排查问题。

---

## 10. 部署设计

### 10.1 本地开发
- `npm run dev` 启动 Next.js 开发服务器。
- 本地文件系统直接读写。

### 10.2 Docker 部署 (推荐)
- 构建镜像：`Node 18-alpine`。
- 挂载卷 (Volume)：映射 `/tmp/ai-mt-translator` 和 `/output` 目录，确保容器重启数据不丢失（虽然是临时数据，但有助于排错）。
- 端口暴露：`3000`。

### 10.3 Vercel 部署 (受限)
- *注意*：Vercel 的 Serverless Functions 有执行时长限制 (通常 10s-60s)。
- *方案*：对于长文档翻译，Vercel 可能超时。建议使用 Docker 部署在 VPS/云服务器上，或者使用 Vercel 的 Edge Functions 配合队列（架构复杂度会增加，MVP 不推荐）。**MVP 推荐传统的 Docker/PM2 部署。**
