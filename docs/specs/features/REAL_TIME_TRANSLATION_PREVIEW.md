# 实时翻译预览

## 1. 目标

在翻译进行中**实时展示已完成的译文内容**，使用户不必等整份文档译完即可发现：

- 残句、缺字
- 术语或风格不一致
- 漏译、格式错、未译标题等

便于尽早发现问题并取消或调整，提升可观测性与可控性。

## 2. 功能范围

### 2.1 展示内容

- **按文档顺序展示**：收到每个 chunk 的译文后，按 chunkId 的文档顺序（如 `seg0_chunk0`、`seg0_chunk1`、`page1_chunk0`）排序后展示，阅读体验接近正文顺序。
- **单块展示**：每块包含：
  - **块标识**：如 `[块 seg0_chunk0]` 或「第 N 块」，便于与日志、失败块对应。
  - **译文全文**：该块完整译文，不截断。
- **可选**：块数极多（如 >50）时，可对单块做「默认折叠 / 点击展开」或「每块最多展示前 N 字 + 展开」以控制 DOM 与性能，具体由实现阶段决定。

### 2.2 展示位置与交互

- **位置**：翻译进度区域（与进度条、ETA、取消按钮同一上下文）**下方**，作为「实时翻译预览」独立区域。
- **默认折叠**：预览区域默认折叠，用户点击「展开」或「查看实时译文」后再展示内容，避免干扰不关心的用户。
- **可滚动**：内容区域可滚动，支持查看全部已完成的块。

### 2.3 生命周期

- **开始翻译时**：清空上一轮的预览内容。
- **翻译进行中**：每完成一个 chunk 即追加（按顺序插入）对应译文。
- **翻译结束 / 进入结果页**：自动清空预览内容，避免与最终结果混淆；不持久化到结果页。

### 2.4 性能与上限（可选）

- 先期实现可不做严格条数/字数上限；若大文档（如数百块）出现卡顿，再考虑：
  - 最多保留最近 N 块（如 100），或
  - 每块默认只展示前 M 字（如 300）+「展开」看全文。

## 3. 数据流与接口

### 3.1 后端

- **Orchestrator**：在每块翻译成功时，除更新进度外，调用可选回调  
  `onChunkComplete?(chunkId: string, translatedText: string, pageNumber?: number)`。
- **Engine（Markdown / PDF）**：将上层传入的 `onChunkComplete` 透传给 orchestrator 的 `TranslateOptions`。
- **API `/api/translate`**：在调用 engine 时传入 `onChunkComplete`；在该回调中向 SSE 流推送新事件：
  - **事件类型**：`chunk-complete`
  - **载荷**：`{ chunkId: string; translatedText: string; pageNumber?: number }`

### 3.2 前端

- **SSE 消费**：在现有翻译流处理逻辑中监听 `chunk-complete` 事件，将 `data` 追加到「实时预览」数据源（建议存于 Zustand 的翻译相关状态，如 `translationState.liveChunks`）。
- **状态**：
  - 开始翻译时清空 `liveChunks`。
  - 收到 `chunk-complete` 时按 chunkId 插入并排序，再更新 UI。
  - 翻译完成或进入结果页时清空。
- **UI 组件**：在进度监控组件（ProgressMonitor）内或与其同级增加「实时翻译预览」区块，根据 `liveChunks` 渲染为按块标识 + 译文的列表，支持折叠/展开与滚动。

### 3.3 类型约定

- **SSE 事件**（扩展现有 `TranslateEvent`）：
  - `| { type: "chunk-complete"; data: { chunkId: string; translatedText: string; pageNumber?: number } }`
- **Orchestrator `TranslateOptions`**（扩展）：
  - `onChunkComplete?: (chunkId: string, translatedText: string, pageNumber?: number) => void`

## 4. 与现有能力的关系

- **进度与日志**：不变。进度条、ETA、实时日志仍按现有逻辑；实时预览是**附加**信息，不替代进度或日志。
- **重试**：重试失败块时，若需也可推送 `chunk-complete`（复用同一事件类型），实现上可选。
- **波次翻译**：波次模式下每波内块完成时同样触发 `onChunkComplete`，无需特殊分支。

## 5. 验收要点

- 翻译进行中，每完成一个 chunk，前端在「实时翻译预览」中能按文档顺序看到该块标识与译文。
- 预览区域可折叠/展开，内容可滚动；开始新翻译时预览被清空，翻译结束或进入结果页后预览被清空。
- 大文档下（若实现上限）不因预览导致明显卡顿或内存问题。

## 6. 参考

- 流式反馈与 SSE：`docs/specs/design.md` 中「流式反馈」「翻译执行流程」。
- 进度与事件：`src/types/api.ts`（TranslateEvent）、`src/lib/translation/orchestrator.ts`（TranslateOptions）。
