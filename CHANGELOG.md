# Changelog

本文档记录 AI MT Translator 的所有重要变更。格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.0.0/)。

## [Unreleased]

### 新增
- **术语策略模块化与波次增量术语（任务 21）**
  - 配置与前端：`terminologyStrategy` 可选「不使用 / 一次性提取 / 波次增量」，API 与 Store 透传
  - 引擎分支：PDF/Markdown 引擎按 `none` / `one-shot` / `wave` 分别处理术语与翻译
  - 单块术语选择器（`term-selector.ts`）：从累计词表中按块筛选、排序、截断后注入 prompt
  - Orchestrator 扩展：支持 `perChunkTerminology`、`returnTerms`，解析响应中的 TERMS 段到 `extractedTerms`
  - 波次执行器（`wave-runner.ts`）：按波分批翻译，波内并发，每波合并术语到累计词表并供下一波注入
  - `wave` 策略下由波次执行器接管翻译，支持 progress/status/log 与取消

### 规划中
- PDF→Markdown（多模态 OCR）管线：基于 Ollama 多模态模型，将扫描件/图片型 PDF 经 OCR 转为带图 Markdown 再翻译
- 术语一致性保证：术语表提取与 Prompt 注入，确保全篇术语翻译一致

---

## [1.0.0] - 2026-02

### 新增功能

#### 核心翻译能力
- **PDF 文档翻译**：支持混合解析策略（快速/精确/自动模式），根据文档复杂度智能选择解析方式
- **Markdown 文档翻译**：支持上传 `.md` 文件，自动下载远程图片，保留文档结构（标题、代码块、图片位置）
- **图片内文字翻译**：集成豆包 Seed API，支持三种工作模式
  - 不翻译：保留原始图片
  - 手动选择：用户勾选要翻译的图片
  - 自动检测：AI 判断图片是否含文字并自动翻译
- **多格式输出**：支持 Markdown、HTML、纯文本、ZIP 打包下载

#### 翻译优化
- **自动领域摘要**：根据文档首尾页自动生成领域描述，提升专业术语翻译准确性
- **Chunk 流程优化**：重组前按 chunkId 排序，拼接时自动去除重叠内容，保证译文顺序与格式完整
- **领域上下文**：支持预设领域（社保政策、法律法规、技术文档等）和自定义领域描述

#### 用户体验
- **实时进度反馈**：SSE 流式传输翻译进度、状态更新和实时日志
- **模型配置卡片化**：统一展示翻译模型、视觉模型、图翻译模型配置
- **智能推荐**：图片翻译模式下，AI 自动检测含文字图片并推荐翻译
- **响应式设计**：适配桌面端和移动端，优化不同屏幕尺寸下的显示效果

#### 多模型支持
- **OpenAI 兼容 API**：支持任意 OpenAI 兼容 API 提供商（OpenAI、智谱、火山引擎、阿里云百炼等）
- **灵活配置**：通过环境变量配置不同模型和 API 端点，支持多厂商切换

#### 部署与运维
- **Docker 容器化**：提供 Dockerfile 和 docker-compose 配置，一键部署
- **环境配置分离**：支持开发/生产环境配置分离（`.env.development` / `.env.production`）
- **健康检查**：提供 `/api/health` 端点用于部署验证和监控

### 技术架构

- **全前端技术栈**：Next.js 16 App Router，前后端一体，TypeScript 端到端类型安全
- **PDF 处理**：优先使用 unpdf（Node 友好），备用 pdf-lib 和 pdfjs-dist
- **状态管理**：Zustand 轻量级状态管理
- **UI 组件**：Tailwind CSS + shadcn/ui
- **错误处理**：统一的错误码系统和错误消息管理
- **重试机制**：支持可重试错误的指数退避策略

### 文档

- 完整的项目文档（需求、设计、任务清单）
- 配置指南和提供商接入示例
- 故障排除和性能优化文档
- 技术方案文档（PDF→Markdown、翻译优化）

---

## 版本说明

- **[Unreleased]**：规划中或开发中的功能
- **[1.0.0]**：首个稳定版本，包含核心翻译功能和基础优化

---

## 链接

- [项目 README](./README.md)
- [文档中心](./docs/README.md)
