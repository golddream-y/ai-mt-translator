# 实现计划：AI MT Translator

## 概述

本实现计划将 AI MT Translator 设计转换为 Next.js 14+ TypeScript 应用程序的编码任务序列。系统使用混合 PDF 解析策略，@openai/agents SDK 进行协调，并通过 SSE 提供实时翻译进度。任务按照从核心基础设施到完整功能的增量构建方式组织。

## 任务

- [x] 1. 搭建项目结构和核心依赖
  - [x] 1.1 创建 Next.js 14+ 项目
    - 使用 App Router 和 TypeScript
    - 安装核心依赖：@openai/agents, pdf-lib, pdf-parse, pdfjs-dist, canvas, shadcn/ui, tailwind, zustand, react-markdown
    - 安装测试依赖：jest, @testing-library/react, @testing-library/jest-dom, fast-check, ts-jest
    - 安装工具库：p-limit, bottleneck, zod, node-cron
    - _需求: 所有需求都依赖于正确的项目设置_
  
  - [x] 1.2 设置基本目录结构
    - 按照设计文档创建目录结构
    - 配置 TypeScript 和 ESLint
    - 配置 Jest 和测试环境
    - _需求: 所有需求都依赖于正确的项目设置_
  
  - [x] 1.3 创建基础类型定义
    - 编写 `src/types/pdf.ts` - PDF 相关类型
    - 编写 `src/types/translation.ts` - 翻译相关类型
    - 编写 `src/types/api.ts` - API 相关类型
    - 编写 `src/types/config.ts` - 配置相关类型
    - 确保类型定义完整，便于后续开发
    - _需求: 所有需求都依赖于正确的类型定义_

- [x] 2. 实现环境配置系统
  - [x] 2.1 创建环境配置加载器
    - 编写 `src/lib/config/env.ts` 加载和验证环境变量
    - 支持翻译模型、视觉模型和可选的 agent 模型配置
    - 包含默认值、分块参数（默认 2000-3000 字符，重叠 200 字符）、并发设置（默认 3）和系统限制
    - _需求: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7_
  
  - [x] 2.2 编写环境配置的属性测试
    - **属性：环境验证完整性**
    - **验证需求: 12.1-12.7**
  
  - [x] 2.3 创建模型配置管理器
    - 编写 `src/lib/config/models.ts` 管理 LLM 模型配置
    - 支持多个提供商（OpenAI、阿里云、火山引擎）- 所有提供商都使用 OpenAI 兼容 API 协议
    - 实现 ModelConfig 接口，支持 baseURL、apiKey、modelName 配置
    - 提供模型配置验证和默认值处理
    - _需求: 6.6_

- [x] 3. 实现 PDF 验证和分析组件
  - [ ] 3.1 创建 PDF 文件验证器
    - 编写 `src/lib/pdf/validator.ts` 实现 FileValidator 接口
    - 验证文件大小（≤50MB）、页数（≤200）、加密状态和格式
    - 在 10 秒内完成 50MB 文件的验证
    - _需求: 1.2, 1.3, 1.4, 1.5, 1.6_
  
  - [ ] 3.2 编写文件验证的属性测试
    - **属性 1：文件验证拒绝无效文件**
    - **属性 2：文件验证接受有效文件**
    - **验证需求: 1.2-1.6**
  
  - [ ] 3.3 创建 PDF 复杂度分析器
    - 编写 `src/lib/pdf/analyzer.ts` 实现 ComplexityAnalyzer 接口
    - 分析前 5 页以检测多栏布局、表格和图像
    - 将页面分类为简单或复杂，并提供原因
    - _需求: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_
  
  - [ ] 3.4 编写复杂度分析的属性测试
    - **属性 3：复杂度分析器正确分类页面**
    - **属性 4：复杂度统计准确性**
    - **验证需求: 2.3, 2.4, 2.6**
