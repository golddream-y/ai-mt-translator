# 需求文档

## 简介

AI MT Translator 是一个基于 Next.js 的 Web 应用程序，使用大语言模型(LLM)翻译复杂的 PDF 文档。系统采用混合解析策略，结合本地文本提取和多模态视觉模型，处理包含表格、图像和多栏布局的长文档，提供高质量的领域特定翻译。

## 术语表

- **System**: AI MT Translator 应用程序
- **User**: 使用翻译服务的最终用户
- **PDF_Processor**: 处理 PDF 文件的组件
- **Translation_Engine**: 执行翻译的核心引擎
- **Vision_Model**: 用于分析复杂页面布局的多模态视觉模型
- **Translation_Orchestrator**: 协调并发翻译任务的组件，使用 OpenAI 兼容 API
- **Complexity_Analyzer**: 分析 PDF 页面复杂度的组件
- **Chunk**: 文本分块单元（500-800字符）
- **Fast_Mode**: 仅使用本地文本提取的快速解析模式
- **Precision_Mode**: 使用视觉模型的精确解析模式
- **Auto_Mode**: 根据页面复杂度自动选择解析模式
- **Domain_Context**: 用户提供的领域专业术语和上下文信息
- **SSE**: Server-Sent Events，用于实时进度推送的技术

## 需求

### 需求 1: 文件上传与验证

**用户故事:** 作为用户，我希望能够上传 PDF 文件并获得即时验证反馈，以便确保文件可以被正确处理。

#### 验收标准

1. WHEN 用户拖放或选择 PDF 或 Markdown 文件 THEN THE System SHALL 接受文件并开始验证
2. WHEN 文件大小超过 50MB THEN THE System SHALL 拒绝上传并显示错误消息
3. WHEN 文件页数超过 200 页（PDF）或 10000 行（Markdown） THEN THE System SHALL 拒绝上传并显示错误消息
4. WHEN 文件是加密的 PDF THEN THE System SHALL 拒绝上传并提示用户解密
5. WHEN 文件损坏或格式无效 THEN THE System SHALL 拒绝上传并显示具体错误信息
6. WHEN 文件验证成功 THEN THE System SHALL 在 10 秒内完成验证并显示文件信息（页数/行数、大小）
7. THE System SHALL 支持拖放和点击选择两种上传方式

### 需求 2: PDF 复杂度分析

**用户故事:** 作为用户，我希望系统能够自动分析 PDF 的复杂度，以便了解哪些页面需要使用精确模式处理。

#### 验收标准

1. WHEN 文件上传成功 THEN THE Complexity_Analyzer SHALL 自动分析前 5 页
2. WHEN 分析完成 THEN THE System SHALL 显示检测报告，包含每页的推荐解析模式
3. WHEN 页面包含多栏布局、表格或图像 THEN THE Complexity_Analyzer SHALL 标记该页为复杂页面
4. WHEN 页面仅包含简单文本 THEN THE Complexity_Analyzer SHALL 标记该页为简单页面
5. THE Complexity_Analyzer SHALL 在 10 秒内完成 50MB 文件的分析
6. THE System SHALL 显示简单页面和复杂页面的数量统计

### 需求 3: 翻译配置

**用户故事:** 作为用户，我希望能够配置翻译参数，以便获得符合我需求的翻译结果。

#### 验收标准

1. THE System SHALL 提供领域上下文配置，包含预设下拉菜单和自定义输入框
2. THE System SHALL 自动检测源语言
3. THE System SHALL 允许用户选择目标语言
4. THE System SHALL 允许用户选择翻译模型（从环境配置加载）
5. THE System SHALL 允许用户选择视觉模型（从环境配置加载）
6. WHERE 用户需要高级配置 THEN THE System SHALL 提供分块大小、重叠度和并发数设置
7. THE System SHALL 提供三种解析模式选项：自动（推荐）、快速（仅文本）、精确（仅视觉）
8. WHEN 用户未选择解析模式 THEN THE System SHALL 默认使用自动模式

### 需求 4: 混合解析策略

**用户故事:** 作为系统架构师，我希望系统能够智能选择解析策略，以便在速度和准确性之间取得平衡。

#### 验收标准

1. WHEN 解析模式为自动 AND 页面被标记为简单 THEN THE PDF_Processor SHALL 使用本地文本提取（pdf-parse）
2. WHEN 解析模式为自动 AND 页面被标记为复杂 THEN THE PDF_Processor SHALL 将页面渲染为图像（150-200 DPI）并使用视觉模型分析
3. WHEN 解析模式为快速 THEN THE PDF_Processor SHALL 对所有页面使用本地文本提取
4. WHEN 解析模式为精确 THEN THE PDF_Processor SHALL 对所有页面使用视觉模型分析
5. THE PDF_Processor SHALL 提取图像并保存到临时目录
6. THE PDF_Processor SHALL 在输出中使用 Markdown 引用保留图像

### 需求 5: 智能文本分块

**用户故事:** 作为开发者，我希望系统能够智能地分割文本，以便保持段落完整性并优化翻译质量。

#### 验收标准

1. THE System SHALL 将提取的文本分割为 500-800 字符的块
2. WHEN 分割文本 THEN THE System SHALL 保持段落完整性，避免在句子中间分割
3. THE System SHALL 在相邻块之间保持重叠（可配置）
4. WHEN 单个段落超过最大块大小 THEN THE System SHALL 在句子边界处分割

