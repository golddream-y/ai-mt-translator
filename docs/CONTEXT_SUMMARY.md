# 上下文总结（2026-02-04）

## 项目概述

AI MT Translator 是一个基于 **Next.js 16**（App Router）的 Web 应用，使用大语言模型翻译 **PDF** 和 **Markdown** 文档，支持图片内文字翻译、SSE 实时进度、多格式输出与 Docker 部署。

## 核心功能

### 已实现功能
1. ✅ **PDF 文档翻译**
   - 混合解析策略（快速/精确/自动模式）
   - 复杂度分析和智能推荐
   - 支持表格、图像、多栏布局

2. ✅ **Markdown 文档翻译**
   - 支持上传 Markdown 文件
   - 自动下载远程图片到本地
   - 保留文档结构（标题、代码块、图片位置）

3. ✅ **图片翻译功能**（Req 23）
   - 使用豆包 Seed API（doubao-seedream-4-5-251128）
   - 三种工作模式：
     - 不翻译：保留原始图片
     - 手动选择：用户勾选要翻译的图片
     - 自动检测：AI 判断图片是否含文字
   - 智能推荐功能（调用 /api/detect-image-text）
   - API Key 配置支持 .env 和 UI 输入

4. ✅ **实时进度反馈**
   - SSE 流式传输
   - 进度百分比和状态更新

5. ✅ **多格式输出**
   - Markdown, HTML, 纯文本, ZIP 打包

6. ✅ **Docker 容器化部署**

### UI/UX 优化（最新）

#### 高级设置界面重构（2026-02-04）
1. **模型配置卡片化**
   - 三卡片布局（翻译模型、视觉模型、图翻译模型）
   - 统一设计风格（图标、颜色、阴影）
   - 响应式布局（lg:3列 / md:2列 / 移动:1列）

2. **图翻译 API Key 交互优化**
   - 默认隐藏输入框，仅显示配置状态
   - 点击状态文字展开输入框
   - 输入后自动收起（Blur/Enter/Esc）
   - 绿色✓表示已配置，红色●表示未配置

3. **布局问题修复**
   - 修复图翻译卡片模型名称溢出（使用 break-all）
   - 修复底部提示文字被遮挡（调整 margin）
   - 移除冗余分割线（条件渲染图片处理区域）

## 技术架构

### 前端
- Next.js 16 (App Router)
- TypeScript
- Zustand（状态管理）
- Tailwind CSS
- shadcn/ui 组件

### 后端
- Next.js API Routes
- **PDF 文本提取**：优先使用 **unpdf**（Node 友好），备用 pdf-lib 取页数；**pdfjs-dist** 仅用于复杂度分析（analyzer）和渲染（renderer）
- pdf-lib（图像提取、页数、精确模式渲染流程）
- @openai/agents SDK（翻译编排）
- 豆包 Seed API（图片翻译）

### 部署
- Docker + Docker Compose
- 支持开发/生产环境分离

## 配置系统

### 模型配置
- 翻译模型（OpenAI 兼容 API）
- 视觉模型（用于 PDF 精确模式）
- 图翻译模型（豆包 Seed API）

### 支持的提供商
- OpenAI
- 火山引擎
- 阿里云百炼
- 其他 OpenAI 兼容 API

### 环境变量
- `.env` - 默认配置
- `.env.local` - 本地覆盖（不提交 Git）
- `.env.development` / `.env.production` - 环境特定配置

## 文档结构

已整理到 `docs/` 目录：

```
docs/
├── README.md                           # 文档中心导航
├── CONTEXT_SUMMARY.md                  # 上下文总结（本文件）
├── guides/                             # 使用指南
│   ├── CONFIG_GUIDE.md                # 模型配置
│   ├── ENV_GUIDE.md                   # 环境配置
│   ├── PROVIDER_CONFIG.md             # 提供商配置
│   ├── IMAGE_TRANSLATION_GUIDE.md     # 图片翻译
│   └── MARKDOWN_SUPPORT.md            # Markdown 支持
├── specs/                              # 规格文档
│   ├── requirements.md                # 需求文档
│   ├── design.md                      # 设计文档
│   ├── tasks.md                       # 任务清单
│   └── features/
│       └── PDF_TO_MARKDOWN_GLM_OCR.md  # PDF→Markdown（GLM-OCR）技术方案（可独立使用）
├── troubleshooting/                    # 故障排除
│   ├── TROUBLESHOOTING.md             # 故障排除指南
│   └── PERFORMANCE_OPTIMIZATION.md    # 性能优化
├── testing/                            # 测试文档
│   └── TEST_STATUS.md                 # 测试状态
└── design/                             # 历史设计文档
    ├── AI_MT_TRANSLATOR_PRD.md
    └── AI_MT_TRANSLATOR_TECH_DESIGN.md
```

