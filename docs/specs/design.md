# 设计文档

## 概述

AI MT Translator 是一个基于 Next.js 14+ 的 Web 应用程序，采用 App Router 和 TypeScript 构建。系统使用混合解析策略处理复杂 PDF 文档，结合本地文本提取（pdf-parse）和多模态视觉模型（通过 @openai/agents SDK）实现高质量翻译。

### 核心设计原则

1. **无状态架构**: 使用文件系统而非数据库，简化部署和扩展
2. **混合解析**: 根据页面复杂度智能选择快速模式或精确模式
3. **流式反馈**: 使用 SSE 提供实时进度更新；可选按块推送译文内容（实时翻译预览），便于及早发现问题
4. **容错设计**: 指数退避重试、优雅降级和清晰的错误消息
5. **模块化**: 清晰的组件边界，便于测试和维护

### 技术栈

- **框架**: Next.js 14+ (App Router) + TypeScript
- **Agent 框架**: @openai/agents SDK
- **PDF 处理**: pdf-lib, pdf-parse, pdfjs-dist, canvas
- **UI 组件**: shadcn/ui + Tailwind CSS
- **状态管理**: Zustand
- **Markdown 渲染**: react-markdown
- **运行时**: Node.js 18+

## 架构

### 系统架构图

```mermaid
graph TB
    subgraph "客户端层"
        UI[React UI Components]
        Store[Zustand Store]
    end
    
    subgraph "API 层"
        AnalyzeAPI[/api/analyze]
        TranslateAPI[/api/translate]
    end
    
    subgraph "服务层"
        FileValidator[File Validator]
        ComplexityAnalyzer[Complexity Analyzer]
        PDFProcessor[PDF Processor]
        TranslationEngine[Translation Engine]
        AgentOrchestrator[Agent Orchestrator]
    end
    
    subgraph "存储层"
        TempFS[Temp File System]
        OutputFS[Output File System]
    end
    
    subgraph "外部服务"
        TranslationAPI[Translation LLM API]
        VisionAPI[Vision LLM API]
    end
    
    UI --> Store
    UI --> AnalyzeAPI
    UI --> TranslateAPI
    
    AnalyzeAPI --> FileValidator
    AnalyzeAPI --> ComplexityAnalyzer
    
    TranslateAPI --> PDFProcessor
    TranslateAPI --> TranslationEngine
    
    ComplexityAnalyzer --> PDFProcessor
    PDFProcessor --> TempFS
    
    TranslationEngine --> AgentOrchestrator
    AgentOrchestrator --> TranslationAPI
    AgentOrchestrator --> VisionAPI
    
    TranslationEngine --> OutputFS
```

### 数据流

1. **上传与分析流程**:
   ```
   用户上传 PDF → FileValidator 验证 → ComplexityAnalyzer 分析前5页 
   → 生成复杂度报告 → 返回给用户
   ```

2. **翻译执行流程**:
   ```
   用户提交配置 → PDFProcessor 解析所有页面 → 提取文本和图像 
   → TranslationEngine 分块 → AgentOrchestrator 并发翻译 
   → 实时推送进度 → 生成多格式输出 → 返回结果路径
   ```
   - **实时翻译预览**：翻译过程中除进度外，可选择性推送每块译文（SSE 事件 `chunk-complete`），前端按文档顺序展示，便于及早发现残句、术语等问题。详见 [功能方案：实时翻译预览](features/REAL_TIME_TRANSLATION_PREVIEW.md)。
   - **翻译调试/复盘日志**：可选按任务将每块的模型输入（原文、prompt 片段）与输出（原始译文）写入 `output/<taskId>/translation-debug.json`，便于事后复盘定位未译、残句等问题。详见 [功能方案：翻译调试/复盘日志](features/TRANSLATION_DEBUG_LOG.md)。

### 目录结构


```
ai-mt-translator/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── analyze/
│   │   │   │   └── route.ts          # 文件分析 API
│   │   │   └── translate/
│   │   │       └── route.ts          # 翻译执行 API (SSE)
│   │   ├── layout.tsx                # 根布局
│   │   └── page.tsx                  # 主页面
│   ├── components/
│   │   ├── ui/                       # shadcn/ui 组件
│   │   ├── FileUploader.tsx          # 文件上传组件
│   │   ├── ComplexityReport.tsx      # 复杂度报告组件
│   │   ├── TranslationConfig.tsx     # 翻译配置表单
│   │   ├── ProgressMonitor.tsx       # 进度监控组件
│   │   └── ResultPreview.tsx         # 结果预览组件
│   ├── lib/
│   │   ├── pdf/
│   │   │   ├── validator.ts          # PDF 验证逻辑
│   │   │   ├── analyzer.ts           # 复杂度分析逻辑
│   │   │   ├── processor.ts          # PDF 处理逻辑
│   │   │   └── renderer.ts           # 页面渲染为图像
│   │   ├── translation/
│   │   │   ├── engine.ts             # 翻译引擎
│   │   │   ├── chunker.ts            # 文本分块逻辑
│   │   │   ├── orchestrator.ts       # Agent 协调器
│   │   │   └── retry.ts              # 重试逻辑
│   │   ├── output/
│   │   │   ├── markdown.ts           # Markdown 生成器
│   │   │   ├── html.ts               # HTML 生成器
│   │   │   └── zipper.ts             # ZIP 打包器
│   │   ├── storage/
│   │   │   ├── temp.ts               # 临时文件管理
│   │   │   └── cleanup.ts            # 文件清理逻辑
│   │   └── config/
│   │       ├── env.ts                # 环境配置加载
│   │       └── models.ts             # 模型配置
│   ├── store/
│   │   └── useTranslationStore.ts    # Zustand 状态管理
│   └── types/
│       ├── pdf.ts                    # PDF 相关类型
│       ├── translation.ts            # 翻译相关类型
│       └── api.ts                    # API 相关类型
├── temp/                             # 临时文件目录（挂载卷）
│   ├── uploads/
│   ├── processing/
│   └── images/
├── output/                           # 输出文件目录（挂载卷）
├── Dockerfile
├── docker-compose.yml
└── .env.example
```

## 组件和接口

### 1. FileValidator (文件验证器)

**职责**: 验证上传的 PDF 文件是否符合系统要求

**接口**:
```typescript
interface FileValidator {
  validate(file: File): Promise<ValidationResult>;
}

interface ValidationResult {
  valid: boolean;
  error?: ValidationError;
  metadata?: {
    pageCount: number;
    fileSize: number;
    isEncrypted: boolean;
  };
}

enum ValidationError {
  FILE_TOO_LARGE = "FILE_TOO_LARGE",
  TOO_MANY_PAGES = "TOO_MANY_PAGES",
  ENCRYPTED_PDF = "ENCRYPTED_PDF",
  CORRUPTED_FILE = "CORRUPTED_FILE",
  INVALID_FORMAT = "INVALID_FORMAT"
}
```

**实现要点**:
- 使用 pdf-lib 检查文件格式和加密状态
- 检查文件大小（最大 50MB）
- 检查页数（最大 200 页）
- 在 10 秒内完成验证

### 2. ComplexityAnalyzer (复杂度分析器)

**职责**: 分析 PDF 页面的复杂度，确定推荐的解析模式

**接口**:
```typescript
interface ComplexityAnalyzer {
  analyze(pdfPath: string, maxPages?: number): Promise<ComplexityReport>;
}

interface ComplexityReport {
  totalPages: number;
  analyzedPages: number;
  pageComplexity: PageComplexity[];
  recommendation: ParseMode;
  statistics: {
    simplePages: number;
    complexPages: number;
  };
}

interface PageComplexity {
  pageNumber: number;
  complexity: "simple" | "complex";
  reasons: string[];  // 例如: ["multi-column", "tables", "images"]
  recommendedMode: ParseMode;
}

enum ParseMode {
  AUTO = "auto",
  FAST = "fast",
  PRECISION = "precision"
}
```

**复杂度判断标准**:
- **简单页面**: 单栏文本，无表格，少于 2 张图像
- **复杂页面**: 多栏布局、包含表格、超过 2 张图像、复杂排版

**实现要点**:
- 默认分析前 5 页
- 使用 pdfjs-dist 提取页面结构信息
- 检测文本流方向、图像数量、表格存在性
- 在 10 秒内完成分析

