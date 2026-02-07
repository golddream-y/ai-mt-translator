# PDF → 可翻译 Markdown 技术方案（GLM-OCR 管线）

> 本文档基于「以多模态/OCR 为核心、PDF 转带图 Markdown 再翻译」的思路整理，并与现有 AI MT Translator 集成。**应用内模块化**：各阶段有中间产物，不对外提供独立 API/CLI；实现语言为 **Node**；**文本翻译**走 OpenAI 兼容 API（改 model 即可），**M2 OCR** 走 Ollama 原生 `/api/chat` + Base64 传图。

---

## 1. 目标与范围

| 目标 | 说明 |
|------|------|
| **主流程** | PDF（含图文）→ 预处理与分流 → **GLM-OCR 解析** → 内容重组 → **带本地图片的 Markdown** → 翻译应用（解析 MD → 剥离纯文本翻译 → 译文与图片/格式重组）→ 输出译文 Markdown |
| **模块化** | **应用内**模块化：各阶段可单独调用、单独测试，**每阶段产出中间产物**落盘，便于排查与复用；**暂不对外**提供「PDF→Markdown」独立 API 或 CLI。 |
| **技术栈** | Next.js/TypeScript，**全 Node** 实现；**文本翻译**走 OpenAI 兼容 API（`/v1/chat/completions`，改 model 即可）；**M2 OCR/多模态**走 Ollama 原生 `/api/chat`，请求中通过 **Base64** 传图（见 3.4）。 |

---

## 2. 整体流程图（参考外部方案整理）

```mermaid
flowchart TD
    A[输入: PDF 文档] --> B[预处理与智能分流]
    B --> C{文档类型判断}
    
    C -- 扫描件/图片型PDF --> D[GLM-OCR 核心解析]
    C -- 数字版PDF --> E[直接提取文本与图片]
    
    D --> F[内容重组与后处理]
    E --> F
    
    F --> G[输出: 带本地图片的 Markdown]
    
    G --> H{是否进入翻译}
    H -- 是 --> I[解析 Markdown]
    I --> J[剥离纯文本送翻译]
    J --> K[译文与图片/格式重组]
    K --> L[输出: 带图的译文 Markdown]
    H -- 否 --> M[仅使用 Markdown 产物]
```

- **应用内边界**：从「输入 PDF」到「输出 带本地图片的 Markdown」为一条管线，各阶段有中间产物；不对外暴露独立接口。
- **翻译集成**：翻译应用消费上述 Markdown（解析 → 剥离文本 → 翻译 → 重组），见第 5 节。

---

## 3. 模块划分与接口（模块化）

### 3.1 模块总览

| 模块 | 职责 | 输入 | 输出 | 可单独测 |
|------|------|------|------|------------|
| **M1. 预处理与分流** | 统一 PDF 处理、按页判断「数字文本 vs 需 OCR」 | PDF 文件路径 | 每页类型 + 数字文本/页面图像 | ✅ 可单独测 |
| **M2. 内容解析（核心）** | 对需 OCR 的页调用 GLM-OCR；文字/表格/公式/版面/图片分离 | 页面图像或 PDF 页 | 结构化内容（文本块 + 图块 + 表格等） | ✅ 可单独测 |
| **M3. 后处理与 Markdown 生成** | 清洗文本、图片落盘、生成标准 Markdown | 结构化内容 + 图片二进制/路径 | Markdown 字符串 + images 目录 | ✅ 管线出口 |
| **M4. 翻译用 Markdown 解析** | 将 MD 拆成「可翻译片段」与「占位符」 | Markdown 字符串 | 片段列表（含类型：段落/标题/图片引用/表格等） | ✅ 可单独测 |
| **M5. 译文重组** | 翻译结果回填到片段，还原为完整 Markdown | 片段列表 + 译文 | 带图译文 Markdown | ✅ 可单独测 |

- **M1 + M2 + M3** 组成「**PDF → 带图 Markdown**」管线，**不依赖 M4/M5**；M4/M5 为翻译应用所用，可与现有 `lib/markdown`、`lib/translation` 对接。

### 3.2 每阶段中间产物（落盘）

各阶段输出落盘到任务目录，便于排查、重跑与观测；路径为建议值，可按实现调整。

| 阶段 | 中间产物 | 建议落盘路径/格式 |
|------|----------|--------------------|
| **M1 预处理与分流** | 每页类型 + 数字文本/页面图像 | `{taskDir}/stage1-pages.json`（每页：type、text?、imagePath?）；需 OCR 的页图可存 `{taskDir}/pages/page-{n}.png` |
| **M2 内容解析** | 结构化内容（文本块 + 图块 + 表格等） | `{taskDir}/stage2-ocr.json`（统一 JSON，如 `{ blocks: [{ type, content, bbox? }] }`）；若含 Base64 图可单独落盘后改引用 |
| **M3 后处理** | 最终带图 Markdown + 图片目录 | `{taskDir}/stage3-markdown.md` + `{taskDir}/images/*` |
| **M4 翻译解析** | 可翻译片段列表 | 内存或可选 `{taskDir}/stage4-segments.json`（调试用） |
| **M5 译文重组** | 带图译文 Markdown | 与现有输出一致（如 `{taskDir}/output/` 或 ZIP） |

