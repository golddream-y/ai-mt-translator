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