- [x] 4. 实现 PDF 处理和文本提取
  - [ ] 4.1 创建 PDF 页面渲染器
    - 编写 `src/lib/pdf/renderer.ts` 使用 canvas 将 PDF 页面渲染为图像
    - 支持 150-200 DPI 渲染用于视觉模型分析
    - _需求: 4.2, 4.4_
  
  - [ ] 4.2 实现混合解析的 PDF 处理器
    - 编写 `src/lib/pdf/processor.ts` 实现 PDFProcessor 接口
    - 支持自动模式（基于复杂度）、快速模式（仅文本）、精确模式（仅视觉）
    - 提取嵌入图像并保存到临时目录
    - 使用提取的文本检测源语言
    - _需求: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 19.1, 19.2, 19.3, 19.4, 19.5, 20.1, 20.2, 20.3, 20.4, 20.5, 20.6_
  
  - [ ] 4.3 编写 PDF 处理的属性测试
    - **属性 5：自动模式根据复杂度选择解析方法**
    - **属性 6：固定模式使用一致的解析方法**
    - **属性 7：图像提取完整性**
    - **验证需求: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6**

- [x] 5. 实现文本分块系统
  - [ ] 5.1 创建智能文本分块器
    - 编写 `src/lib/translation/chunker.ts` 实现 TextChunker 接口
    - 将文本分割为 2000-3000 字符的块（默认值，可配置），同时保持段落完整性
    - 在相邻块之间保持可配置的重叠（默认 200 字符）
    - 通过在句子边界分割来处理过大的段落
    - 注意：较大的块大小有助于保持文本连贯性
    - _需求: 5.1, 5.2, 5.3, 5.4_
  
  - [ ] 5.2 编写文本分块的属性测试
    - **属性 8：文本块大小约束**
    - **属性 9：文本分块保持段落完整性**
    - **属性 10：相邻文本块重叠**
    - **属性 11：文本分块覆盖完整性**
    - **验证需求: 5.1, 5.2, 5.3, 5.4**

- [x] 6. 检查点 - 核心处理组件完成
  - 确保所有测试通过，如有问题请询问用户。

- [x] 7. 实现错误码系统和错误管理
  - [x] 7.1 设计并实现错误码系统
    - 编写 `src/lib/errors/error-codes.ts` 定义完整的错误码枚举
    - 错误码分类：
      - 验证错误：FILE_TOO_LARGE, TOO_MANY_PAGES, ENCRYPTED_PDF, CORRUPTED_FILE, INVALID_FORMAT
      - API 错误：RATE_LIMIT (429), SERVICE_OVERLOAD (503), TIMEOUT (408), AUTH_FAILED (401), FORBIDDEN (403), QUOTA_EXCEEDED (402), CONTENT_FILTERED (400)
      - 系统错误：DISK_FULL, MEMORY_ERROR, FILE_SYSTEM_ERROR
      - 取消错误：USER_CANCELLED, TIMEOUT_CANCELLED
      - 未知错误：UNKNOWN_ERROR
    - 每个错误码包含：code（字符串）、httpStatus（可选）、retryable（布尔值）、category（分类）
    - _需求: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7_
  
  - [x] 7.2 创建错误消息统一管理器
    - 编写 `src/lib/errors/error-messages.ts` 统一管理所有错误消息
    - 实现 `getErrorMessage(code: ErrorCode, context?: Record<string, any>): string`
    - 所有错误消息集中管理，支持国际化扩展（MVP 阶段仅中文）
    - 错误消息应该：清晰描述问题、提供可操作解决方案、避免技术术语、包含错误代码
    - _需求: 8.7_
  
  - [x] 7.3 创建日志系统
    - 编写 `src/lib/errors/logger.ts` 统一日志管理
    - 支持不同日志级别：error, warn, info, debug
    - 统一日志格式，包含：时间戳、级别、错误码、消息、上下文信息
    - 开发环境输出到控制台，生产环境可扩展文件输出
    - _需求: 8.7_
  
  - [x] 7.4 创建指数退避重试处理器
    - 编写 `src/lib/translation/retry.ts` 实现 RetryHandler 接口
    - 使用错误码系统判断是否可重试
    - 支持可重试错误（429, 503, 408）的指数退避
    - 不可重试错误（401, 403, 402）立即失败
    - 内容过滤（400）的特殊处理 - 跳过并标记为已跳过
    - 集成错误消息管理器返回用户友好消息
    - _需求: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7_
  
  - [x] 7.5 编写错误处理的属性测试
    - **属性 12：可重试错误执行重试**
    - **属性 13：不可重试错误立即失败**
    - **属性 14：内容过滤错误跳过块**
    - **属性 15：错误代码映射到用户消息**
    - **验证需求: 8.1-8.7**

