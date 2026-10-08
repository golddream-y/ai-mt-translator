# 功能特性方案文档

本目录包含新功能特性的技术方案文档。

## 文档列表

- **[PDF→Markdown（GLM-OCR）方案](./PDF_TO_MARKDOWN_GLM_OCR.md)** - PDF 经多模态/OCR 转 Markdown 再翻译的技术方案
  - 应用内模块化设计
  - GLM-OCR 核心解析
  - 内容重组与后处理
  - 与现有翻译流程集成

- **[实时翻译预览](./REAL_TIME_TRANSLATION_PREVIEW.md)** - 翻译进行中按块流式展示译文内容
  - 目标与展示内容（按文档顺序、块标识 + 译文）
  - 展示位置与交互（进度下方、默认折叠、可滚动）
  - 数据流与接口（SSE `chunk-complete`、onChunkComplete 回调）
  - 生命周期与可选性能上限

- **[翻译调试/复盘日志](./TRANSLATION_DEBUG_LOG.md)** - 按任务留存每块模型输入与输出，便于事后复盘
  - 落盘内容（任务元数据、块级 sourceText / userPrompt / rawTranslation / status / durationMs 等）
  - 落盘位置与格式（`output/<taskId>/translation-debug.json`、JSON 结构）
  - 开关与隐私（环境变量或配置、默认关闭、不记录 API Key）
  - 实现落点（API 层写入 + orchestrator 回调收集，或 orchestrator 直接写）

## 相关任务

详见 [任务清单](../tasks.md)：
- 任务中涉及 PDF→Markdown 功能的部分
- 任务中涉及实时翻译预览的部分
- 任务中涉及翻译调试/复盘日志的部分