### 3. PDFProcessor (PDF 处理器)

**职责**: 根据解析模式提取 PDF 内容（文本和图像）

**接口**:
```typescript
interface PDFProcessor {
  process(
    pdfPath: string,
    mode: ParseMode,
    complexityReport?: ComplexityReport
  ): Promise<ProcessedDocument>;
}

interface ProcessedDocument {
  pages: ProcessedPage[];
  images: ExtractedImage[];
  metadata: DocumentMetadata;
}

interface ProcessedPage {
  pageNumber: number;
  text: string;
  parseMode: "fast" | "precision";
  imageRefs: string[];  // 图像文件名引用
}

interface ExtractedImage {
  filename: string;
  path: string;
  pageNumber: number;
  format: "png" | "jpeg";
}

interface DocumentMetadata {
  totalPages: number;
  detectedLanguage: string;
  languageConfidence: number;
}
```

**实现要点**:
- **快速模式**: 使用 pdf-parse 提取纯文本
- **精确模式**: 使用 canvas 将页面渲染为图像（150-200 DPI），然后调用视觉模型
- **自动模式**: 根据 ComplexityReport 为每页选择模式
- 提取所有嵌入图像并保存到临时目录
- 使用 language detection 库检测源语言

### 4. TextChunker (文本分块器)

**职责**: 将提取的文本智能分割为适合翻译的块

**接口**:
```typescript
interface TextChunker {
  chunk(text: string, options: ChunkOptions): TextChunk[];
}

interface ChunkOptions {
  minSize: number;      // 默认 500
  maxSize: number;      // 默认 800
  overlap: number;      // 默认 50
}

interface TextChunk {
  id: string;
  text: string;
  startIndex: number;
  endIndex: number;
  pageNumber?: number;
}
```

**分块策略**:
1. 优先在段落边界分割（双换行符）
2. 其次在句子边界分割（句号、问号、感叹号）
3. 保持相邻块之间的重叠以保持上下文
4. 单个段落超过最大大小时，在句子边界强制分割

### 5. AgentOrchestrator (Agent 协调器)

**职责**: 使用 @openai/agents SDK 协调并发翻译任务

**接口**:
```typescript
interface AgentOrchestrator {
  translate(
    chunks: TextChunk[],
    config: TranslationConfig,
    onProgress: ProgressCallback
  ): Promise<TranslationResult[]>;
  
  cancel(): void;
}

interface TranslationConfig {
  sourceLanguage: string;
  targetLanguage: string;
  domainContext: string;
  translationModel: ModelConfig;
  visionModel: ModelConfig;
  concurrency: number;
  maxRetries: number;
}

interface ModelConfig {
  baseURL: string;
  apiKey: string;
  modelName: string;
}

interface TranslationResult {
  chunkId: string;
  translatedText: string;
  status: "success" | "failed" | "skipped";
  error?: string;
}

type ProgressCallback = (progress: TranslationProgress) => void;

interface TranslationProgress {
  completedChunks: number;
  totalChunks: number;
  currentPage: number;
  percentage: number;
  eta: number;  // 秒
  currentMode: "fast" | "precision";
}
```

**实现要点**:
- 使用 @openai/agents SDK 创建翻译 agent
- 实现并发控制（使用 p-limit 或类似库）
- 实现速率限制（使用 bottleneck 或类似库）
- 支持任务取消
- 实时计算 ETA

### 6. RetryHandler (重试处理器)

**职责**: 处理 API 调用失败和重试逻辑

**接口**:
```typescript
interface RetryHandler {
  execute<T>(
    fn: () => Promise<T>,
    options: RetryOptions
  ): Promise<T>;
}

interface RetryOptions {
  maxRetries: number;
  initialDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
  retryableErrors: ErrorCode[];
}

enum ErrorCode {
  RATE_LIMIT = 429,
  SERVICE_OVERLOAD = 503,
  TIMEOUT = 408,
  AUTH_FAILED = 401,
  FORBIDDEN = 403,
  QUOTA_EXCEEDED = 402,
  CONTENT_FILTERED = 400
}
```

**重试策略**:
- **429 (速率限制)**: 指数退避，最多 3 次
- **503 (服务过载)**: 等待并重试，最多 3 次
- **408 (超时)**: 递增超时时间重试，最多 3 次
- **401/403 (认证失败)**: 立即失败，不重试
- **402 (配额超限)**: 立即失败，不重试
- **400 (内容过滤)**: 跳过该块，标记为 skipped

**指数退避公式**:
```
delay = min(initialDelay * (backoffMultiplier ^ attempt), maxDelay)
```

### 7. OutputGenerator (输出生成器)

**职责**: 生成多种格式的翻译输出

**接口**:
```typescript
interface OutputGenerator {
  generateMarkdown(
    results: TranslationResult[],
    images: ExtractedImage[]
  ): string;
  
  generateHTML(markdown: string): string;
  
  generatePlainText(markdown: string): string;
  
  createZipPackage(
    taskId: string,
    markdown: string,
    html: string,
    plainText: string,
    images: ExtractedImage[]
  ): Promise<string>;  // 返回 ZIP 文件路径
}
```

**Markdown 格式规范**:
- 保留原文档的标题层级（#, ##, ###）
- 保留列表格式（有序和无序）
- 保留表格格式（使用 Markdown 表格语法）
- 图像引用格式: `![Image description](./images/image_001.png)`
- 在文档开头添加元数据（源语言、目标语言、翻译时间）

**HTML 格式规范**:
- 使用 react-markdown 转换 Markdown 为 HTML
- 应用基础样式（字体、间距、颜色）
- 确保图像路径正确
- 添加响应式设计支持

### 8. TempFileManager (临时文件管理器)

**职责**: 管理临时文件的创建、存储和清理

**接口**:
```typescript
interface TempFileManager {
  createTaskDirectory(taskId: string): Promise<TaskDirectories>;
  
  saveUploadedFile(file: File, taskId: string): Promise<string>;
  
  saveExtractedImage(
    imageData: Buffer,
    taskId: string,
    pageNumber: number,
    index: number
  ): Promise<string>;
  
  cleanup(olderThan: number): Promise<CleanupResult>;
}

interface TaskDirectories {
  upload: string;
  processing: string;
  images: string;
  output: string;
}

interface CleanupResult {
  deletedFiles: number;
  freedSpace: number;  // 字节
}
```

**文件组织结构**:
```
temp/
├── {taskId}/
│   ├── upload/
│   │   └── original.pdf
│   ├── processing/
│   │   └── extracted_text.txt
│   └── images/
│       ├── page_001_img_001.png
│       └── page_002_img_001.png
output/
└── {taskId}/
    ├── translation.md
    ├── translation.html
    ├── translation.txt
    ├── images/
    │   └── ...
    └── result.zip
```

**清理策略**:
- 每小时运行一次清理任务
- 删除超过 24 小时的文件
- 保留正在处理的任务文件
- 记录清理日志

### 9. MarkdownProcessor (Markdown 处理器)

**职责**: 处理 Markdown 输入文件，提取图片和统计信息

**接口**:
```typescript
interface MarkdownProcessor {
  process(
    markdownPath: string,
    outputDir: string,
    sendLog?: LogCallback,
    imageTranslationConfig?: ImageTranslationConfig,
    translationPrompt?: string,
    visionModel?: ModelConfig
  ): Promise<ProcessedMarkdown>;

  analyzeMarkdown(content: string): MarkdownAnalysis;
  
  extractImageInfo(content: string): MarkdownImage[];
}

interface MarkdownAnalysis {
  totalLines: number;
  imageCount: number;
  estimatedPages: number;
}

interface ProcessedMarkdown {
  content: string;
  originalContent: string;
  images: MarkdownImage[];
  metadata: {
    imageCount: number;
    downloadedCount: number;
    failedCount: number;
  };
}
```

**实现要点**:
- 识别 `![alt](url)` 格式的图片
- 下载远程图片到本地临时目录
- 估算页数（50行/页）
- 支持与 ImageTranslator 集成

## 数据模型

### 环境配置模型