- [x] 8. 实现翻译引擎和 agent 协调
  - [x] 8.1 创建 Agent 工具函数
    - 编写 `src/lib/translation/agent-tools.ts` 定义 Agent 工具
    - 工具1: `analyze_pdf_range` - 调用 ComplexityAnalyzer 分析页面复杂度
    - 工具2: `parse_page_local` - 调用 PDFProcessor 本地解析页面
    - 工具3: `parse_page_vision` - 调用 PDFProcessor 视觉解析页面（调用视觉模型 API）
    - 工具4: `translate_text_chunk` - 调用翻译模型 API 翻译文本块
    - 所有工具函数内部调用对应的服务类，保持职责分离
    - _需求: 6.1, 4.1, 4.2, 4.3, 4.4_
  
  - [x] 8.2 创建 Agent 实例管理器
    - 编写 `src/lib/translation/agent-factory.ts` 创建和配置 Agent 实例
    - 使用 @openai/agents SDK 的 Agent 类
    - 配置包含领域上下文的 instructions
    - 注册所有工具函数
    - 配置自定义 ModelProvider（支持 OpenAI 兼容 API）
    - _需求: 6.1, 6.6_
  
  - [x] 8.3 实现 AgentOrchestrator（Agent 协调器）
    - 编写 `src/lib/translation/orchestrator.ts` 实现 AgentOrchestrator 接口
    - 持有 Agent 实例（通过 agent-factory 创建）
    - 使用 p-limit 控制并发（一个 Agent 实例 + 外层并发调用多个 run()）
    - 使用 bottleneck 实现速率限制
    - 实现进度跟踪和 ETA 计算
    - 集成 RetryHandler 处理错误
    - 支持任务取消（AbortController）
    - 支持部分结果保存
    - _需求: 6.1, 6.2, 6.3, 6.4, 6.5, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7_
  
  - [x] 8.4 创建翻译引擎
    - 编写 `src/lib/translation/engine.ts` 协调完整的翻译管道
    - 集成 PDF 处理、文本分块、AgentOrchestrator 和重试处理
    - 实现完整的工作流：PDF处理 → 文本分块 → Agent 翻译 → 结果收集
    - _需求: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_
  
  - [x] 8.5 编写翻译进度的属性测试
    - **属性 19：进度百分比单调递增**
    - **属性 20：进度完成块数不超过总数**
    - **验证需求: 7.2**
- [x] 9. 实现输出生成和文件管理
  - [x] 9.1 创建多格式输出生成器
    - 编写 `src/lib/output/markdown.ts` 生成带图像引用的 Markdown
    - 编写 `src/lib/output/html.ts` 将 Markdown 转换为带样式的 HTML
    - 编写 `src/lib/output/plainText.ts` 从 Markdown 生成纯文本（去除格式标记）
    - 编写 `src/lib/output/zipper.ts` 创建包含所有格式和图像的 ZIP 包
    - _需求: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6_
  
  - [x] 9.2 编写输出生成的属性测试
    - **属性 16：输出生成器生成所有格式**
    - **属性 17：Markdown 到 HTML 转换保持结构**
    - **属性 18：ZIP 包包含所有输出文件**
    - **验证需求: 9.1, 9.2, 9.3, 9.5**
  
  - [x] 9.3 创建临时文件管理器
    - 编写 `src/lib/storage/temp.ts` 实现 TempFileManager 接口
    - 创建任务特定的目录结构
    - 保存上传文件、提取的图像和处理结果
    - _需求: 10.1, 10.2, 10.3, 10.4, 10.5_
  
  - [x] 9.4 实现文件清理系统
    - 编写 `src/lib/storage/cleanup.ts` 用于自动文件清理
    - MVP 阶段：在每次任务完成后检查并清理超过 24 小时的文件
    - 保留活动任务的文件（通过任务状态跟踪）
    - 后续扩展：可添加定时任务（node-cron）定期清理
    - _需求: 10.3, 10.4_