## 其他 Agent 已完成的实现（补充上下文）

以下实现已由其他 Agent 完成，便于切换上下文时快速对齐代码现状。

### PDF 处理（`src/lib/pdf/`）

- **文本提取**：`processor.ts` 中**不再使用 pdf-parse**，改为 **unpdf**（`extractText` + `getDocumentProxy`）做快速模式文本提取，避免 pdf-parse 的 ESM/verbosity 等问题；失败时用 pdf-lib 仅取页数。
- **pdfjs-dist 使用范围**：
  - **analyzer.ts**：复杂度分析（前 N 页），依赖 `getPdfjsLib()` 动态加载。
  - **renderer.ts**：精确模式将 PDF 页渲染为图片（canvas）。
- **pdfjs-loader.ts**：已简化。动态 `import("pdfjs-dist")`，服务端设置 `GlobalWorkerOptions.workerSrc = ""`，并在 `loadPdfDocument()` 中传 `disableWorker: true`、`verbosity: 0`、`isEvalSupported: false`，避免 worker 报错。
- **精确模式**：`processWithImageRendering` 使用 **pdf-lib** 加载 PDF 取页数，用 **PDFRenderer**（基于 pdfjs + canvas）渲染页面为图，再走视觉模型（vision-client）提文本。

### 依赖与版本

- **package.json**：Next.js 16、React 19、`unpdf`、`pdfjs-dist`、`pdf-parse`（当前仅作可选/遗留，主路径已不用）、`react-markdown`、`remark`/`remark-html`、`archiver`、`zustand`、`detect-language` 等。
- 开发脚本：`npm run dev`（Turbopack）、`npm run dev:webpack`（遇 pdfjs 问题时可用）。

### API 与输出

- **POST /api/analyze**：上传文件 → 校验 → 复杂度分析（PDF 用 analyzer）→ 可选语言检测（走 processor 快速模式）→ 返回 taskId、复杂度、语言等。
- **POST /api/translate**：接收 taskId + 配置，支持 PDF 与 Markdown 双路径；SSE 流式进度；翻译完成后调用 `generateAllOutputs`（`src/lib/output/generator.ts`）生成 Markdown/HTML/纯文本/ZIP。
- **POST /api/translate/retry**：重试失败分块。
- **GET /api/detect-image-text**：图片内文字检测（用于 Markdown 图片翻译推荐）。
- **GET /api/config**、**GET /api/health**：配置与健康检查。

### 前端与状态

- 主流程：`src/app/page.tsx` + `FileUploader`、`TranslationConfig`、`ProgressMonitor`、`ResultPreview` 等；支持 PDF/MD 上传、解析模式、领域上下文、目标语言、图片翻译模式等。
- 状态：`src/store/useTranslationStore.ts`（Zustand），服务端从 `getEnvConfig()` 读配置，前端有安全降级（避免未配置时直接抛错）。

### 测试与故障排除

- 单元测试：`src/lib/config/__tests__/`、`src/lib/pdf/__tests__/`、`src/lib/translation/__tests__/`、`src/lib/errors/__tests__/`、`src/store/__tests__/` 等；部分集成测试受 p-limit ESM 或 fast-check 超时影响，见 `docs/testing/TEST_STATUS.md`。
- 故障排除：`docs/troubleshooting/TROUBLESHOOTING.md`（含 pdfjs worker 建议：可选用 `npm run dev:webpack`）。

## 最近更新记录

### 2026-02-04
- ✨ 优化高级设置界面，卡片式模型展示
- 🎨 图翻译 API Key 交互优化（隐藏/展开）
- 🐛 修复布局溢出和文字遮挡问题
- 📚 整理项目文档，收敛根目录文档到 docs/