```typescript
interface EnvironmentConfig {
  // 翻译模型配置
  translation: {
    baseURL: string;
    apiKey: string;
    modelName: string;
  };
  
  // 视觉模型配置
  vision: {
    baseURL: string;
    apiKey: string;
    modelName: string;
  };
  
  // Agent 模型配置（可选）
  agent?: {
    baseURL: string;
    apiKey: string;
    modelName: string;
  };
  
  // 默认设置
  defaults: {
    sourceLanguage: string;
    targetLanguage: string;
    parseMode: ParseMode;
    domainContext: string;
  };
  
  // 分块参数
  chunking: {
    minSize: number;
    maxSize: number;
    overlap: number;
  };
  
  // 并发参数
  concurrency: {
    maxConcurrent: number;
    rateLimit: number;  // 每秒请求数
  };
  
  // 系统限制
  limits: {
    maxFileSize: number;      // 字节
    maxPages: number;
    previewPages: number;
  };
  
  // 临时文件设置
  storage: {
    tempDir: string;
    outputDir: string;
    cleanupInterval: number;  // 小时
    retentionPeriod: number;  // 小时
  };
}
```

### 前端状态模型

```typescript
interface TranslationStore {
  // 上传状态
  uploadState: {
    file: File | null;
    validationResult: ValidationResult | null;
    isValidating: boolean;
  };
  
  // 分析状态
  analysisState: {
    report: ComplexityReport | null;
    isAnalyzing: boolean;
    images: Array<{
      url: string;
      alt: string;
      filename: string;
    }>;
  };
  
  // 配置状态
  configState: {
    sourceLanguage: string;
    targetLanguage: string;
    domainContext: string;
    parseMode: ParseMode;
    translationModel: string;
    visionModel: string;
    advancedOptions: {
      chunkSize: number;
      overlap: number;
      concurrency: number;
    };
    imageTranslation: {
      mode: "disabled" | "manual" | "auto";
      selectedImages: string[];
      autoDetectMinLength: number;
      apiKey?: string;
      endpoint?: string;
      model?: string;
      size?: string;
      enabled: boolean;
    };
  };
  
  // 翻译状态
  translationState: {
    taskId: string | null;
    isTranslating: boolean;
    progress: TranslationProgress | null;
    error: string | null;
  };
  
  // 结果状态
  resultState: {
    markdown: string | null;
    html: string | null;
    zipPath: string | null;
  };
  
  // Actions
  setFile: (file: File) => void;
  setValidationResult: (result: ValidationResult) => void;
  setAnalysisReport: (report: ComplexityReport, images?: any[]) => void;
  updateConfig: (config: Partial<ConfigState>) => void;
  startTranslation: () => void;
  updateProgress: (progress: TranslationProgress) => void;
  setResult: (result: ResultState) => void;
  cancelTranslation: () => void;
  reset: () => void;
}
```

### API 请求/响应模型

```typescript
// POST /api/analyze
interface AnalyzeRequest {
  file: FormData;  // PDF 文件
}

interface AnalyzeResponse {
  success: boolean;
  taskId: string;
  validation: ValidationResult;
  complexity: ComplexityReport;
  detectedLanguage: string;
  markdownInfo?: {
    images: Array<{
      url: string;
      alt: string;
      filename: string;
    }>;
  };
}

// POST /api/translate
interface TranslateRequest {
  taskId: string;
  config: {
    sourceLanguage: string;
    targetLanguage: string;
    domainContext: string;
    parseMode: ParseMode;
    translationModel: string;
    visionModel: string;
    chunkSize: number;
    overlap: number;
    concurrency: number;
    imageTranslation?: {
      mode: "disabled" | "manual" | "auto";
      selectedImages: string[];
      autoDetectMinLength: number;
      apiKey?: string;
      endpoint?: string;
      model?: string;
      size?: string;
      enabled?: boolean;
    };
  };
}

// GET /api/config
interface ClientConfig {
  models: {
    translation: ModelOption;
    vision: ModelOption;
    agent?: ModelOption;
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

interface ModelOption {
  name: string;
  label: string;
}

// SSE 事件类型
type TranslateEvent = 
  | { type: "progress"; data: TranslationProgress }
  | { type: "complete"; data: TranslateCompleteData }
  | { type: "error"; data: { message: string; code: string } };

interface TranslateCompleteData {
  taskId: string;
  outputPaths: {
    markdown: string;
    html: string;
    plainText: string;
    zip: string;
  };
  statistics: {
    totalPages: number;
    totalChunks: number;
    successfulChunks: number;
    failedChunks: number;
    skippedChunks: number;
    duration: number;  // 秒
  };
}
```


## 正确性属性

属性是一个特征或行为，应该在系统的所有有效执行中保持为真——本质上是关于系统应该做什么的形式化陈述。属性作为人类可读规范和机器可验证正确性保证之间的桥梁。

### 属性 1: 文件验证拒绝无效文件

*对于任何* 上传的文件，如果文件大小超过 50MB、页数超过 200 页、文件已加密或文件损坏，验证器应该拒绝该文件并返回相应的错误代码

**验证需求: 1.2, 1.3, 1.4, 1.5**

### 属性 2: 文件验证接受有效文件

*对于任何* 有效的 PDF 文件（大小 ≤ 50MB，页数 ≤ 200，未加密，格式正确），验证器应该接受该文件并返回文件元数据（页数、大小）

**验证需求: 1.1, 1.6**

### 属性 3: 复杂度分析器正确分类页面

*对于任何* PDF 页面，如果页面包含多栏布局、表格或超过 2 张图像，分析器应该将其标记为复杂页面；如果页面仅包含简单文本和少于 2 张图像，应该将其标记为简单页面

**验证需求: 2.3, 2.4**

### 属性 4: 复杂度统计准确性

*对于任何* 复杂度报告，简单页面数量加上复杂页面数量应该等于分析的总页数

**验证需求: 2.6**

### 属性 5: 自动模式根据复杂度选择解析方法

*对于任何* 在自动模式下处理的 PDF 页面，如果页面被标记为简单，应该使用本地文本提取；如果页面被标记为复杂，应该使用视觉模型分析

**验证需求: 4.1, 4.2**

### 属性 6: 固定模式使用一致的解析方法

*对于任何* 在快速模式或精确模式下处理的 PDF，所有页面应该使用相同的解析方法（快速模式使用本地文本提取，精确模式使用视觉模型）

**验证需求: 4.3, 4.4**

### 属性 7: 图像提取完整性

*对于任何* 包含嵌入图像的 PDF，处理器应该提取所有图像并保存到临时目录，且输出的 Markdown 中应该包含对应数量的图像引用

**验证需求: 4.5, 4.6**

### 属性 8: 文本分块大小约束

*对于任何* 提取的文本，所有生成的文本块（除了最后一个块）的大小应该在配置的最小值和最大值之间（默认 500-800 字符）

**验证需求: 5.1**

### 属性 9: 文本分块保持段落完整性

*对于任何* 生成的文本块，块的结束位置应该在段落边界或句子边界，不应该在句子中间分割（除非单个句子超过最大块大小）

**验证需求: 5.2, 5.4**

### 属性 10: 相邻文本块重叠

*对于任何* 两个相邻的文本块，第一个块的结尾部分应该与第二个块的开头部分重叠，重叠长度应该等于配置的重叠值

**验证需求: 5.3**

### 属性 11: 文本分块覆盖完整性

*对于任何* 原始文本和其生成的文本块序列，将所有块的文本（去除重叠部分）连接起来应该覆盖原始文本的所有内容

**验证需求: 5.1, 5.2, 5.3**

### 属性 12: 可重试错误执行重试

*对于任何* API 调用返回可重试错误（429, 503, 408），重试处理器应该按照配置的策略重试（指数退避或递增超时），最多重试配置的次数

**验证需求: 8.1, 8.2, 8.5**

### 属性 13: 不可重试错误立即失败

*对于任何* API 调用返回不可重试错误（401, 403, 402），重试处理器应该立即失败，不执行任何重试

**验证需求: 8.3, 8.4**

### 属性 14: 内容过滤错误跳过块

*对于任何* API 调用返回 400 错误（内容过滤），系统应该跳过该文本块，将其标记为 "skipped"，并继续处理下一个块

**验证需求: 8.6**