- [x] 10. 实现带 SSE 支持的 API 路由
  - [x] 10.1 创建健康检查 API 端点
    - 编写 `src/app/api/health/route.ts` 用于 GET /api/health
    - 检查必需的环境变量配置
    - 检查系统状态（磁盘空间、临时目录可写性）
    - 用于 Docker 部署验证和监控
    - _需求: 13.4_
  
  - [x] 10.2 创建文件分析 API 端点
    - 编写 `src/app/api/analyze/route.ts` 用于 POST /api/analyze
    - 处理文件上传、验证、复杂度分析和语言检测
    - 返回任务 ID、验证结果、复杂度报告和检测到的语言
    - _需求: 11.1, 11.4_
  
  - [x] 10.3 创建带 SSE 的翻译 API 端点
    - 编写 `src/app/api/translate/route.ts` 用于 POST /api/translate
    - 实现服务器发送事件（SSE）用于实时进度更新
    - 集成 TranslationEngine 执行翻译流程
    - 支持任务取消（通过 AbortController）和部分结果保存
    - 将 AgentOrchestrator 的进度回调转换为 SSE 事件
    - _需求: 11.2, 11.3, 11.5_
  
  - [x] 10.4 编写 API 端点的集成测试
    - 使用 Jest 测试完整的上传 → 分析 → 翻译 → 输出流程
    - 测试 SSE 进度流和取消功能
    - 使用模拟的 LLM API 进行测试（避免真实 API 调用）
    - _需求: 11.1, 11.2, 11.3, 11.4, 11.5_

- [x] 11. 实现前端状态管理
  - [x] 11.1 创建应用状态的 Zustand store
    - 编写 `src/store/useTranslationStore.ts` 实现 TranslationStore 接口
    - 管理上传、分析、配置、翻译和结果状态
    - 包含状态更新和任务管理的操作
    - _需求: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6_
  
  - [x] 11.2 编写状态管理的单元测试
    - 使用 Jest 测试状态转换和操作处理器
    - 测试状态重置功能
    - 注意：系统采用无状态设计，前端状态不持久化到数据库
    - 可选：测试 localStorage 保存用户配置偏好（如默认语言选择）
    - _需求: 16.1-16.6_

- [x] 12. 实现 UI 组件
  - [ ] 12.1 创建文件上传组件
    - 编写 `src/components/FileUploader.tsx` 支持拖放
    - 显示上传进度和验证反馈
    - _需求: 1.1, 1.7, 15.1, 15.2_
  
  - [x] 12.2 创建复杂度报告组件
    - 编写 `src/components/ComplexityReport.tsx` 显示分析结果
    - 使用颜色编码区分简单和复杂页面
    - _需求: 2.2, 15.3_
  
  - [ ] 12.3 创建翻译配置表单
    - 编写 `src/components/TranslationConfig.tsx` 用于翻译设置
    - 领域上下文：预设下拉菜单（社保政策、法律法规、技术文档、医学文献、金融财经、学术论文、通用）+ 自定义输入框
    - 语言选择：预设下拉菜单（中文、英文、日文、韩文等）+ 自定义输入（支持任意语言代码）
    - 模型选择和高级选项（分块大小、重叠度、并发数）
    - 为高级参数提供工具提示
    - 注意：单页面设计，保持简单，避免增加复杂度
    - _需求: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 15.4, 15.5_
  
  - [x] 12.4 创建进度监控组件
    - 编写 `src/components/ProgressMonitor.tsx` 用于实时进度显示
    - 显示进度条、当前页面、ETA 和解析模式
    - 支持任务取消
    - _需求: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7_
  
  - [x] 12.5 创建结果预览组件
    - 编写 `src/components/ResultPreview.tsx` 支持 Markdown 渲染
    - 支持滚动浏览长文档和下载功能
    - _需求: 9.4, 9.5, 9.6, 17.1, 17.2, 17.3, 17.4, 17.5_