### 需求 6: 翻译执行与并发控制

**用户故事:** 作为用户，我希望系统能够高效地执行翻译任务，以便快速获得结果。

#### 验收标准

1. THE Translation_Orchestrator SHALL 使用 OpenAI 兼容 API 协调并发翻译任务，支持多厂商（OpenAI、智谱、火山引擎、阿里云等）
2. THE Translation_Engine SHALL 支持并发 API 调用（可配置并发数）
3. THE System SHALL 实施速率限制以避免超出 API 配额
4. WHEN API 调用失败 THEN THE System SHALL 使用指数退避策略重试最多 3 次
5. THE System SHALL 支持 OpenAI 兼容的 API（Alibaba Qwen、Volcano Engine 等）
6. THE Translation_Engine SHALL 从环境配置读取模型配置（base URL、API key、模型名称）

### 需求 7: 实时进度反馈

**用户故事:** 作为用户，我希望能够实时查看翻译进度，以便了解任务状态和预计完成时间。

#### 验收标准

1. THE System SHALL 使用 SSE 流式传输实时进度更新
2. THE System SHALL 显示进度条，指示完成百分比
3. THE System SHALL 显示当前正在处理的页面
4. THE System SHALL 显示预计剩余时间（ETA）
5. THE System SHALL 显示当前使用的解析模式（快速/精确）
6. THE System SHALL 允许用户取消正在进行的任务
7. WHEN 用户取消任务 THEN THE System SHALL 保存部分翻译结果

### 需求 8: 错误处理与重试

**用户故事:** 作为系统管理员，我希望系统能够优雅地处理各种错误情况，以便提供稳定可靠的服务。

#### 验收标准

1. WHEN API 返回 429（速率限制）THEN THE System SHALL 使用指数退避重试
2. WHEN API 返回 503（服务过载）THEN THE System SHALL 等待并重试
3. WHEN API 返回 401 或 403（认证失败）THEN THE System SHALL 立即终止并提示用户检查凭据
4. WHEN API 返回 402（配额超限）THEN THE System SHALL 立即终止并提示用户充值
5. WHEN API 调用超时 THEN THE System SHALL 使用递增超时时间重试
6. WHEN API 返回 400（内容过滤）THEN THE System SHALL 跳过该块并标记
7. THE System SHALL 为每种错误类型显示清晰的用户友好错误消息

### 需求 9: 输出格式与预览

**用户故事:** 作为用户，我希望能够以多种格式获取翻译结果，以便在不同场景下使用。

#### 验收标准

1. THE System SHALL 生成 Markdown 格式的主要输出，保留标题、列表、表格和图像引用
2. THE System SHALL 生成带样式的 HTML 输出用于浏览器预览
3. THE System SHALL 生成纯文本格式作为备用
4. THE System SHALL 在浏览器中提供 Markdown 预览功能
5. THE System SHALL 提供一键下载功能，将所有格式和图像打包为 ZIP 文件
6. WHEN 翻译完成 THEN THE System SHALL 在 3 秒内准备好预览

### 需求 10: 临时文件管理

**用户故事:** 作为系统管理员，我希望系统能够自动管理临时文件，以便避免磁盘空间耗尽。

#### 验收标准

1. THE System SHALL 为上传、处理和输出创建独立的临时目录
2. THE System SHALL 将提取的图像保存到本地临时目录
3. THE System SHALL 自动清理超过 24 小时的文件
4. THE System SHALL 在任务完成或取消后保留结果文件至少 24 小时
5. WHEN 磁盘空间不足 THEN THE System SHALL 拒绝新的上传并显示错误消息

### 需求 11: API 端点设计

**用户故事:** 作为前端开发者，我希望有清晰的 API 端点，以便集成翻译功能。

#### 验收标准

1. THE System SHALL 提供 POST /api/analyze 端点用于文件上传和复杂度分析（支持 PDF 和 Markdown）
2. THE System SHALL 提供 POST /api/translate 端点用于启动翻译
3. THE System SHALL 提供 GET /api/config 端点用于获取公开的系统配置
4. THE /api/translate 端点 SHALL 使用 SSE 流式传输进度更新
5. WHEN 分析请求成功 THEN THE /api/analyze 端点 SHALL 返回文件信息、复杂度报告（PDF）或基础统计（Markdown）
6. WHEN 翻译请求成功 THEN THE /api/translate 端点 SHALL 返回结果文件路径
7. THE /api/config 端点 SHALL 返回可用的模型列表、默认配置和限制参数，但不包含 API 密钥

### 需求 12: 环境配置管理

**用户故事:** 作为部署工程师，我希望能够通过环境变量配置系统，以便在不同环境中灵活部署。

#### 验收标准

1. THE System SHALL 从环境变量读取翻译模型配置（base URL、API key、模型名称）
2. THE System SHALL 从环境变量读取视觉模型配置（独立于翻译模型）
3. WHERE 配置了代理模型 THEN THE System SHALL 使用代理模型配置
4. THE System SHALL 从环境变量读取默认设置（语言、解析模式、领域上下文）
5. THE System SHALL 从环境变量读取分块和并发参数
6. THE System SHALL 从环境变量读取系统限制（文件大小、页数、预览页数）
7. THE System SHALL 从环境变量读取临时文件管理设置

### 需求 13: Docker 容器化部署

**用户故事:** 作为运维工程师，我希望系统能够容器化部署，以便简化部署和扩展。

#### 验收标准