### 属性 15: 错误代码映射到用户消息

*对于任何* 错误代码（429, 503, 401, 403, 402, 408, 400），系统应该有对应的用户友好错误消息

**验证需求: 8.7**

### 属性 16: 输出生成器生成所有格式

*对于任何* 翻译结果，输出生成器应该生成三种格式的输出：Markdown、HTML 和纯文本，且所有格式应该包含相同的翻译内容

**验证需求: 9.1, 9.2, 9.3**

### 属性 17: Markdown 到 HTML 转换保持结构

*对于任何* 有效的 Markdown 文本，转换为 HTML 后再解析应该保持原始的结构元素（标题、列表、表格、图像引用）

**验证需求: 9.2**

### 属性 18: ZIP 包包含所有输出文件

*对于任何* 翻译任务，生成的 ZIP 包应该包含所有三种格式的输出文件和所有提取的图像文件

**验证需求: 9.5**

### 属性 19: 进度百分比单调递增

*对于任何* 翻译任务的进度更新序列，进度百分比应该单调递增，从 0 开始到 100 结束

**验证需求: 7.2**

### 属性 20: 进度完成块数不超过总块数

*对于任何* 翻译进度状态，已完成的块数应该小于或等于总块数

**验证需求: 7.2**

## 错误处理

### 错误分类

系统将错误分为以下几类：

1. **验证错误** (Validation Errors)
   - 文件大小超限
   - 页数超限
   - 加密 PDF
   - 损坏文件
   - 无效格式
   - 处理: 立即拒绝，返回 400 状态码和具体错误信息

2. **API 错误** (API Errors)
   - 429 (速率限制): 指数退避重试，最多 3 次
   - 503 (服务过载): 等待并重试，最多 3 次
   - 408 (超时): 递增超时重试，最多 3 次
   - 401/403 (认证失败): 立即失败，提示检查凭据
   - 402 (配额超限): 立即失败，提示充值
   - 400 (内容过滤): 跳过该块，标记为 skipped
   - 其他 4xx/5xx: 记录错误，标记块为 failed

3. **系统错误** (System Errors)
   - 磁盘空间不足: 拒绝新上传，返回 507 状态码
   - 内存不足: 降低并发数，记录警告
   - 文件系统错误: 记录错误，返回 500 状态码

4. **取消错误** (Cancellation)
   - 用户取消: 停止处理，保存部分结果
   - 超时取消: 记录超时，保存部分结果

### 错误恢复策略

```typescript
interface ErrorRecoveryStrategy {
  // 重试策略
  retry: {
    maxAttempts: 3;
    retryableErrors: [429, 503, 408];
    backoff: {
      initial: 1000;      // 1 秒
      multiplier: 2;
      maxDelay: 30000;    // 30 秒
    };
  };
  
  // 降级策略
  degradation: {
    // 内存不足时降低并发
    reduceConcurrency: true;
    minConcurrency: 1;
    
    // 视觉模型失败时回退到文本提取
    fallbackToFastMode: true;
  };
  
  // 部分结果保存
  partialResults: {
    enabled: true;
    saveInterval: 10;  // 每 10 个块保存一次
  };
}
```

### 错误消息设计

所有错误消息应该：
- 清晰描述问题
- 提供可操作的解决方案
- 避免技术术语（面向最终用户）
- 包含错误代码（便于调试）

示例错误消息：

```typescript
const ERROR_MESSAGES = {
  FILE_TOO_LARGE: "文件大小超过 50MB 限制。请压缩 PDF 或分割为多个文件。",
  TOO_MANY_PAGES: "文件页数超过 200 页限制。请分割为多个文件。",
  ENCRYPTED_PDF: "无法处理加密的 PDF。请先解密文件。",
  CORRUPTED_FILE: "文件已损坏或格式无效。请检查文件完整性。",
  RATE_LIMIT: "API 请求过于频繁，正在自动重试...",
  AUTH_FAILED: "API 认证失败。请检查 API 密钥配置。",
  QUOTA_EXCEEDED: "API 配额已用尽。请充值后重试。",
  CONTENT_FILTERED: "部分内容被过滤，已跳过。",
  DISK_FULL: "服务器存储空间不足。请稍后重试。",
  UNKNOWN_ERROR: "发生未知错误。请联系技术支持。"
};
```

## 测试策略

### 双重测试方法

系统测试采用单元测试和基于属性的测试相结合的方法：

- **单元测试**: 验证特定示例、边缘情况和错误条件
- **属性测试**: 验证所有输入的通用属性

两者是互补的，对于全面覆盖都是必需的。

### 单元测试重点

单元测试应该专注于：
- 演示正确行为的特定示例
- 组件之间的集成点
- 边缘情况和错误条件

避免编写过多的单元测试——基于属性的测试处理大量输入的覆盖。

### 基于属性的测试配置

- **测试库**: 使用 fast-check (TypeScript/JavaScript 的属性测试库)
- **最小迭代次数**: 每个属性测试 100 次迭代（由于随机化）
- **标签格式**: `Feature: ai-mt-translator, Property {number}: {property_text}`
- 每个正确性属性必须由单个基于属性的测试实现

### 测试覆盖目标

1. **FileValidator**
   - 单元测试: 特定的有效/无效文件示例
   - 属性测试: 属性 1, 2

2. **ComplexityAnalyzer**
   - 单元测试: 已知复杂度的示例页面
   - 属性测试: 属性 3, 4

3. **PDFProcessor**
   - 单元测试: 简单和复杂页面的示例
   - 属性测试: 属性 5, 6, 7

4. **TextChunker**
   - 单元测试: 短文本、长文本、特殊字符
   - 属性测试: 属性 8, 9, 10, 11

5. **RetryHandler**
   - 单元测试: 每种错误代码的示例
   - 属性测试: 属性 12, 13, 14, 15

6. **OutputGenerator**
   - 单元测试: 简单 Markdown 示例
   - 属性测试: 属性 16, 17, 18

7. **TranslationEngine**
   - 单元测试: 端到端翻译示例（使用模拟 API）
   - 属性测试: 属性 19, 20

### 测试数据生成

使用 fast-check 的 arbitrary 生成器：

```typescript
// PDF 文件生成器
const validPDFArbitrary = fc.record({
  size: fc.integer({ min: 1, max: 50 * 1024 * 1024 }),
  pages: fc.integer({ min: 1, max: 200 }),
  encrypted: fc.constant(false),
  valid: fc.constant(true)
});

const invalidPDFArbitrary = fc.oneof(
  fc.record({ size: fc.integer({ min: 50 * 1024 * 1024 + 1 }) }),
  fc.record({ pages: fc.integer({ min: 201 }) }),
  fc.record({ encrypted: fc.constant(true) }),
  fc.record({ valid: fc.constant(false) })
);

// 页面复杂度生成器
const simplePageArbitrary = fc.record({
  columns: fc.constant(1),
  tables: fc.constant(0),
  images: fc.integer({ min: 0, max: 1 }),
  textOnly: fc.constant(true)
});

const complexPageArbitrary = fc.oneof(
  fc.record({ columns: fc.integer({ min: 2, max: 4 }) }),
  fc.record({ tables: fc.integer({ min: 1, max: 5 }) }),
  fc.record({ images: fc.integer({ min: 2, max: 10 }) })
);

// 文本生成器
const textArbitrary = fc.string({ minLength: 100, maxLength: 10000 });

// 错误代码生成器
const retryableErrorArbitrary = fc.oneof(
  fc.constant(429),
  fc.constant(503),
  fc.constant(408)
);

const nonRetryableErrorArbitrary = fc.oneof(
  fc.constant(401),
  fc.constant(403),
  fc.constant(402)
);
```

### 集成测试

除了单元测试和属性测试，还需要以下集成测试：

1. **端到端翻译流程**
   - 上传 → 分析 → 配置 → 翻译 → 输出
   - 使用模拟的 LLM API

2. **SSE 流式传输**
   - 验证进度事件正确推送
   - 验证取消功能

3. **文件系统操作**
   - 验证临时文件创建和清理
   - 验证输出文件生成

4. **错误恢复**
   - 模拟各种 API 错误
   - 验证重试和降级行为

### 性能测试

虽然不是自动化测试的一部分，但应该手动验证：