- [x] 13. 实现主应用页面
  - [x] 13.1 创建主页面布局
    - 编写 `src/app/page.tsx` 集成所有 UI 组件
    - 实现单页面应用，步骤式流程（上传 → 分析 → 配置 → 翻译 → 结果）
    - 将组件连接到 Zustand store 和 API 端点
    - 注意：保持简单，单页面设计，避免多页面导航增加复杂度
    - 后续可能开发其他工具，保持架构简洁便于扩展
    - _需求: 15.6_
  
  - [x] 13.2 创建带样式的根布局
    - 编写 `src/app/layout.tsx` 使用 shadcn/ui 和 Tailwind CSS
    - 确保响应式设计和可访问性
    - _需求: 15.1_

- [x] 14. 添加 Docker 容器化
  - [x] 14.1 创建 Dockerfile 和 docker-compose 配置
    - 编写基于 Node 18-alpine 的 Dockerfile，包含所需依赖
    - 配置临时和输出目录的卷挂载
    - 设置环境变量验证
    - _需求: 13.1, 13.2, 13.3, 13.4, 13.5_
  
  - [x] 14.2 创建环境配置模板
    - 编写包含所有必需环境变量的 `.env.example`
    - 记录配置选项和默认值
    - _需求: 12.1-12.7_

- [x] 15. 最终集成和测试
  - [x] 15.1 实现端到端集成
    - 将所有组件连接在一起实现完整功能
    - 测试从文件上传到结果下载的完整工作流
    - 验证性能要求（10秒分析，3秒预览）
    - _需求: 14.1, 14.2, 14.3, 14.4_
  
  - [x] 15.2 编写综合集成测试
    - 测试各种 PDF 类型的完整翻译工作流
    - 测试错误场景和恢复机制
    - 测试并发翻译限制和速率限制
    - _需求: 所有需求_

- [x] 16. 最终检查点 - 确保所有测试通过
  - 确保所有测试通过，如有问题请询问用户。

## 技术实现决策（已确定）

### Agent 架构设计
- **Agent 职责**：通过工具统一调度整个流程（分析、解析、翻译），符合 @openai/agents SDK 设计理念
- **工具函数**：内部调用对应的服务类（ComplexityAnalyzer、PDFProcessor等），保持职责分离
- **并发控制**：一个 Agent 实例 + 外层并发调用多个 `run(agent, task)`，使用 p-limit 控制并发
- **速率限制**：在 AgentOrchestrator 层面使用 bottleneck 实现

### 测试框架
- **单元测试和集成测试**：Jest + React Testing Library
- **属性测试**：fast-check
- **测试环境**：开发环境使用模拟 LLM API，集成环境使用真实 API

### 文件管理
- **文件清理**：MVP 阶段采用任务完成后检查清理，后续可扩展定时任务
- **纯文本输出**：添加 `plainText.ts`，从 Markdown 转换生成

### API 设计
- **健康检查**：添加 `/api/health` 端点用于部署验证
- **SSE 实现**：将 AgentOrchestrator 的进度回调转换为 SSE 事件

## 图片翻译三模式系统实现任务