1. THE System SHALL 提供基于 Node 18-alpine 的 Dockerfile
2. THE Dockerfile SHALL 配置卷挂载用于临时和输出目录
3. THE Dockerfile SHALL 暴露端口 3000
4. THE System SHALL 在容器启动时验证必需的环境变量
5. THE System SHALL 在容器启动时创建必需的临时目录

### 需求 14: 性能要求

**用户故事:** 作为用户，我希望系统响应迅速，以便高效完成翻译任务。

#### 验收标准

1. THE System SHALL 在 10 秒内完成 50MB 文件的上传和分析
2. THE System SHALL 在 3 秒内准备好翻译结果预览
3. THE System SHALL 支持至少 10 个并发翻译任务（可配置）
4. WHEN 使用快速模式 THEN THE System SHALL 比精确模式快至少 3 倍

### 需求 15: 用户界面设计

**用户故事:** 作为用户，我希望界面直观易用，以便快速完成翻译配置和监控。

#### 验收标准

1. THE System SHALL 使用 shadcn/ui 和 Tailwind CSS 构建响应式界面
2. THE System SHALL 在上传区域提供清晰的拖放视觉反馈
3. THE System SHALL 使用颜色编码区分简单页面和复杂页面
4. THE System SHALL 在配置表单中提供工具提示解释高级参数
5. THE System SHALL 在翻译过程中禁用配置表单
6. THE System SHALL 在任务完成时显示成功通知

### 需求 16: 状态管理

**用户故事:** 作为前端开发者，我希望有清晰的状态管理，以便维护应用状态的一致性。

#### 验收标准

1. THE System SHALL 使用 Zustand 管理全局应用状态
2. THE System SHALL 维护上传文件状态（文件信息、验证状态）
3. THE System SHALL 维护分析结果状态（复杂度报告、页面分类）
4. THE System SHALL 维护翻译配置状态（领域上下文、语言、模型、参数）
5. THE System SHALL 维护翻译进度状态（当前页面、百分比、ETA）
6. THE System SHALL 维护结果状态（输出文件路径、预览内容）

### 需求 17: Markdown 渲染

**用户故事:** 作为用户，我希望能够在浏览器中预览 Markdown 格式的翻译结果，以便快速验证翻译质量。

#### 验收标准

1. THE System SHALL 使用 react-markdown 渲染 Markdown 内容
2. THE System SHALL 正确渲染标题、列表、表格和代码块
3. THE System SHALL 正确显示图像引用
4. THE System SHALL 为 Markdown 预览应用适当的样式
5. THE System SHALL 支持在预览中滚动浏览长文档

### 需求 18: 数据持久化策略

**用户故事:** 作为系统架构师，我希望系统采用无状态设计，以便简化部署和扩展。

#### 验收标准

1. THE System SHALL 采用无状态设计，使用文件系统存储数据
2. THE System SHALL 不使用数据库存储翻译数据
3. THE System SHALL 为每个任务生成唯一标识符
4. THE System SHALL 使用任务标识符组织临时文件和输出文件
5. THE System SHALL 在响应中返回任务标识符用于结果检索

### 需求 19: 语言检测

**用户故事:** 作为用户，我希望系统能够自动检测源语言，以便简化配置流程。

#### 验收标准

1. WHEN PDF 文本提取完成 THEN THE System SHALL 自动检测源语言
2. THE System SHALL 支持检测至少 20 种常见语言
3. THE System SHALL 显示检测到的语言及置信度
4. THE System SHALL 允许用户手动覆盖检测到的语言
5. WHEN 语言检测失败 THEN THE System SHALL 提示用户手动选择源语言

### 需求 20: 图像处理

**用户故事:** 作为用户，我希望翻译结果中保留原始图像，以便保持文档的完整性。

#### 验收标准

1. THE PDF_Processor SHALL 从 PDF 中提取所有嵌入图像
2. THE PDF_Processor SHALL 将图像保存为 PNG 或 JPEG 格式
3. THE PDF_Processor SHALL 为每个图像生成唯一文件名
4. THE System SHALL 在 Markdown 输出中使用相对路径引用图像
5. THE System SHALL 在 ZIP 下载包中包含所有提取的图像
6. THE System SHALL 在 HTML 预览中正确显示图像

### 需求 21: PDF 对照预览

**用户故事:** 作为用户，我希望能够在翻译完成后同时查看原始 PDF 和翻译结果，以便对照验证翻译质量并快速定位问题。

#### 验收标准

1. THE System SHALL 提供分屏对照预览界面，左侧显示原始 PDF，右侧显示翻译结果
2. THE System SHALL 使用 pdfjs-dist 在浏览器端渲染原始 PDF 文件
3. THE System SHALL 在右侧以 Markdown 或 HTML 格式显示翻译内容
4. THE System SHALL 支持两侧独立或同步滚动模式切换
5. WHEN 同步滚动模式启用 THEN THE System SHALL 保持两侧内容在纵向滚动时尽量对齐

#### 同步滚动对齐实现策略

##### 页面级对齐方案
1. THE System SHALL 在翻译输出中为每页内容添加页码锚点标记（如 `<!-- PAGE:1 -->`）
2. THE System SHALL 在 PDF 渲染时记录每页的起始位置（Y 坐标）
3. THE System SHALL 在翻译内容渲染时记录每个页码锚点的位置
4. WHEN 用户滚动任一侧 THEN THE System SHALL 计算当前可见的主要页码
5. THE System SHALL 将另一侧滚动到对应页码的锚点位置