### 2026-02-03
- ✨ 实现图片翻译功能（豆包 Seed API）
- ✨ 三种翻译模式：不翻译、手动选择、自动检测
- ✨ 智能推荐功能（/api/detect-image-text）
- 📝 更新需求文档（Req 23, Req 24）
- 🐛 修复 placeholder 图片 404
- 🐛 修复 /api/detect-image-text 导入路径

### 历史重要更新
- ✅ 实现 Markdown 文档翻译
- ✅ 自动下载远程图片
- ✅ PDF 混合解析策略
- ✅ 实时进度反馈（SSE）
- ✅ Docker 容器化部署

## 待优化项

### 测试
- [ ] 修复集成测试（p-limit ES 模块问题）
- [ ] 优化属性测试超时（fast-check）

### 功能
- [ ] **PDF→Markdown（GLM-OCR）管线**：见 [docs/specs/features/PDF_TO_MARKDOWN_GLM_OCR.md](specs/features/PDF_TO_MARKDOWN_GLM_OCR.md)，模块化设计，可独立产出带图 Markdown 再接入翻译
- [ ] 支持更多图片翻译提供商
- [ ] 批量文件翻译
- [ ] 翻译历史记录

### 性能
- [ ] 缓存 PDF 解析结果
- [ ] 优化大文件处理
- [ ] Worker Pool 并行处理

## 关键文件位置

### 前端组件
- `src/components/TranslationConfig.tsx` - 翻译配置表单
- `src/components/ImageTranslationSelector.tsx` - 图片翻译选择器
- `src/app/page.tsx` - 主页面

### 后端 API
- `src/app/api/analyze/route.ts` - 文件分析（校验 + 复杂度 + 语言）
- `src/app/api/translate/route.ts` - 翻译任务（SSE，PDF/MD 双路径）
- `src/app/api/translate/retry/route.ts` - 失败分块重试
- `src/app/api/detect-image-text/route.ts` - 图片文字检测（Markdown 图片推荐）
- `src/app/api/config/route.ts` - 服务端配置
- `src/app/api/health/route.ts` - 健康检查

### 核心库
- `src/lib/pdf/` - PDF 处理（validator、analyzer、processor、renderer、vision-client、pdfjs-loader）
- `src/lib/markdown/` - Markdown 处理（engine、processor）
- `src/lib/translation/` - 翻译引擎（engine、orchestrator、chunker、retry）
- `src/lib/output/generator.ts` - 多格式输出（Markdown/HTML/纯文本/ZIP）
- `src/lib/image/` - 图片文字检测与翻译（text-detector、translator）
- `src/lib/config/models.ts` - 模型配置

### 状态管理
- `src/store/useTranslationStore.ts` - Zustand store

## 环境配置示例

```bash
# 翻译模型
TRANSLATION_BASE_URL=https://api.openai.com/v1
TRANSLATION_API_KEY=sk-...
TRANSLATION_MODEL=gpt-4

# 视觉模型
VISION_BASE_URL=https://api.openai.com/v1
VISION_API_KEY=sk-...
VISION_MODEL=gpt-4-vision-preview

# 图片翻译（可选）
IMAGE_TRANSLATION_API_KEY=your_api_key
IMAGE_TRANSLATION_MODEL=doubao-seedream-4-5-251128
IMAGE_TRANSLATION_SIZE=2K
```

## 切换上下文提示

如需继续开发，请参考：

1. **需求变更**: 查看 [docs/specs/requirements.md](./specs/requirements.md)
2. **架构理解**: 查看 [docs/specs/design.md](./specs/design.md)
3. **任务追踪**: 查看 [docs/specs/tasks.md](./specs/tasks.md)
4. **配置帮助**: 查看 [docs/guides/](./guides/)
5. **问题排查**: 查看 [docs/troubleshooting/](./troubleshooting/)

**补充上下文**：本文档中的「其他 Agent 已完成的实现」一节概括了当前 PDF（unpdf/pdfjs）、API、输出、前端与测试的现状，便于新会话或新 Agent 快速对齐代码与设计。

## 联系信息

项目维护者: golddream
最后更新: 2026-02-04