- [x] 17. 实现图片翻译三模式系统
  - [x] 17.1 添加环境配置
    - 在 `.env` 文件添加 IMAGE_TRANSLATION_* 环境变量
    - 包含 API_KEY, ENDPOINT, MODEL, SIZE, ENABLED
    - _需求: 23 - 环境配置_
  
  - [x] 17.2 扩展类型定义
    - 在 `src/types/translation.ts` 添加图片翻译模式类型
    - 添加 mode: "disabled" | "manual" | "auto"
    - 添加 selectedImages: string[] 和 autoDetectMinLength: number
    - 在 AnalysisState 添加 images 数组（url, alt, filename）
    - _需求: 23 - 类型定义_
  
  - [x] 17.3 实现文字检测服务
    - 编写 `src/lib/image/text-detector.ts` 实现 detectTextInImage
    - 使用视觉模型（doubao-seed）检测图片中的文字
    - 返回 hasText, textLength, confidence, reason
    - 支持本地路径和远程 URL
    - 实现批量检测函数 detectTextInImages
    - _需求: 23 - 文字检测功能_
  
  - [x] 17.4 创建智能推荐 API
    - 编写 `src/app/api/detect-image-text/route.ts`
    - POST /api/detect-image-text 批量检测图片文字
    - 返回每张图片的检测结果和统计信息
    - 实施 500ms 间隔的速率限制
    - _需求: 23 - 智能推荐功能, API 端点_
  
  - [x] 17.5 更新分析 API
    - 修改 `src/app/api/analyze/route.ts` 返回图片列表
    - 从 Markdown 内容提取图片 URL、alt、filename
    - 在 markdownInfo 中包含 images 数组
    - _需求: 23 - 图片选择界面_
  
  - [x] 17.6 创建图片选择组件
    - 编写 `src/components/ImageTranslationSelector.tsx`
    - 显示三个模式按钮：不翻译、手动选择、自动检测
    - 在 manual 模式显示图片网格和选择框
    - 提供批量操作：全选、全不选、智能推荐
    - 显示检测结果和选中数量
    - _需求: 23 - 图片选择界面_
  
  - [x] 17.7 集成图片选择器到配置页面
    - 修改 `src/components/TranslationConfig.tsx`
    - 导入并集成 ImageTranslationSelector
    - 简化原有的图片翻译配置 UI
    - _需求: 23 - 图片选择界面_
  
  - [x] 17.8 更新 Markdown 处理器
    - 修改 `src/lib/markdown/processor.ts` 支持三种模式
    - disabled 模式：跳过所有图片翻译
    - manual 模式：检查 selectedImages 数组
    - auto 模式：调用 detectTextInImage 检测文字
    - 分别统计 translatedCount 和 skippedCount
    - 在日志中记录跳过原因
    - _需求: 23 - 翻译流程集成_
  
  - [x] 17.9 更新 Markdown 翻译引擎
    - 修改 `src/lib/markdown/engine.ts`
    - 传递完整的 imageTranslationConfig 包含 mode, selectedImages
    - 传递 visionModel 配置用于自动检测
    - 只在非 disabled 模式生成翻译提示词
    - _需求: 23 - 翻译流程集成_
  
  - [x] 17.10 更新翻译 API 路由
    - 修改 `src/app/api/translate/route.ts`
    - 从请求接收 mode, selectedImages, autoDetectMinLength
    - 合并前端配置与环境变量
    - 根据 mode !== "disabled" 判断是否启用
    - _需求: 23 - 翻译流程集成_
  
  - [ ] 17.11 端到端测试
    - 测试 disabled 模式：验证不翻译任何图片
    - 测试 manual 模式：选择特定图片并验证仅翻译选中的
    - 测试 auto 模式：验证自动检测和选择性翻译
    - 测试智能推荐：验证批量检测和自动勾选
    - 测试成本优化效果
    - _需求: 23 - 所有验收标准_

## Markdown 输入支持实现任务