### 3.3 技术选型与实现方式（Node）

| 模块 | 实现 | 说明 |
|------|------|------|
| **M1 预处理** | **Node** | 现有 `pdf-lib` / `unpdf` / `pdfjs-dist` 取文本；`PDFRenderer` 渲染页为图；分流阈值待定（见 7. 待澄清）。 |
| **M2 内容解析** | **Node + Ollama** | Ollama 原生多模态 API（见 3.4.2）：`/api/chat`，在 message 中通过 **Base64** 传图；使用支持图像的多模态 model；输出统一 JSON 供 M3 消费。 |
| **M3 后处理** | **Node** | `src/lib/pdf-to-markdown/` 或 `src/lib/ocr-pipeline/`；图片落盘复用现有 `storage/temp`、`ExtractedImage` 形态。 |
| **M4 翻译用解析** | **Node** | `lib/markdown/segmenter.ts`（或类似），输出 `Segment[]`；表格单元格级翻译可后续迭代。 |
| **M5 译文重组** | **Node** | 现有 `lib/markdown` / `lib/output` 扩展；M4 片段 + 译文 → 最终 MD。 |

### 3.4 模型调用约定

#### 3.4.1 文本翻译（OpenAI 兼容 API）

翻译阶段（M4/M5）使用 **OpenAI 兼容** 接口，仅改 **baseURL** 与 **model** 即可。

- **端点**：`http://localhost:11434/v1/chat/completions`（Ollama 本地）。
- **请求体示例**：

```bash
curl http://localhost:11434/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "qwen3:4b",
    "messages": [
      { "role": "system", "content": "你是一个翻译助手。" },
      { "role": "user", "content": "将以下句子翻译成中文：..." }
    ],
    "stream": false,
    "max_tokens": 500
  }'
```

- **配置**：应用内配置「文本翻译 model」名称即可。

#### 3.4.2 M2 OCR / 多模态（Ollama 原生 `/api/chat` + Base64）

M2 内容解析使用 **Ollama 原生多模态接口**：必须使用**支持图像的多模态模型**，图片通过 **Base64 编码** 在请求中传递。

- **端点**：`http://localhost:11434/api/chat`（注意是 `/api/chat`，非 `/v1/chat/completions`）。
- **请求体要点**：
  - `model`：多模态模型名（如 `llama3.2-vision`、`qwen2.5-vl`、`moondream` 等，需先 `ollama pull <模型名>`）。
  - `messages`：数组中一条 user 消息可包含 `content`（文本提示）和 **`images`**（Base64 字符串数组）。
  - `stream`: 建议 `false` 便于解析完整结果；响应中正文在 `message.content`。
- **cURL 示例**：

```bash
curl http://localhost:11434/api/chat \
  -H "Content-Type: application/json" \
  -d '{
    "model": "<多模态模型名>",
    "messages": [
      {
        "role": "user",
        "content": "将本页内容识别为 Markdown，保留表格与公式结构。",
        "images": ["<base64-encoded image data>"]
      }
    ],
    "stream": false
  }'
```

- **图片准备**：页面渲染图（如 M1 输出的 `pages/page-{n}.png`）在 Node 中读入并转为 Base64（如 `Buffer.from(imageBytes).toString('base64')`），填入 `messages[].images`。
- **配置**：应用内单独配置「OCR/多模态 model」名称；与文本翻译 model 可不同。
- **注意**：纯文本模型无法处理图片；返回格式为 Ollama 原生（如 `response.message.content`），M2 需按此解析并转换为统一 JSON 供 M3 使用。

### 3.5 Node vs Python：效果与成本

- **效果**：同模型（同一 Ollama 文本/多模态模型）下，**效果由模型主导**；Node 与 Python 的差异主要在 PDF/图像预处理生态（如 PyMuPDF、pdfplumber）。用 Node + 现有 pdfjs/渲染器 完全可行，**用模型能力即可填平**与 Python 方案在解析质量上的细微差异。
- **成本**：调用次数与模型相同，**成本一致**（同一 Ollama、同一 API）；无额外服务时 Node 单栈维护成本更低。
- **结论**：**选定 Node**，保持单栈；不引入 Python 微服务。

---

## 4. 关键实现要点（与参考方案对应）

### 4.1 智能预处理分流（对应 M1）

- **逻辑**：逐页尝试提取数字文本；若 `text.strip()` 不足则视该页为「需 OCR」，将页面渲染为图像送入 M2。
- **与现有代码**：可复用 `PDFRenderer` 渲染单页为图；数字文本提取可复用 `extractTextWithPdfjs`（unpdf）或 pdf-lib。需**明确「数字文本充足」的阈值**（例如字符数或比例），便于分流一致。

### 4.2 调用多模态/OCR（对应 M2）