1. 50MB 文件在 10 秒内完成上传和分析
2. 快速模式比精确模式快至少 3 倍
3. 并发翻译不超过配置的并发限制
4. 内存使用在合理范围内（< 2GB）

### 测试环境

- **开发环境**: 使用模拟的 LLM API，快速反馈
- **集成环境**: 使用真实的 LLM API，验证集成
- **Docker 环境**: 验证容器化部署


## 实现细节

### API 路由实现

#### POST /api/analyze

```typescript
// src/app/api/analyze/route.ts
export async function POST(request: Request) {
  try {
    // 1. 解析 multipart/form-data
    const formData = await request.formData();
    const file = formData.get('file') as File;
    
    // 2. 生成任务 ID
    const taskId = generateTaskId();
    
    // 3. 创建任务目录
    const dirs = await tempFileManager.createTaskDirectory(taskId);
    
    // 4. 保存上传文件
    const pdfPath = await tempFileManager.saveUploadedFile(file, taskId);
    
    // 5. 验证文件
    const validation = await fileValidator.validate(pdfPath);
    if (!validation.valid) {
      return NextResponse.json(
        { success: false, error: validation.error },
        { status: 400 }
      );
    }
    
    // 6. 分析复杂度
    const complexity = await complexityAnalyzer.analyze(pdfPath, 5);
    
    // 7. 检测语言
    const detectedLanguage = await detectLanguage(pdfPath);
    
    // 8. 返回结果
    return NextResponse.json({
      success: true,
      taskId,
      validation,
      complexity,
      detectedLanguage
    });
    
  } catch (error) {
    console.error('Analysis error:', error);
    return NextResponse.json(
      { success: false, error: 'UNKNOWN_ERROR' },
      { status: 500 }
    );
  }
}
```

#### POST /api/translate

```typescript
// src/app/api/translate/route.ts
export async function POST(request: Request) {
  const encoder = new TextEncoder();
  
  const stream = new ReadableStream({
    async start(controller) {
      try {
        // 1. 解析请求
        const body = await request.json();
        const { taskId, config } = body;
        
        // 2. 加载 PDF
        const pdfPath = getTempFilePath(taskId, 'original.pdf');
        
        // 3. 处理 PDF
        const processed = await pdfProcessor.process(
          pdfPath,
          config.parseMode,
          getComplexityReport(taskId)
        );
        
        // 4. 分块
        const chunks = textChunker.chunk(
          processed.pages.map(p => p.text).join('\n\n'),
          {
            minSize: config.chunkSize - 100,
            maxSize: config.chunkSize,
            overlap: config.overlap
          }
        );
        
        // 5. 翻译（带进度回调）
        const results = await agentOrchestrator.translate(
          chunks,
          {
            sourceLanguage: config.sourceLanguage,
            targetLanguage: config.targetLanguage,
            domainContext: config.domainContext,
            translationModel: getModelConfig(config.translationModel),
            visionModel: getModelConfig(config.visionModel),
            concurrency: config.concurrency,
            maxRetries: 3
          },
          (progress) => {
            // 推送进度事件
            const data = JSON.stringify({
              type: 'progress',
              data: progress
            });
            controller.enqueue(encoder.encode(`data: ${data}\n\n`));
          }
        );
        
        // 6. 生成输出
        const translatedText = results
          .filter(r => r.status === 'success')
          .map(r => r.translatedText)
          .join('\n\n');
        
        const markdown = outputGenerator.generateMarkdown(
          results,
          processed.images
        );
        const html = outputGenerator.generateHTML(markdown);
        const plainText = outputGenerator.generatePlainText(markdown);
        
        // 7. 保存输出
        const outputDir = getOutputDir(taskId);
        await fs.writeFile(`${outputDir}/translation.md`, markdown);
        await fs.writeFile(`${outputDir}/translation.html`, html);
        await fs.writeFile(`${outputDir}/translation.txt`, plainText);
        
        // 8. 创建 ZIP
        const zipPath = await outputGenerator.createZipPackage(
          taskId,
          markdown,
          html,
          plainText,
          processed.images
        );
        
        // 9. 推送完成事件
        const completeData = JSON.stringify({
          type: 'complete',
          data: {
            taskId,
            outputPaths: {
              markdown: `/output/${taskId}/translation.md`,
              html: `/output/${taskId}/translation.html`,
              plainText: `/output/${taskId}/translation.txt`,
              zip: `/output/${taskId}/result.zip`
            },
            statistics: {
              totalPages: processed.pages.length,
              totalChunks: chunks.length,
              successfulChunks: results.filter(r => r.status === 'success').length,
              failedChunks: results.filter(r => r.status === 'failed').length,
              skippedChunks: results.filter(r => r.status === 'skipped').length,
              duration: 0  // 计算实际耗时
            }
          }
        });
        controller.enqueue(encoder.encode(`data: ${completeData}\n\n`));
        controller.close();
        
      } catch (error) {
        console.error('Translation error:', error);
        const errorData = JSON.stringify({
          type: 'error',
          data: {
            message: error.message,
            code: 'TRANSLATION_ERROR'
          }
        });
        controller.enqueue(encoder.encode(`data: ${errorData}\n\n`));
        controller.close();
      }
    }
  });
  
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    }
  });
}
```

### Agent 协调器实现

```typescript
// src/lib/translation/orchestrator.ts
import { Agent } from '@openai/agents';
import pLimit from 'p-limit';

export class AgentOrchestrator {
  private agent: Agent;
  private cancelled: boolean = false;
  
  constructor(private retryHandler: RetryHandler) {}
  
  async translate(
    chunks: TextChunk[],
    config: TranslationConfig,
    onProgress: ProgressCallback
  ): Promise<TranslationResult[]> {
    // 创建 agent
    this.agent = new Agent({
      model: config.translationModel.modelName,
      apiKey: config.translationModel.apiKey,
      baseURL: config.translationModel.baseURL,
      instructions: this.buildInstructions(config)
    });
    
    // 并发限制
    const limit = pLimit(config.concurrency);
    
    // 进度跟踪
    let completed = 0;
    const startTime = Date.now();
    
    // 翻译所有块
    const promises = chunks.map((chunk, index) =>
      limit(async () => {
        if (this.cancelled) {
          return {
            chunkId: chunk.id,
            translatedText: '',
            status: 'skipped' as const
          };
        }
        
        try {
          // 使用重试处理器执行翻译
          const result = await this.retryHandler.execute(
            () => this.translateChunk(chunk, config),
            {
              maxRetries: config.maxRetries,
              initialDelay: 1000,
              maxDelay: 30000,
              backoffMultiplier: 2,
              retryableErrors: [429, 503, 408]
            }
          );
          
          // 更新进度
          completed++;
          const elapsed = (Date.now() - startTime) / 1000;
          const eta = (elapsed / completed) * (chunks.length - completed);
          
          onProgress({
            completedChunks: completed,
            totalChunks: chunks.length,
            currentPage: chunk.pageNumber || 0,
            percentage: Math.round((completed / chunks.length) * 100),
            eta: Math.round(eta),
            currentMode: 'fast'  // 根据实际模式设置
          });
          
          return {
            chunkId: chunk.id,
            translatedText: result,
            status: 'success' as const
          };
          
        } catch (error) {
          // 处理不可重试错误
          if (error.code === 400) {
            return {
              chunkId: chunk.id,
              translatedText: '',
              status: 'skipped' as const,
              error: 'Content filtered'
            };
          }
          
          return {
            chunkId: chunk.id,
            translatedText: '',
            status: 'failed' as const,
            error: error.message
          };
        }
      })
    );
    
    return Promise.all(promises);
  }
  
  cancel() {
    this.cancelled = true;
  }
  
  private async translateChunk(
    chunk: TextChunk,
    config: TranslationConfig
  ): Promise<string> {
    const response = await this.agent.run({
      messages: [{
        role: 'user',
        content: chunk.text
      }]
    });
    
    return response.content;
  }
  
  private buildInstructions(config: TranslationConfig): string {
    return `You are a professional translator specializing in ${config.domainContext}.
Translate the following text from ${config.sourceLanguage} to ${config.targetLanguage}.