- [x] 18. 实现 Markdown 输入支持 (已完成)
  - [x] 18.1 更新分析 API
    - 支持识别 .md 文件扩展名
    - 集成 MarkdownProcessor 进行分析
    - 绕过 PDF 验证逻辑
    - _需求: 24 - Markdown 输入支持_
  
  - [x] 18.2 增强 MarkdownProcessor
    - 实现 analyzeMarkdown 方法统计行数和估算页数
    - 实现 extractImageInfo 提取图片信息
    - _需求: 24 - Markdown 输入支持_
  
  - [x] 18.3 前端适配
    - 更新 FileUploader 支持 .md 文件选择
    - 适配 ComplexityReport 显示 Markdown 统计信息
    - _需求: 24 - Markdown 输入支持_

### 图片翻译实现要点
- **成本优化**：视觉模型检测 ~0.01元/张，图片翻译 ~0.1-0.5元/张，节省 50-90%
- **用户控制**：manual 模式提供完全控制，auto 模式提供自动化便利
- **智能推荐**：结合 manual 模式，提供 AI 辅助的半自动方案
- **数据流**：analyze → images → store → UI → translate → processor → decision

## 需要业务决策的点（待确认）

### 界面相关决策（已确认）
1. **领域上下文预设列表**（任务12.3）
   - ✅ **已确认**：预设下拉菜单（社保政策、法律法规、技术文档、医学文献、金融财经、学术论文、通用）+ 自定义输入框
   - 自定义输入允许用户输入相关参考的业务提示

2. **语言选项列表**（任务12.3）
   - ✅ **已确认**：预设下拉菜单（中文、英文、日文、韩文等）+ 自定义输入
   - 自定义输入支持任意语言代码，与领域上下文设计一致

3. **UI 交互流程**（任务13.1）
   - ✅ **已确认**：单页面应用，步骤式流程（上传 → 分析 → 配置 → 翻译 → 结果）
   - 保持简单，避免增加复杂度
   - 后续可能开发其他工具，保持架构简洁便于扩展

### 业务相关决策（已确认）
1. **默认配置值**（任务2.1）
   - ✅ **已确认**：并发数=3，分块大小=2000-3000字符，重叠=200字符
   - 理由：较大的块大小有助于保持文本连贯性

2. **错误码系统**（任务7.1-7.3）
   - ✅ **已确认**：设计完整的错误码系统，统一抽象错误和日志管理
   - 实现：错误码枚举、错误消息统一管理器、日志系统
   - 优势：方便维护、统一格式、易于扩展

## 注意事项

### 技术实现
- 每个任务都引用特定需求以便追溯
- 属性测试使用 fast-check 库验证通用正确性属性
- 单元测试验证特定示例和边缘情况
- 实现遵循混合解析策略和基于 agent 的架构
- 所有组件都设计为无状态和可容器化
- 实时进度更新使用服务器发送事件（SSE）
- 系统通过环境配置支持多个 LLM 提供商（OpenAI 兼容 API 协议）
- Agent 架构符合 @openai/agents SDK 最佳实践，保证扩展性

### 关键配置参数
- **文本分块大小**：默认 2000-3000 字符（可配置），重叠 200 字符
  - 理由：较大的块大小有助于保持文本连贯性
- **并发数**：默认 3（可配置）
- **文件大小限制**：50MB
- **页数限制**：200 页

### 错误处理
- **错误码系统**：统一的错误码枚举，便于维护和扩展
- **错误消息管理**：所有错误消息集中管理，支持国际化扩展
- **日志系统**：统一的日志格式和级别管理
- **错误分类**：验证错误、API 错误、系统错误、取消错误、未知错误

### UI/UX 设计原则
- **单页面应用**：保持简单，避免多页面导航增加复杂度
- **步骤式流程**：上传 → 分析 → 配置 → 翻译 → 结果
- **预设 + 自定义**：领域上下文和语言选择都支持预设列表和自定义输入
- **架构简洁**：后续可能开发其他工具，保持架构简洁便于扩展