##### 比例映射方案（备选）
1. THE System SHALL 计算 PDF 总高度与翻译内容总高度的比例
2. WHEN 用户滚动任一侧 THEN THE System SHALL 按比例计算另一侧的滚动位置
3. THE System SHALL 使用平滑滚动动画避免突兀的跳转

##### 用户交互
1. THE System SHALL 提供同步滚动开关，默认为关闭
2. THE System SHALL 提供分屏比例调整滑块（如 50:50、70:30）
3. THE System SHALL 支持双击左侧页面时，右侧自动滚动到对应翻译内容
4. THE System SHALL 在右侧翻译内容中显示页码指示器
5. THE System SHALL 支持通过页码快速跳转到指定位置

##### 性能优化
1. THE System SHALL 使用虚拟滚动技术渲染长文档（仅渲染可见区域）
2. THE System SHALL 对 PDF 页面采用懒加载策略
3. THE System SHALL 使用防抖（debounce）处理滚动事件，避免频繁计算
4. THE System SHALL 缓存已渲染的 PDF 页面，避免重复渲染

### 需求 22: Markdown 预览与编辑

**用户故事:** 作为用户，我希望能够在翻译完成后预览和编辑 Markdown 格式的翻译结果，以便手动修正翻译错误并导出最终版本。

#### 验收标准

##### 预览模式
1. THE System SHALL 提供三种预览模式切换：简单预览、对照预览、Markdown 编辑
2. THE System SHALL 在 Markdown 编辑模式下提供分栏视图：左侧编辑器、右侧实时预览
3. THE System SHALL 支持编辑器与预览区的同步滚动

##### 编辑器功能
1. THE System SHALL 使用 Monaco Editor 提供代码编辑器风格的 Markdown 编辑体验
2. THE System SHALL 提供 Markdown 语法高亮
3. THE System SHALL 提供常用 Markdown 工具栏：
   - 标题（H1-H3）
   - 粗体、斜体、删除线
   - 有序/无序列表
   - 引用块、代码块
   - 链接、图片、表格
4. THE System SHALL 支持快捷键操作（Ctrl+B 粗体、Ctrl+I 斜体、Ctrl+S 保存等）
5. THE System SHALL 提供行号显示
6. THE System SHALL 支持查找/替换功能（Ctrl+F / Ctrl+H）

##### 实时预览
1. THE System SHALL 在用户输入时实时渲染 Markdown 预览（防抖 300ms）
2. THE System SHALL 正确渲染标题、列表、表格、代码块、图像引用
3. THE System SHALL 支持预览区与编辑器的双向同步滚动

##### 保存与同步
1. THE System SHALL 提供"保存修改"按钮，将编辑后的内容更新到服务器
2. THE System SHALL 在用户有未保存修改时显示提示标记（如 "● 未保存"）
3. WHEN 用户保存修改 THEN THE System SHALL 同步更新服务端的 MD、HTML、TXT 文件
4. WHEN 用户保存修改 THEN THE System SHALL 重新生成 ZIP 下载包（包含最新内容）
5. THE System SHALL 在用户离开页面时提醒有未保存的修改（beforeunload）
6. THE System SHALL 提供"恢复原始"功能，撤销所有编辑恢复到初始翻译结果

##### 下载内容一致性
1. WHEN 用户下载单个格式（MD/HTML/TXT）THEN THE System SHALL 返回最新保存的版本
2. WHEN 用户下载 ZIP 包 THEN THE System SHALL 包含最新保存的所有格式文件
3. THE System SHALL 确保下载内容与预览/编辑内容完全一致

#### 技术实现

##### 前端组件
1. THE System SHALL 创建 `MarkdownEditor` 组件封装 Monaco Editor
2. THE System SHALL 使用 `@monaco-editor/react` 库
3. THE System SHALL 配置 Monaco Editor 支持 Markdown 语言模式

##### API 端点
1. THE System SHALL 提供 `PUT /api/output/{taskId}/translation.md` 端点用于保存编辑
2. WHEN 收到保存请求 THEN THE API SHALL 更新 MD 文件并重新生成 HTML、TXT 格式
3. WHEN 收到保存请求 THEN THE API SHALL 重新打包 ZIP 文件
4. THE API SHALL 返回更新状态和更新时间戳

##### 状态管理
1. THE System SHALL 在 Zustand Store 中维护编辑状态（editedContent、isDirty、lastSaved）
2. THE System SHALL 区分"原始翻译内容"和"用户编辑内容"
3. THE System SHALL 在页面刷新后从服务器加载最新保存的内容

#### UI 布局