Guidelines:
- Maintain the original formatting (paragraphs, line breaks)
- Preserve technical terms and proper nouns when appropriate
- Use domain-specific terminology for ${config.domainContext}
- Ensure natural and fluent translation
- Do not add explanations or notes

Translate only the text provided, without any additional commentary.`;
  }
}
```

### 重试处理器实现

```typescript
// src/lib/translation/retry.ts
export class RetryHandler {
  async execute<T>(
    fn: () => Promise<T>,
    options: RetryOptions
  ): Promise<T> {
    let lastError: any;
    
    for (let attempt = 0; attempt <= options.maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error;
        
        // 检查是否可重试
        if (!this.isRetryable(error, options.retryableErrors)) {
          throw error;
        }
        
        // 最后一次尝试失败
        if (attempt === options.maxRetries) {
          throw error;
        }
        
        // 计算延迟
        const delay = this.calculateDelay(
          attempt,
          options.initialDelay,
          options.maxDelay,
          options.backoffMultiplier
        );
        
        console.log(`Retry attempt ${attempt + 1} after ${delay}ms`);
        await this.sleep(delay);
      }
    }
    
    throw lastError;
  }
  
  private isRetryable(error: any, retryableErrors: ErrorCode[]): boolean {
    const code = error.status || error.code;
    return retryableErrors.includes(code);
  }
  
  private calculateDelay(
    attempt: number,
    initialDelay: number,
    maxDelay: number,
    multiplier: number
  ): number {
    const delay = initialDelay * Math.pow(multiplier, attempt);
    return Math.min(delay, maxDelay);
  }
  
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
```

### 文本分块器实现

```typescript
// src/lib/translation/chunker.ts
export class TextChunker {
  chunk(text: string, options: ChunkOptions): TextChunk[] {
    const chunks: TextChunk[] = [];
    const paragraphs = text.split(/\n\n+/);
    
    let currentChunk = '';
    let startIndex = 0;
    let chunkId = 0;
    
    for (const paragraph of paragraphs) {
      // 如果当前块加上新段落不超过最大大小
      if (currentChunk.length + paragraph.length + 2 <= options.maxSize) {
        currentChunk += (currentChunk ? '\n\n' : '') + paragraph;
      } else {
        // 保存当前块（如果达到最小大小）
        if (currentChunk.length >= options.minSize) {
          chunks.push({
            id: `chunk_${chunkId++}`,
            text: currentChunk,
            startIndex,
            endIndex: startIndex + currentChunk.length
          });
          
          // 添加重叠
          const overlapText = this.getOverlap(currentChunk, options.overlap);
          startIndex += currentChunk.length - overlapText.length;
          currentChunk = overlapText + '\n\n' + paragraph;
        } else {
          currentChunk += (currentChunk ? '\n\n' : '') + paragraph;
        }
        
        // 如果单个段落超过最大大小，在句子边界分割
        if (currentChunk.length > options.maxSize) {
          const sentenceChunks = this.splitBySentences(
            currentChunk,
            options.minSize,
            options.maxSize
          );
          
          for (const sentenceChunk of sentenceChunks) {
            chunks.push({
              id: `chunk_${chunkId++}`,
              text: sentenceChunk,
              startIndex,
              endIndex: startIndex + sentenceChunk.length
            });
            startIndex += sentenceChunk.length;
          }
          
          currentChunk = '';
        }
      }
    }
    
    // 添加最后一个块
    if (currentChunk.length > 0) {
      chunks.push({
        id: `chunk_${chunkId++}`,
        text: currentChunk,
        startIndex,
        endIndex: startIndex + currentChunk.length
      });
    }
    
    return chunks;
  }
  
  private getOverlap(text: string, overlapSize: number): string {
    if (text.length <= overlapSize) {
      return text;
    }
    
    // 从末尾取 overlapSize 个字符，但在句子边界处截断
    const overlapText = text.slice(-overlapSize);
    const sentenceEnd = overlapText.search(/[.!?]\s/);
    
    if (sentenceEnd !== -1) {
      return overlapText.slice(sentenceEnd + 2);
    }
    
    return overlapText;
  }
  
  private splitBySentences(
    text: string,
    minSize: number,
    maxSize: number
  ): string[] {
    const sentences = text.split(/([.!?]\s+)/);
    const chunks: string[] = [];
    let currentChunk = '';
    
    for (let i = 0; i < sentences.length; i += 2) {
      const sentence = sentences[i] + (sentences[i + 1] || '');
      
      if (currentChunk.length + sentence.length <= maxSize) {
        currentChunk += sentence;
      } else {
        if (currentChunk.length >= minSize) {
          chunks.push(currentChunk);
          currentChunk = sentence;
        } else {
          currentChunk += sentence;
        }
      }
    }
    
    if (currentChunk.length > 0) {
      chunks.push(currentChunk);
    }
    
    return chunks;
  }
}
```

### 前端状态管理

```typescript
// src/store/useTranslationStore.ts
import { create } from 'zustand';

export const useTranslationStore = create<TranslationStore>((set, get) => ({
  uploadState: {
    file: null,
    validationResult: null,
    isValidating: false
  },
  
  analysisState: {
    report: null,
    isAnalyzing: false
  },
  
  configState: {
    sourceLanguage: 'auto',
    targetLanguage: 'en',
    domainContext: 'general',
    parseMode: ParseMode.AUTO,
    translationModel: 'default',
    visionModel: 'default',
    advancedOptions: {
      chunkSize: 650,
      overlap: 50,
      concurrency: 3
    }
  },
  
  translationState: {
    taskId: null,
    isTranslating: false,
    progress: null,
    error: null
  },
  
  resultState: {
    markdown: null,
    html: null,
    zipPath: null
  },
  
  setFile: (file) => set((state) => ({
    uploadState: { ...state.uploadState, file }
  })),
  
  setValidationResult: (result) => set((state) => ({
    uploadState: { ...state.uploadState, validationResult: result }
  })),
  
  setAnalysisReport: (report) => set((state) => ({
    analysisState: { ...state.analysisState, report }
  })),
  
  updateConfig: (config) => set((state) => ({
    configState: { ...state.configState, ...config }
  })),
  
  startTranslation: () => set((state) => ({
    translationState: { ...state.translationState, isTranslating: true }
  })),
  
  updateProgress: (progress) => set((state) => ({
    translationState: { ...state.translationState, progress }
  })),
  
  setResult: (result) => set((state) => ({
    resultState: { ...state.resultState, ...result }
  })),
  
  cancelTranslation: () => {
    // 实现取消逻辑
    set((state) => ({
      translationState: {
        ...state.translationState,
        isTranslating: false
      }
    }));
  },
  
  reset: () => set({
    uploadState: {
      file: null,
      validationResult: null,
      isValidating: false
    },
    analysisState: {
      report: null,
      isAnalyzing: false
    },
    translationState: {
      taskId: null,
      isTranslating: false,
      progress: null,
      error: null
    },
    resultState: {
      markdown: null,
      html: null,
      zipPath: null
    }
  })
}));
```

## 部署

### Docker 配置

```dockerfile
# Dockerfile
FROM node:18-alpine

# 安装依赖
RUN apk add --no-cache \
    cairo-dev \
    pango-dev \
    giflib-dev \
    pixman-dev \
    pangomm-dev \
    libjpeg-turbo-dev \
    freetype-dev

WORKDIR /app

# 复制依赖文件
COPY package*.json ./
RUN npm ci --only=production

# 复制源代码
COPY . .

# 构建应用
RUN npm run build

# 创建临时目录
RUN mkdir -p /app/temp/uploads /app/temp/processing /app/temp/images /app/output

# 暴露端口
EXPOSE 3000

# 启动应用
CMD ["npm", "start"]
```