- **Ollama 多模态**：按页将 M1 输出的页面图像转为 **Base64**，调用 `POST http://localhost:11434/api/chat`，在 `messages` 中使用 `content`（如「将本页内容识别为 Markdown，保留表格与公式结构」）+ **`images`**（Base64 字符串数组）；使用配置的「OCR/多模态 model」名（见 3.4.2）。
- **输出**：从响应 `message.content` 解析模型输出，并转换为 M2 的**统一输出结构**（例如 JSON：`{ blocks: [{ type: 'text'|'image'|'table', content, bbox? }] }`），以便 M3 不依赖具体模型，**保证模块化**。

### 4.3 后处理与 Markdown 生成（对应 M3）

- **图片**：M2 输出的图块（或 Base64）→ 写入任务目录下 `images/`，得到 `filename`、`path`；在 Markdown 中写入 `![描述](./images/xxx.png)`。
- **顺序与占位**：按 M2 返回的 block 顺序生成 MD；若某 block 为图片，则插入上述引用。**不翻译时**，此处即为最终 MD；**翻译时**，M4 会把这些引用当作「非翻译片段」保留。

### 4.4 翻译时的格式处理（对应 M4 + M5）

- **思路**：将 Markdown 按**最小语义单元**拆分（段落、列表项、表格单元格、图片引用、标题等），得到 `Segment[]`；仅对 `type === 'text'` 的 segment 调用翻译 API，其余保留原样或占位符。
- **回填**：用翻译结果按顺序替换对应 text 片段，再按原结构拼成完整 Markdown（M5）。现有 `lib/markdown/processor.ts` 中已有「下载图片 + 替换链接」的逻辑，可扩展为「解析 → 分段 → 只翻文本 → 重组」。

---

## 5. 与现有 AI MT Translator 的集成方式

- **入口**：  
  - **方案 A**：用户上传 PDF 后，先走「PDF → Markdown」管线（各阶段中间产物落盘），得到 `{ markdown, imagesDir }`，再将该 Markdown 作为「Markdown 翻译」任务的输入，走现有 `MarkdownTranslationEngine`。  
  - **方案 B**：新增「PDF（GLM-OCR）翻译」模式：内部先执行 PDF→Markdown，再对生成的 MD 做翻译，对外仍是一个任务、一条进度。
- **复用**：  
  - 翻译引擎：现有 `lib/translation`（chunker、orchestrator、文本模型）只消费「纯文本」或「已拆分的片段」；模型层统一走 OpenAI 兼容 API，仅改 model 名。  
  - 输出：最终仍通过现有 `lib/output/generator.ts` 生成多格式与 ZIP；仅「上游」从「PDF 直接解析」改为「PDF→MD→解析 MD」。
- **不对外暴露**：不提供独立的「PDF→Markdown」API 或 CLI；仅应用内调用，满足「只转 Markdown」时在应用内走管线即可。

---

## 6. 应用内接口约定

### 6.1 「PDF → 带图 Markdown」管线（M1+M2+M3）

- **输入**：`{ pdfPath: string, taskId?: string }`（及可选配置：如语言、是否包含表格识别等）。
- **输出**：`{ markdown: string, images: { filename, path, pageNumber? }[], metadata?: { totalPages, sourceType } }`；各阶段中间产物按 3.2 落盘。

### 6.2 翻译用 Markdown 解析（M4）

- **输入**：`markdown: string`。
- **输出**：`Segment[]`，每项至少 `{ type, content, placeholderId? }`，便于 M5 回填。

### 6.3 译文重组（M5）

- **输入**：`Segment[]` + `translatedTexts: string[]`（与 text 类型 segment 一一对应）。
- **输出**：`markdown: string`（带图、带格式的译文 Markdown）。

---

## 7. 待澄清项

1. **分流阈值**：数字文本「充足」的判定（字符数/比例/启发式），影响 M1 分流稳定性；可先定简单规则，后续迭代。
2. **M2 输出 JSON**：统一 schema（如 `blocks: [{ type, content, bbox? }]`）、表格/公式是否显式类型，可与实现时一并定稿；表格单元格级翻译标为后续迭代。
3. **缓存**：同一 PDF/页哈希缓存 M2 结果（可选子模块），后续按需加。

**已定**：M2 OCR 使用 Ollama 原生 `POST /api/chat` + `messages[].images: [Base64]`；文本翻译使用 OpenAI 兼容 `POST /v1/chat/completions`；两阶段分别配置「OCR model」与「翻译 model」名称。

---

## 8. 文档状态与下一步

- **状态**：已按「应用内模块化 + 每阶段中间产物 + 文本 OpenAI API / OCR Ollama /api/chat+Base64 + Node」定稿主要结论；待澄清项见第 7 节。
- **建议下一步**：  
  1. 实现 M1 预处理与分流，并落盘 stage1 产物。  
  2. 定义 M2 输出 JSON schema，实现 M2 调用（`/api/chat` + Base64 传图）与 stage2 落盘。  
  3. 实现 M3 后处理与 stage3 Markdown + images；再对接 M4/M5 与现有翻译管线。

---

*文档版本：定稿（应用内模块化 + 中间产物 + 文本 OpenAI API / OCR Ollama /api/chat+Base64 + Node）*
