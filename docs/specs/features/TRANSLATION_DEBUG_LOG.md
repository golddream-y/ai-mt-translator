# 翻译调试/复盘日志

## 1. 目标

为每次翻译任务**按任务留存可复盘的日志**，使后续能：

- 查看某块的**模型输入**（发往模型的原文与 prompt 片段）与**模型输出**（原始译文），定位「为何某块未译、残句、术语错」等；
- 不依赖控制台或实时 SSE，在任务结束后从磁盘按 taskId 复盘。

当前实现仅将日志打到控制台，且**不记录**每块的完整 prompt 与译文，无法做上述复盘。

---

## 2. 功能范围

### 2.1 落盘内容

**任务级元数据**（单文件顶部或单独字段）：

- `taskId`
- `startedAt`（ISO 8601）
- `finishedAt`（ISO 8601）
- `sourceLanguage`、`targetLanguage`
- `totalChunks`、`successfulChunks`、`failedChunks`、`skippedChunks`
- `model`（可选，如模型标识或 baseURL 摘要，不记录 API Key）

**块级记录**（每块一条，按 chunkId 顺序）：

| 字段 | 说明 | 必填 |
|------|------|------|
| `chunkId` | 块标识，与 results 一致 | 是 |
| `pageNumber` | 页码/段落号（若有） | 否 |
| `sourceText` | 发翻的原文 | 是 |
| `userPrompt` | 发给模型的「用户消息」部分（不含系统指令，避免敏感信息） | 建议 |
| `fullPrompt` | 完整 prompt（可选，可由配置决定是否写入） | 否 |
| `rawTranslation` | 模型原始返回（后处理前的译文） | 是 |
| `postProcessedTranslation` | 后处理后的译文（与最终拼接前一致） | 可选 |
| `status` | `success` / `failed` / `skipped` | 是 |
| `durationMs` | 该块请求耗时（毫秒） | 建议 |
| `error` | 失败时的错误信息 | 失败时 |
| `index` | 块在本次任务中的序号（0-based） | 建议 |

- 不记录 API Key、token 等敏感信息；若 `userPrompt` 或 `fullPrompt` 中含用户粘贴的敏感内容，由调用方或配置决定是否关闭 prompt 落盘。

### 2.2 落盘位置与格式

- **路径**：与当前产出一致，写在该任务的 output 目录下。  
  - 单文件方案：`output/<taskId>/translation-debug.json`  
  - 或子目录：`output/<taskId>/translation-logs/chunks.json`（便于后续扩展按块分文件）。
- **格式**：JSON。结构建议：
  - 顶层为对象，包含 `meta`（任务元数据）与 `chunks`（块级记录数组，按 chunkId 排序）；
  - 或顶层为数组，首元素为 meta，其余为块记录（实现简单、易 append）。
- **写入时机**：整次翻译（含后处理）完成后一次性写入；若任务中途取消，可选写入已完成的块 + `meta.finishedAt: null` 或 `cancelled: true`。

### 2.3 开关与隐私

- **开关**：通过**环境变量**或**配置项**控制是否启用，例如：
  - `ENABLE_TRANSLATION_DEBUG_LOG=true`（环境变量），或
  - 配置中的 `translation.debugLog: true`（若已有统一配置结构）。
- **默认**：**关闭**（不写 debug 日志），避免生产环境占空间与泄露内容。
- **隐私**：
  - 不记录 API Key、token。
  - 若需避免 prompt 含用户敏感信息，可仅落盘 `sourceText` + `rawTranslation`，不落盘 `userPrompt`/`fullPrompt`，或提供「仅记录块级输入输出、不记录 prompt」的选项。

### 2.4 保留与清理

- 与现有任务文件一致：随任务目录一起保留，若存在「任务过期清理」逻辑，则 debug 日志随同该 taskId 目录一并删除。
- 不单独做日志轮转或大小上限；若单任务块数极多，单文件可能较大，可接受或后续增加「仅保留最近 N 块」等可选限制。

---

## 3. 数据流与实现要点

### 3.1 数据来源

- **Orchestrator**：在每块完成（成功/失败/跳过）时，可收集到：chunkId、pageNumber、sourceText（chunk.text）、prompt（promptForChunk）、rawTranslation（模型返回）、durationMs、status、error。
- **后处理**：在后处理完成后，每个 result 有 `translatedText`（即 postProcessedTranslation）；若在 API/Engine 层统一写 debug 日志，可在后处理之后、写入 translation.md 之前，根据 results + 事先在 orchestrator 中收集的「原始译文」做合并（或 orchestrator 在回调中提供 rawTranslation，由上层汇总）。

### 3.2 实现落点

- **方案 A（推荐）**：**API 层写入**  
  - Orchestrator 不依赖 taskId 或 outputDir；在每块完成时通过可选回调（如 `onChunkDebug?: (data: ChunkDebugEntry) => void`）将块级数据交给上层。  
  - API 层（或 Markdown/PDF Engine）在调用 engine 时传入该回调，将收到的条目 push 到数组，并在整次翻译完成后，根据 `dirs.output` 写入 `translation-debug.json`。  
  - 后处理后的译文可从最终 `results` 中按 chunkId 取 `translatedText` 填入 `postProcessedTranslation`。
- **方案 B**：Orchestrator 接收 `taskId` 与 `outputDir`，在内部收集块级数据，翻译结束时自行写入 `outputDir/translation-debug.json`。  
  - 缺点：Orchestrator 与「任务目录」强耦合，且当前 orchestrator 无 taskId 概念。

### 3.3 类型约定（TypeScript）

- 可在 `@/types/translation.ts` 或单独类型文件中增加：
  - `ChunkDebugEntry`：上表块级字段；
  - `TranslationDebugLog`：`{ meta: TaskDebugMeta; chunks: ChunkDebugEntry[] }`。

---

## 4. 与现有能力的关系

- **现有 logger**：仅控制台，不落盘；本特性为**额外**的按任务落盘，不替换现有 logger。
- **SSE / 实时日志**：前端看到的实时日志仍由现有 SSE 与 sendLog 提供；debug 日志为**事后复盘**用，与实时流独立。
- **清理**：若已有 `tempFileManager` 或类似逻辑按 taskId 清理 output 目录，debug 日志随目录删除即可。

---

## 5. 验收要点

- 开启开关并完成一次翻译（含至少 1 个成功块）后，在 `output/<taskId>/translation-debug.json` 中存在该任务的 meta 与 chunks 数组。
- 每个 chunk 记录包含 chunkId、sourceText、rawTranslation、status、durationMs；可选包含 userPrompt 或 fullPrompt（依配置）。
- 关闭开关时，不生成 translation-debug.json。
- 任务目录被清理时，translation-debug.json 一并删除。

---

## 6. 参考

- 翻译执行流程与 output 目录：`docs/specs/design.md`「数据流」；
- 任务目录与清理：`src/lib/storage/temp.ts`、`src/lib/storage/cleanup.ts`；
- Orchestrator 与 results 结构：`src/lib/translation/orchestrator.ts`、`@/types/translation.ts`。