```yaml
# docker-compose.yml
version: '3.8'

services:
  ai-mt-translator:
    build: .
    ports:
      - "3000:3000"
    volumes:
      - ./temp:/app/temp
      - ./output:/app/output
    environment:
      # 图片翻译配置
      - IMAGE_TRANSLATION_API_KEY=${IMAGE_TRANSLATION_API_KEY}
      - IMAGE_TRANSLATION_ENDPOINT=${IMAGE_TRANSLATION_ENDPOINT}
      - IMAGE_TRANSLATION_MODEL=${IMAGE_TRANSLATION_MODEL}
      - IMAGE_TRANSLATION_SIZE=${IMAGE_TRANSLATION_SIZE}
      - IMAGE_TRANSLATION_ENABLED=${IMAGE_TRANSLATION_ENABLED}

      # 翻译模型配置
      - TRANSLATION_BASE_URL=${TRANSLATION_BASE_URL}
      - TRANSLATION_API_KEY=${TRANSLATION_API_KEY}
      - TRANSLATION_MODEL=${TRANSLATION_MODEL}
      
      # 视觉模型配置
      - VISION_BASE_URL=${VISION_BASE_URL}
      - VISION_API_KEY=${VISION_API_KEY}
      - VISION_MODEL=${VISION_MODEL}
      
      # 默认设置
      - DEFAULT_SOURCE_LANG=auto
      - DEFAULT_TARGET_LANG=en
      - DEFAULT_PARSE_MODE=auto
      - DEFAULT_DOMAIN=general
      
      # 分块参数
      - CHUNK_MIN_SIZE=500
      - CHUNK_MAX_SIZE=800
      - CHUNK_OVERLAP=50
      
      # 并发参数
      - MAX_CONCURRENT=3
      - RATE_LIMIT=10
      
      # 系统限制
      - MAX_FILE_SIZE=52428800
      - MAX_PAGES=200
      - PREVIEW_PAGES=5
      
      # 存储设置
      - TEMP_DIR=/app/temp
      - OUTPUT_DIR=/app/output
      - CLEANUP_INTERVAL=1
      - RETENTION_PERIOD=24
    restart: unless-stopped
```

### 环境变量配置

```bash
# .env.example

# 图片翻译配置
IMAGE_TRANSLATION_API_KEY=your_api_key_here
IMAGE_TRANSLATION_ENDPOINT=https://ark.cn-beijing.volces.com/api/v3
IMAGE_TRANSLATION_MODEL=doubao-1-5-pro-32k-250115
IMAGE_TRANSLATION_SIZE=1024x1024
IMAGE_TRANSLATION_ENABLED=true

# 翻译模型配置
TRANSLATION_BASE_URL=https://api.openai.com/v1
TRANSLATION_API_KEY=your_api_key_here
TRANSLATION_MODEL=gpt-4

# 视觉模型配置
VISION_BASE_URL=https://api.openai.com/v1
VISION_API_KEY=your_api_key_here
VISION_MODEL=gpt-4-vision-preview

# Agent 模型配置（可选）
AGENT_BASE_URL=https://api.openai.com/v1
AGENT_API_KEY=your_api_key_here
AGENT_MODEL=gpt-4

# 默认设置
DEFAULT_SOURCE_LANG=auto
DEFAULT_TARGET_LANG=en
DEFAULT_PARSE_MODE=auto
DEFAULT_DOMAIN=general

# 分块参数
CHUNK_MIN_SIZE=500
CHUNK_MAX_SIZE=800
CHUNK_OVERLAP=50

# 并发参数
MAX_CONCURRENT=3
RATE_LIMIT=10

# 系统限制
MAX_FILE_SIZE=52428800  # 50MB
MAX_PAGES=200
PREVIEW_PAGES=5

# 存储设置
TEMP_DIR=./temp
OUTPUT_DIR=./output
CLEANUP_INTERVAL=1  # 小时
RETENTION_PERIOD=24  # 小时
```

### 部署步骤

1. **克隆仓库**
   ```bash
   git clone <repository-url>
   cd ai-mt-translator
   ```

2. **配置环境变量**
   ```bash
   cp .env.example .env
   # 编辑 .env 文件，填入实际的 API 密钥和配置
   ```

3. **构建和启动**
   ```bash
   docker-compose up -d
   ```

4. **验证部署**
   ```bash
   curl http://localhost:3000/api/health
   ```

5. **查看日志**
   ```bash
   docker-compose logs -f
   ```

### 监控和维护

1. **日志管理**
   - 使用 Docker 日志驱动收集日志
   - 定期轮转日志文件

2. **磁盘空间监控**
   - 监控 temp 和 output 目录的磁盘使用
   - 确保清理任务正常运行

3. **性能监控**
   - 监控 API 响应时间
   - 监控内存和 CPU 使用率
   - 监控并发任务数

4. **备份**
   - 定期备份环境配置
   - 不需要备份临时文件（会自动清理）

### 扩展建议

1. **水平扩展**
   - 使用负载均衡器分发请求
   - 共享文件系统（NFS 或对象存储）

2. **缓存优化**
   - 缓存复杂度分析结果
   - 缓存常见翻译结果

3. **队列系统**
   - 使用消息队列（Redis、RabbitMQ）处理长时间任务
   - 实现任务优先级

4. **数据库集成**
   - 添加数据库存储任务历史
   - 实现用户认证和配额管理

## 翻译质量优化设计

### 10. TranslationPromptBuilder (翻译 Prompt 构建器)

**职责**: 动态构建分层翻译 Prompt，支持灵活配置

**接口**:
```typescript
interface TranslationPromptBuilder {
  build(config: TranslationPromptConfig): string;
}

interface TranslationPromptConfig {
  sourceLanguage: string;
  targetLanguage: string;
  domainContext?: string;
  documentType?: string;
  customInstructions?: string;
}
```

**Prompt 结构**:
```
1. 任务描述层（动态）：
   请将以下文本从 {sourceLanguage} 翻译到 {targetLanguage}。

2. 领域上下文层（必需）：
   领域上下文：{domainContext}
   
   注意：
   - domainContext 由用户在配置界面提供（预设或自定义）
   - 这是现有功能，必须保留
   - 示例："社会保障政策"、"技术文档"、"医学文献"等

3. 术语表层（可选）：
   术语表（以下译法在本文档/本领域中建议优先使用；若该词在当前句中含义明显不同，可依语境选择更贴切的译法）：
   - {source_term} -> {target_term}
   - ...
   
   注意：
   - 这是术语一致性功能（需求 20），可选
   - 不影响领域上下文的使用

4. 格式要求层（标准）：
   要求：
   - 保持原文格式（段落、换行、列表等）
   - 保留技术术语和专有名词（如适用）
   - 使用 {domainContext} 领域的专业术语
   - 若术语表中有对应条目且与当前句意一致，优先使用术语表中的译法
   - 确保翻译自然流畅
   - 只输出目标语言，不要保留原文中的其他语言
   - 不要重复上文已翻译的句子
   - 只输出翻译结果，不要添加任何解释或注释

5. 特殊指令层（可选，需求 26 新增）：
   特殊要求：
   {customInstructions}
   
   注意：
   - 这是新增的可选功能
   - 允许用户添加额外的翻译指令
   - 不影响现有的领域上下文和术语表功能

6. 波次模式输出格式（可选，需求 21 新增）：
   输出格式：先输出整段译文，然后换行，再输出一行 "TERMS:"，
   接着每行一个术语对，格式为 "源词 -> 译词"（约 5–10 条本段中出现的重要术语即可）。
```

**重要说明**：
- **完全向后兼容**：现有的 `domainContext` 字段保持不变，继续从用户配置中获取
- **领域上下文是必需的**：每次翻译都会使用，不是可选项
- **新增功能是可选的**：`customInstructions` 是新增的可选字段，不影响现有功能
- **Prompt 构建器只是重构**：将现有的 `buildTranslationPrompt` 方法提取为独立模块，逻辑保持一致

**实现要点**:
- 使用模板字符串动态组装 Prompt
- 领域上下文和特殊指令为可选项
- 确保所有文本块使用相同的 Prompt 模板
- _需求: 26.1-26.6_

### 11. TranslationPostProcessor (翻译后处理器)

**职责**: 对翻译结果进行格式修复、一致性检查和质量评分

**接口**:
```typescript
interface TranslationPostProcessor {
  process(
    results: TranslationResult[],
    originalText: string,
    images: ExtractedImage[]
  ): PostProcessResult;
}

interface PostProcessResult {
  processedResults: TranslationResult[];
  qualityReport: QualityReport;
  autoFixLog: AutoFixLog[];
}

interface QualityReport {
  overallScore: number;  // 0-100
  dimensions: {
    completeness: number;
    consistency: number;
    formatPreservation: number;
    readability: number;
  };
  issues: QualityIssue[];
}

interface QualityIssue {
  type: 'format' | 'consistency' | 'completeness' | 'other';
  severity: 'error' | 'warning' | 'info';
  location: string;  // 行号或段落
  description: string;
  suggestion?: string;
}

interface AutoFixLog {
  type: string;
  location: string;
  before: string;
  after: string;
}
```