```
┌─────────────────────────────────────────────────────────────────┐
│ 翻译结果            [简单预览] [对照预览] [Markdown编辑]        │
├─────────────────────────────────────────────────────────────────┤
│ [H1][H2][H3] │ [B][I][~] │ [•][1.][>][```] │ [🔗][📷][表] │    │
│                                       [查找] [保存 ●] [恢复原始] │
├─────────────────────────────┬───────────────────────────────────┤
│  1 │ ## 第 1 页             │                                   │
│  2 │                        │   第 1 页                         │
│  3 │ 这是翻译后的内容，     │   ════════                        │
│  4 │ 用户可以在此修改...    │                                   │
│  5 │                        │   这是翻译后的内容，              │
│  6 │ ## 第 2 页             │   用户可以在此修改...             │
│  7 │                        │                                   │
│    │ [Monaco Editor]        │   [实时 Markdown 预览]            │
│    │                        │                                   │
├─────────────────────────────┴───────────────────────────────────┤
│ 行 3, 列 12 │ UTF-8 │ Markdown │ ● 未保存 │ 上次保存: --:--     │
└─────────────────────────────────────────────────────────────────┘
```

### 需求 24: Markdown 输入支持

**用户故事:** 作为用户，我希望能够直接上传现有的 Markdown 文档进行翻译，以便处理已经过 OCR 或提取的内容。

#### 验收标准

1. THE System SHALL 接受 .md 或 .markdown 扩展名的文件作为输入
2. WHEN 上传 Markdown 文件 THEN THE System SHALL 跳过 PDF 验证和提取步骤
3. THE System SHALL 解析 Markdown 内容并提取其中的图片链接（如 `![alt](url)`）
4. THE System SHALL 统计 Markdown 的行数并估算“页数”（每 50 行计为 1 页）
5. THE System SHALL 支持对 Markdown 中的远程图片进行下载和翻译（适用 Requirement 23）
6. THE System SHALL 将 Markdown 内容作为输入传递给翻译引擎，跳过 TextChunker 的部分预处理（根据 Markdown 结构分块）
7. THE System SHALL 保留 Markdown 的原始结构（标题、列表、代码块）
8. THE System SHALL 自动检测 Markdown 文本的语言

### 需求 25: 自动语言检测 (已包含在 Req 19，此处确认 Markdown 支持)
1. THE System SHALL 对 Markdown 输入内容进行语言检测（取前 2000 字符）

### 需求 23: 图片翻译三模式系统

**用户故事:** 作为用户，我希望能够控制图片翻译的行为，以便在翻译质量和成本之间取得平衡，并避免翻译不含文字的图片。

#### 验收标准

##### 环境配置
1. THE System SHALL 支持通过环境变量配置图片翻译参数：
   - IMAGE_TRANSLATION_API_KEY: 图片翻译 API 密钥
   - IMAGE_TRANSLATION_ENDPOINT: 图片翻译 API 端点
   - IMAGE_TRANSLATION_MODEL: 图片翻译模型名称
   - IMAGE_TRANSLATION_SIZE: 生成图片的尺寸
   - IMAGE_TRANSLATION_ENABLED: 是否默认启用（true/false）

##### 三种翻译模式
1. THE System SHALL 提供三种图片翻译模式：
   - **disabled**: 完全跳过图片翻译
   - **manual**: 用户手动选择需要翻译的图片（默认）
   - **auto**: AI 自动检测图片中的文字，仅翻译含文字的图片
2. WHEN 模式为 disabled THEN THE System SHALL 不翻译任何图片
3. WHEN 模式为 manual THEN THE System SHALL 仅翻译用户选择的图片
4. WHEN 模式为 auto THEN THE System SHALL 使用视觉模型检测每张图片是否包含文字
5. WHEN 图片包含文字 AND 模式为 auto THEN THE System SHALL 翻译该图片
6. WHEN 图片不包含文字 AND 模式为 auto THEN THE System SHALL 跳过该图片

##### 文字检测功能
1. THE System SHALL 使用多模态视觉模型（如 doubao-seed）检测图片中的文字
2. THE System SHALL 返回文字检测结果，包含：
   - hasText: 是否包含文字（布尔值）
   - textLength: 估计文字数量
   - confidence: 检测置信度（0-100）
   - reason: 检测理由
3. THE System SHALL 支持配置文字数量阈值（autoDetectMinLength，默认 5）
4. WHEN 检测到的文字数量 < 阈值 THEN THE System SHALL 判定为不含文字
5. THE System SHALL 为文字检测实施速率限制（500ms 间隔）

##### 智能推荐功能
1. THE System SHALL 在 manual 模式下提供"智能推荐"功能
2. WHEN 用户点击"智能推荐" THEN THE System SHALL 批量检测所有图片
3. THE System SHALL 显示检测进度和实时结果
4. THE System SHALL 自动勾选检测到包含文字的图片
5. THE System SHALL 显示检测统计信息（总数、含文字、无文字）

##### 图片选择界面
1. THE System SHALL 在翻译配置页面提供图片选择组件
2. THE System SHALL 在文件分析后提取并显示所有图片的预览
3. THE System SHALL 显示每张图片的 URL、alt 文本和文件名
4. THE System SHALL 提供三个模式按钮：不翻译、手动选择、自动检测
5. WHEN 模式为 manual THEN THE System SHALL 显示图片网格和选择框
6. THE System SHALL 提供批量操作按钮：全选、全不选、智能推荐
7. THE System SHALL 显示当前选中的图片数量

##### 翻译流程集成
1. WHEN 翻译开始 THEN THE System SHALL 根据模式决定图片翻译策略
2. THE System SHALL 在翻译日志中记录跳过的图片和原因
3. THE System SHALL 分别统计已翻译和跳过的图片数量
4. WHEN 模式为 auto THEN THE System SHALL 在翻译前检测每张图片
5. THE System SHALL 在翻译提示词中包含图片翻译的附加说明

##### 成本优化
1. THE System SHALL 通过文字检测避免翻译无文字图片
2. WHEN 视觉模型检测成本约 0.01元/张 AND 图片翻译成本约 0.1-0.5元/张 THEN THE System SHALL 显著降低总成本
3. THE System SHALL 在 manual 模式下让用户完全控制翻译范围
4. THE System SHALL 在 auto 模式下平衡自动化和成本

##### API 端点
1. THE System SHALL 提供 POST /api/detect-image-text 端点用于批量文字检测
2. THE API SHALL 接受参数：taskId 和 imageUrls 数组
3. THE API SHALL 返回每张图片的检测结果和统计信息
4. THE API SHALL 支持取消正在进行的检测任务

##### 类型定义
1. THE System SHALL 在 TranslationConfig.imageTranslation 中包含：
   - mode: "disabled" | "manual" | "auto"
   - selectedImages: string[]（URL 列表）
   - autoDetectMinLength: number（最小文字数量阈值）
   - enabled: boolean（是否启用）
   - apiKey, endpoint, model, size（API 配置）
2. THE System SHALL 在分析结果中包含 images 数组：
   - url: 图片 URL
   - alt: 图片 alt 文本
   - filename: 图片文件名

#### 用户体验

##### 典型工作流 - 手动模式
1. 用户上传 Markdown 文件 → 系统分析并提取图片列表
2. 用户在配置页面看到所有图片的预览网格
3. 用户点击"智能推荐" → 系统检测所有图片并自动勾选含文字的图片
4. 用户可以手动调整选择（勾选/取消勾选）
5. 用户开始翻译 → 系统仅翻译选中的图片

##### 典型工作流 - 自动模式
1. 用户上传 Markdown 文件 → 系统分析并提取图片列表
2. 用户选择"自动检测"模式
3. 用户开始翻译 → 系统在翻译过程中自动检测每张图片
4. 系统仅翻译检测到包含文字的图片
5. 系统在日志中显示每张图片的检测结果和决策

#### 实现优先级

| 优先级 | 功能 | 说明 |
|--------|------|------|
| P0 | Monaco Editor 集成 + 实时预览 | 核心编辑体验 |
| P0 | 保存修改 + 服务端同步所有格式 | 确保下载一致性 |
| P1 | 工具栏 + 快捷键 | 提升编辑效率 |
| P1 | 未保存提示 + 离开确认 | 防止数据丢失 |
| P2 | 同步滚动 | 改善预览体验 |
| P2 | 查找替换 | 批量修改支持 |
| P3 | 恢复原始 | 撤销所有编辑 |

### 需求 26: 翻译 Prompt 优化与灵活配置

**用户故事:** 作为用户，我希望系统能够使用优化的翻译 Prompt，以便获得更高质量、更一致的翻译结果，同时支持不同领域和文档类型的翻译需求。

#### 验收标准

##### Prompt 结构设计
1. THE System SHALL 使用分层 Prompt 结构，包含以下层级：
   - 任务描述层：说明源语言和目标语言
   - 领域上下文层：使用用户提供的领域背景（**必需，现有功能**）
   - 术语表层：动态注入术语表（可选，需求 20）
   - 格式要求层：明确翻译格式和保留规则
   - 特殊指令层：用户自定义的额外要求（**可选，新增功能**）

2. THE System SHALL 保持现有的领域上下文功能：
   ```
   领域上下文：{domainContext}
   ```
   - domainContext 由用户在配置界面提供（预设或自定义）
   - 每次翻译都会使用，不是可选项
   - 示例："社会保障政策"、"技术文档"、"医学文献"等

3. THE System SHALL 动态构建任务描述：
   ```
   请将以下文本从 {sourceLanguage} 翻译到 {targetLanguage}。
   ```

##### 领域上下文注入
1. THE System SHALL 在每次翻译时使用用户提供的领域上下文（**必需，现有功能**）

2. THE System SHALL 在 Prompt 中包含：
   ```
   领域上下文：{domainContext}
   ```

3. THE System SHALL 支持用户在配置界面输入自定义领域背景

4. THE System SHALL 提供常用领域预设选项（社会保障、技术文档、医学、法律、金融等）

5. THE System SHALL 在格式要求中引用领域上下文：
   ```
   - 使用 {domainContext} 领域的专业术语
   ```

##### 标准格式要求
1. THE System SHALL 在所有翻译 Prompt 中包含以下标准要求：
   ```
   要求：
   - 保持原文格式（段落、换行、列表等）
   - 保留技术术语和专有名词（如适用）
   - 使用 {domainContext} 领域的专业术语
   - 若术语表中有对应条目且与当前句意一致，优先使用术语表中的译法
   - 确保翻译自然流畅
   - 只输出目标语言，不要保留原文中的其他语言
   - 不要重复上文已翻译的句子
   - 只输出翻译结果，不要添加任何解释或注释
   ```

2. THE System SHALL 确保所有内容都被完整翻译（包括标题、章节名称等）

3. THE System SHALL 明确指示保留数学公式和代码块不翻译

##### 特殊指令支持
1. THE System SHALL 支持用户添加自定义翻译指令

2. WHEN 用户提供特殊指令 THEN THE System SHALL 在 Prompt 中添加：
   ```
   特殊要求：
   {customInstructions}
   ```

3. THE System SHALL 提供常用特殊指令模板：
   - "保留所有代码块不翻译"
   - "保留品牌名称和产品名称"
   - "使用正式/非正式语气"
   - "保留专业术语的英文原文（括号注释）"

##### Prompt 配置接口
1. THE System SHALL 提供 `TranslationPromptConfig` 接口：
   ```typescript
   interface TranslationPromptConfig {
     sourceLanguage: string;
     targetLanguage: string;
     domainContext?: string;
     documentType?: string;
     customInstructions?: string;
   }
   ```

2. THE System SHALL 提供 `buildTranslationPrompt()` 函数动态构建 Prompt

3. THE System SHALL 在翻译引擎中使用构建的 Prompt

##### UI 配置界面
1. THE System SHALL 在翻译配置页面提供"领域背景"输入框

2. THE System SHALL 提供领域预设下拉菜单和自定义输入选项

3. THE System SHALL 在高级设置中提供"特殊翻译要求"文本框

4. THE System SHALL 显示 Prompt 预览（可选，用于调试）

##### 翻译一致性保证
1. THE System SHALL 确保所有文本块使用相同的 Prompt 模板

2. THE System SHALL 在 Prompt 中强调术语一致性要求

3. THE System SHALL 在分块翻译时保持上下文连贯性

### 需求 27: 翻译质量后处理与验证

**用户故事:** 作为用户，我希望系统能够自动检测和修复翻译结果中的常见问题，以便获得更高质量的最终输出。

#### 验收标准

##### 格式修复
1. THE System SHALL 在翻译完成后执行格式修复步骤

2. WHEN 检测到 HTML 表格 THEN THE System SHALL 尝试转换为 Markdown 表格格式

3. WHEN 检测到数学公式中的多余空格 THEN THE System SHALL 移除空格（如 `2 I` → `2I`）

4. WHEN 检测到列表缩进错误 THEN THE System SHALL 修复缩进

5. THE System SHALL 修复常见的 Markdown 语法错误

##### 一致性检查
1. THE System SHALL 检测中英文混杂问题

2. WHEN 检测到未翻译的英文标题 THEN THE System SHALL 标记为警告

3. THE System SHALL 检查专业术语翻译的一致性

4. WHEN 同一术语有多种翻译 THEN THE System SHALL 记录不一致项

5. THE System SHALL 提供术语一致性报告

##### 完整性验证
1. THE System SHALL 比较原文和译文的段落数量

2. WHEN 段落数量差异超过 10% THEN THE System SHALL 发出警告

3. THE System SHALL 验证图片引用的完整性

4. WHEN 图片引用缺失 THEN THE System SHALL 标记为错误

5. THE System SHALL 验证 Markdown 语法的有效性

##### 质量评分
1. THE System SHALL 为翻译结果生成质量评分（0-100）

2. THE System SHALL 评估以下维度：
   - 完整性：内容是否完整翻译
   - 一致性：术语翻译是否一致
   - 格式保留：原文格式是否保留
   - 可读性：译文是否流畅自然

3. THE System SHALL 生成问题列表，包含：
   - 问题类型（格式、一致性、完整性等）
   - 问题位置（行号或段落）
   - 严重程度（错误、警告、提示）
   - 建议修复方案

4. WHEN 质量评分低于 70 分 THEN THE System SHALL 显示警告提示

5. THE System SHALL 在结果页面显示质量报告

##### 自动修复
1. THE System SHALL 自动修复可修复的问题（格式、空格等）

2. THE System SHALL 记录所有自动修复的操作

3. THE System SHALL 提供"查看修复详情"功能

4. THE System SHALL 允许用户撤销自动修复

##### 后处理管道
1. THE System SHALL 实现后处理管道：
   ```
   翻译完成 → 格式修复 → 一致性检查 → 完整性验证 → 质量评分 → 最终输出
   ```

2. THE System SHALL 在每个步骤记录处理日志

3. THE System SHALL 支持跳过某些后处理步骤（配置选项）

### 需求 28: 图片文件命名优化

**用户故事:** 作为用户，我希望提取的图片文件名更有意义，以便快速识别图片内容和位置。

#### 验收标准

##### 智能命名策略
1. THE System SHALL 使用有意义的文件名而非哈希值

2. THE System SHALL 根据图片类型和位置生成文件名：
   - 图表：`figure_{chapter}_{number}_{description}.jpg`
   - 表格：`table_{chapter}_{number}_{description}.jpg`
   - 照片：`photo_{page}_{index}.jpg`
   - 其他：`image_{page}_{index}.jpg`

3. WHEN 图片有 alt 文本 THEN THE System SHALL 使用 alt 文本作为描述部分

4. WHEN 图片无 alt 文本 THEN THE System SHALL 使用视觉模型生成简短描述

##### 文件名规范
1. THE System SHALL 确保文件名符合以下规范：
   - 仅包含字母、数字、下划线和连字符
   - 长度不超过 100 字符
   - 使用小写字母
   - 避免特殊字符和空格

2. THE System SHALL 处理文件名冲突（添加序号后缀）

3. THE System SHALL 保留原始文件扩展名（.jpg, .png, .gif 等）

##### 描述性 Alt 文本
1. THE System SHALL 在 Markdown 中使用描述性 alt 文本：
   ```markdown
   ![图 1.1: 动态社会保障框架](./images/figure_1_1_dynamic_social_security.jpg)
   ```

2. WHEN 原文有图片说明 THEN THE System SHALL 翻译并使用该说明作为 alt 文本

3. WHEN 原文无图片说明 THEN THE System SHALL 使用视觉模型生成描述

##### 图片元数据
1. THE System SHALL 为每张图片生成元数据文件（可选）：
   ```json
   {
     "filename": "figure_1_1_dynamic_social_security.jpg",
     "originalHash": "60091e97aefe...",
     "page": 1,
     "type": "figure",
     "altText": "图 1.1: 动态社会保障框架",
     "description": "展示动态社会保障的核心目标和政策路径"
   }
   ```

2. THE System SHALL 在 images 目录下生成 `metadata.json` 文件

##### 配置选项
1. THE System SHALL 提供图片命名策略配置：
   - `descriptive`: 使用描述性名称（默认）
   - `hash`: 使用哈希值（当前方式）
   - `sequential`: 使用顺序编号（image_001.jpg）

2. THE System SHALL 允许用户在高级设置中选择命名策略

### 需求 29: 术语表功能

**用户故事:** 作为用户，我希望系统能够维护术语表，以便确保专业术语翻译的一致性和准确性。

#### 验收标准

##### 术语表管理
1. THE System SHALL 支持用户创建和管理术语表

2. THE System SHALL 提供术语表编辑界面，包含：
   - 源语言术语
   - 目标语言翻译
   - 术语类别（技术、法律、医学等）
   - 使用说明（可选）

3. THE System SHALL 支持导入/导出术语表（CSV、JSON 格式）

4. THE System SHALL 提供预设术语表模板（常见领域）

##### 术语表应用
1. WHEN 用户启用术语表 THEN THE System SHALL 在翻译前提取术语

2. THE System SHALL 在翻译 Prompt 中注入术语表：
   ```
   专业术语对照表：
   - Dynamic Social Security → 动态社会保障
   - actuarial valuation → 精算评估
   - defined benefit → 待遇确定型
   ```

3. THE System SHALL 在翻译后验证术语使用的一致性

4. WHEN 检测到术语翻译不一致 THEN THE System SHALL 标记并提供修正建议

##### 术语提取
1. THE System SHALL 支持从翻译结果中自动提取术语对

2. THE System SHALL 使用 LLM 识别专业术语和对应翻译

3. THE System SHALL 允许用户审核和添加提取的术语到术语表

4. THE System SHALL 支持术语频率统计

##### 术语高亮
1. THE System SHALL 在预览界面高亮显示术语表中的术语

2. THE System SHALL 在鼠标悬停时显示术语的翻译和说明

3. THE System SHALL 支持点击术语快速跳转到术语表

##### 术语一致性报告
1. THE System SHALL 生成术语使用报告，包含：
   - 术语出现次数
   - 翻译一致性评分
   - 不一致的翻译实例
   - 建议的标准翻译

2. THE System SHALL 在质量报告中包含术语一致性评估

### 需求 30: 翻译进度详细日志

**用户故事:** 作为用户，我希望能够查看详细的翻译日志，以便了解翻译过程中的每个步骤和可能的问题。

#### 验收标准

##### 日志级别
1. THE System SHALL 支持以下日志级别：
   - INFO: 正常进度信息
   - WARN: 警告信息（非致命问题）
   - ERROR: 错误信息（导致失败）
   - DEBUG: 调试信息（详细技术细节）

2. THE System SHALL 允许用户选择日志详细程度

##### 日志内容
1. THE System SHALL 记录以下关键事件：
   - 文件上传和验证
   - PDF 解析模式选择
   - 每页的解析结果
   - 文本分块信息
   - 每个块的翻译状态
   - API 调用和重试
   - 错误和警告
   - 后处理步骤
   - 质量检查结果

2. THE System SHALL 为每条日志记录时间戳

3. THE System SHALL 记录处理耗时

##### 日志展示
1. THE System SHALL 在进度监控界面实时显示日志

2. THE System SHALL 支持日志过滤（按级别、关键词）

3. THE System SHALL 支持日志搜索

4. THE System SHALL 提供日志导出功能（TXT、JSON）

5. THE System SHALL 使用颜色编码区分不同日志级别

##### 问题追踪
1. WHEN 翻译出现问题 THEN THE System SHALL 在日志中详细记录：
   - 问题类型
   - 发生位置（页码、块编号）
   - 错误消息
   - 重试次数
   - 最终处理结果

2. THE System SHALL 提供"仅显示问题"过滤选项

3. THE System SHALL 在翻译完成后生成问题摘要

##### 性能监控
1. THE System SHALL 记录性能指标：
   - 每页解析耗时
   - 每块翻译耗时
   - API 响应时间
   - 总处理时间

2. THE System SHALL 识别性能瓶颈

3. THE System SHALL 在日志中标记异常慢的操作

### 需求 31: 翻译任务复盘日志（按任务留存模型输入/输出）

**用户故事:** 作为用户或维护者，我希望能按任务留存每块的模型输入与输出，以便在翻译结束后复盘定位某块未译、残句、术语错误等原因。

#### 验收标准

1. THE System SHALL 支持通过环境变量或配置**可选开启**按任务写入复盘日志，默认关闭
2. WHEN 复盘日志已开启 AND 翻译任务完成（或取消） THEN THE System SHALL 在该任务的 output 目录下生成结构化日志文件（如 `translation-debug.json`）
3. THE System SHALL 在复盘日志中记录任务级元数据：taskId、开始/结束时间、语言对、总块数、成功/失败/跳过数
4. THE System SHALL 在复盘日志中为每个块记录：chunkId、原文（sourceText）、模型原始译文（rawTranslation）、状态、耗时；可选记录用户侧 prompt 片段（不记录 API Key 等敏感信息）
5. THE System SHALL 在任务目录被清理时一并删除该任务的复盘日志文件
6. 详细字段定义、格式与实现落点见 [功能方案：翻译调试/复盘日志](features/TRANSLATION_DEBUG_LOG.md)