**处理流程**:
```
1. 格式修复
   - HTML 表格 → Markdown 表格
   - 数学公式空格修复（2 I → 2I）
   - 列表缩进修复
   - Markdown 语法错误修复

2. 一致性检查
   - 中英文混杂检测
   - 术语翻译一致性检查
   - 生成不一致项报告

3. 完整性验证
   - 段落数量对比
   - 图片引用完整性检查
   - Markdown 语法有效性验证

4. 质量评分
   - 计算各维度得分
   - 生成问题列表
   - 提供修复建议
```

**实现要点**:
- 自动修复可修复的问题
- 记录所有修复操作
- 支持撤销自动修复
- _需求: 27.1-27.6_

### 12. ImageNamingStrategy (图片命名策略)

**职责**: 为提取的图片生成有意义的文件名

**接口**:
```typescript
interface ImageNamingStrategy {
  generateFilename(
    image: ExtractedImage,
    context: ImageContext
  ): string;
  
  generateAltText(
    image: ExtractedImage,
    visionModel?: ModelConfig
  ): Promise<string>;
}

interface ImageContext {
  pageNumber: number;
  imageIndex: number;
  imageType?: 'figure' | 'table' | 'photo' | 'other';
  chapter?: string;
  originalAlt?: string;
}

enum NamingMode {
  DESCRIPTIVE = 'descriptive',  // 描述性名称（默认）
  HASH = 'hash',                // 哈希值
  SEQUENTIAL = 'sequential'     // 顺序编号
}
```

**命名规则**:
```
descriptive 模式：
- 图表：figure_{chapter}_{number}_{description}.jpg
- 表格：table_{chapter}_{number}_{description}.jpg
- 照片：photo_{page}_{index}.jpg
- 其他：image_{page}_{index}.jpg

hash 模式：
- {sha256_hash}.{ext}

sequential 模式：
- image_001.jpg, image_002.jpg, ...
```

**实现要点**:
- 文件名仅包含字母、数字、下划线和连字符
- 长度不超过 100 字符
- 使用小写字母
- 处理文件名冲突（添加序号后缀）
- 可选：生成图片元数据文件
- _需求: 28.1-28.5_

### 13. TerminologyManager (术语表管理器)

**职责**: 管理术语表，确保翻译一致性

**接口**:
```typescript
interface TerminologyManager {
  createGlossary(name: string): Glossary;
  loadGlossary(path: string): Promise<Glossary>;
  saveGlossary(glossary: Glossary, path: string): Promise<void>;
  extractTerms(results: TranslationResult[]): Promise<TermPair[]>;
  applyGlossary(
    prompt: string,
    glossary: Glossary
  ): string;
  validateConsistency(
    results: TranslationResult[],
    glossary: Glossary
  ): ConsistencyReport;
}

interface Glossary {
  name: string;
  terms: TermPair[];
  category?: string;
  description?: string;
}

interface TermPair {
  source: string;
  target: string;
  category?: string;
  notes?: string;
  frequency?: number;
}

interface ConsistencyReport {
  score: number;  // 0-100
  inconsistencies: Inconsistency[];
  termUsage: Map<string, TermUsage>;
}

interface Inconsistency {
  term: string;
  translations: string[];
  locations: string[];
  suggestion: string;
}

interface TermUsage {
  term: string;
  count: number;
  translations: Map<string, number>;
}
```

**功能实现**:
```
1. 术语表管理
   - 创建/编辑术语表
   - 导入/导出（CSV、JSON）
   - 预设模板（常见领域）

2. 术语提取
   - 使用 LLM 从翻译结果中提取术语对
   - 统计术语频率
   - 支持用户审核和添加

3. 术语应用
   - 在翻译 Prompt 中注入术语表
   - 格式：专业术语对照表：
     - Term A → 术语 A
     - Term B → 术语 B

4. 一致性验证
   - 检测术语翻译不一致
   - 生成一致性报告
   - 提供修正建议
```

**实现要点**:
- 支持多个术语表
- 术语表可分类管理
- 提供术语高亮功能
- _需求: 29.1-29.5_

### 14. TranslationLogger (翻译日志记录器)

**职责**: 记录详细的翻译过程日志

**接口**:
```typescript
interface TranslationLogger {
  log(level: LogLevel, message: string, context?: LogContext): void;
  getLog(filter?: LogFilter): LogEntry[];
  exportLog(format: 'txt' | 'json'): string;
  clear(): void;
}

enum LogLevel {
  INFO = 'info',
  WARN = 'warn',
  ERROR = 'error',
  DEBUG = 'debug'
}

interface LogContext {
  taskId?: string;
  pageNumber?: number;
  chunkId?: string;
  duration?: number;
  [key: string]: any;
}

interface LogEntry {
  timestamp: Date;
  level: LogLevel;
  message: string;
  context?: LogContext;
}

interface LogFilter {
  level?: LogLevel[];
  keyword?: string;
  startTime?: Date;
  endTime?: Date;
  taskId?: string;
}
```

**日志内容**:
```
关键事件：
- 文件上传和验证
- PDF 解析模式选择
- 每页的解析结果
- 文本分块信息
- 每个块的翻译状态
- API 调用和重试
- 错误和警告
- 后处理步骤
- 质量检查结果

日志格式：
[2024-01-01 12:00:00] [INFO] [task-123] 开始翻译第 1 页 (耗时: 2.5s)
[2024-01-01 12:00:05] [WARN] [task-123] 检测到未翻译的英文标题
[2024-01-01 12:00:10] [ERROR] [task-123] API 调用失败，正在重试...
```

**实现要点**:
- 使用颜色编码区分日志级别
- 支持实时日志流
- 支持日志过滤和搜索
- 记录性能指标
- _需求: 30.1-30.5_

## 数据模型扩展

### 翻译配置扩展

```typescript
interface TranslationConfig {
  // ... 现有字段 ...
  
  // 新增：Prompt 配置
  promptConfig?: {
    domainContext?: string;
    documentType?: string;
    customInstructions?: string;
  };
  
  // 新增：后处理配置
  postProcessing?: {
    enabled: boolean;
    autoFix: boolean;
    qualityThreshold: number;  // 0-100
  };
  
  // 新增：图片命名配置
  imageNaming?: {
    mode: NamingMode;
    useVisionForAlt: boolean;
  };
  
  // 新增：术语表配置
  terminology?: {
    enabled: boolean;
    glossaryPath?: string;
    extractTerms: boolean;
  };
  
  // 新增：日志配置
  logging?: {
    level: LogLevel;
    detailed: boolean;
  };
}
```

### API 响应扩展

```typescript
// POST /api/translate 完成事件扩展
interface TranslateCompleteData {
  // ... 现有字段 ...
  
  // 新增：质量报告
  qualityReport?: QualityReport;
  
  // 新增：术语报告
  terminologyReport?: {
    extractedTerms: number;
    consistencyScore: number;
  };
  
  // 新增：自动修复日志
  autoFixLog?: AutoFixLog[];
}
```

## 正确性属性扩展

### 属性 21: Prompt 构建一致性

*对于任何* 翻译任务的所有文本块，使用的 Prompt 模板应该一致（除了文本内容本身）

**验证需求: 26.3**

### 属性 22: 格式修复幂等性

*对于任何* 已修复的翻译结果，再次应用格式修复应该不改变结果（幂等性）

**验证需求: 27.1**

### 属性 23: 质量评分范围

*对于任何* 质量报告，总分和各维度得分应该在 0-100 范围内

**验证需求: 27.4**

### 属性 24: 图片文件名唯一性

*对于任何* 翻译任务提取的图片，生成的文件名应该唯一（无冲突）

**验证需求: 28.2**

### 属性 25: 术语一致性验证

*对于任何* 应用了术语表的翻译结果，术语表中的术语应该使用一致的翻译

**验证需求: 29.4**

