# AI MT Translator

> **基于大语言模型的文档翻译引擎** — 上传 PDF / Markdown，选择语言与模型，获得格式完整的多语言译文。

![TypeScript](https://img.shields.io/badge/TypeScript-Full_Stack-3178C6?logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-App_Router-000?logo=next.js)
![LLM](https://img.shields.io/badge/LLM-OpenAI_Compatible-412991?logo=openai)
![Docker](https://img.shields.io/badge/Deploy-Docker-2496ED?logo=docker&logoColor=white)
![License](https://img.shields.io/badge/License-ISC-green)

---

## 这是什么

技术文档、产品手册、说明书的翻译一直是痛点：人工翻译贵、通用工具翻不好表格和公式、格式总是乱。

**AI MT Translator** 是一个**全前端技术栈的文档翻译 Web 应用**——上传 PDF 或 Markdown，配置大模型，即可获得结构完整、格式保留的高质量译文（Markdown / HTML / 纯文本 / ZIP）。支持领域上下文（专业术语）、图片内文字翻译、实时进度展示，开箱即用。

**适用场景**：

- 研发 / 产品 / 文档团队的自助翻译
- 多语言文档批量生产
- 用同一套模型配置统一处理 PDF 与 Markdown

---

## 截图预览

**模型配置与图片翻译设置**

![模型配置与图片翻译](docs/images/screenshot-config.png)

**翻译进度与实时日志**

![翻译进度与实时日志](docs/images/screenshot-translating.png)

---

## 核心特性与状态

| 状态 | 特性 | 说明 |
|:----:|------|------|
| ✅ | **PDF 文档翻译** | 混合解析策略（快速/精确/自动），复杂度分析与智能推荐，支持表格、图像、多栏 |
| ✅ | **Markdown 文档翻译** | 上传 `.md` 文件，自动下载远程图片，保留标题/代码块/图片结构 |
| ✅ | **图片内文字翻译** | 豆包 Seed 等 API，三种模式：不翻译 / 手动选图 / 自动检测含字图 |
| ✅ | **多格式输出** | Markdown、HTML、纯文本、ZIP 打包下载 |
| ✅ | **实时进度** | SSE 流式推送翻译进度与状态 |
| ✅ | **多模型/多厂商** | OpenAI、智谱、火山引擎、阿里云百炼…任意 OpenAI 兼容 API 可配 |
| ✅ | **领域上下文** | 预设 + 自定义领域术语，提升专业翻译一致性 |
| ✅ | **Docker 部署** | Dockerfile + docker-compose，一键容器化 |
| ✅ | **UI/UX** | 模型卡片配置、响应式布局、API Key 安全输入、进度可视化 |
| 🚧 | **PDF→Markdown（多模态 OCR）** | 基于 Ollama 多模态模型，将扫描件/图片型 PDF 经 OCR 转为带图 Markdown 再翻译；应用内模块化，每阶段有中间产物（[方案文档](docs/specs/features/PDF_TO_MARKDOWN_GLM_OCR.md)） |
| 📋 | **本地 Ollama 集成** | 文本翻译走 OpenAI 兼容 API，OCR/多模态走 Ollama 原生 `/api/chat` + Base64 传图 |

> ✅ 已完成 &nbsp; 🚧 方案已定/开发中 &nbsp; 📋 规划中

---

## 技术路线

```
全前端技术栈 · 单应用交付 · 无独立后端服务
```

- **架构**：Next.js App Router 同时承担页面渲染与 API 路由，TypeScript 端到端，前后端一体，单进程部署即可运行。
- **模型层**：OpenAI 兼容 API 统一接入，翻译/视觉/图翻译模型均可通过环境变量切换厂商与模型名；未来通过 Ollama 接入本地多模态模型。
- **文档解析**：PDF → pdf-lib / pdfjs-dist / unpdf 提取文本与图像；Markdown → 解析结构、下载远程图片、可选图内文字翻译。
- **输出**：统一生成 Markdown / HTML / 纯文本，支持 ZIP 打包；图片以本地路径引用保留。
- **部署**：本地 `npm run dev` 或 Docker Compose，环境变量驱动，无状态。

**为什么选全前端技术栈？** 无独立后端服务、无 Python 依赖，所有逻辑在 Next.js 应用内闭环，降低运维成本，便于前端团队二次开发与集成。

---

## 技术栈

| 层级 | 选型 |
|------|------|
| **框架** | Next.js 16（App Router），前后端一体 |
| **语言** | TypeScript，端到端类型安全 |
| **UI** | Tailwind CSS 4 + shadcn/ui |
| **状态** | Zustand |
| **PDF 处理** | pdf-lib · pdfjs-dist · unpdf |
| **翻译编排** | OpenAI 兼容 API · @openai/agents SDK |
| **测试** | Jest · React Testing Library |
| **部署** | Docker · Docker Compose |

---

## 快速开始

### 环境要求

- **Node.js 18+**
- npm / yarn / pnpm 任选

### 三步启动

```bash
git clone <repository-url>
cd AI_MT_TRANSLATOR
npm install
npm run dev
```

浏览器访问 **http://localhost:3000**。

仓库内已包含默认 `.env`（示例配置），克隆后直接可跑。要真正调用翻译 API 时，在 `.env.local` 或 `.env.development` 中填入你的 API 密钥即可（均已 git 忽略，会覆盖默认 `.env`）。

### Docker

```bash
docker-compose up -d
curl http://localhost:3000/api/health   # 健康检查
```

---

## 环境变量

| 约定 | 说明 |
|------|------|
| **`.env`** | 默认示例配置，提交到仓库，克隆即可跑 |
| **`.env.local`** / **`.env.development`** | 本地真实密钥，已 git 忽略，Next.js 优先加载 |

核心变量：`TRANSLATION_BASE_URL` / `TRANSLATION_API_KEY` / `TRANSLATION_MODEL`，以及 `VISION_*`、可选 `IMAGE_TRANSLATION_*`。

详见 [环境配置指南](docs/guides/ENV_GUIDE.md) · [提供商配置](docs/guides/PROVIDER_CONFIG.md)。

---

## 项目结构

```
├── docs/                    # 项目文档（见 docs/README.md）
│   ├── guides/              # 使用与配置指南
│   ├── specs/               # 需求、设计、任务、技术方案
│   └── troubleshooting/     # 故障排除与性能优化
├── src/
│   ├── app/                 # Next.js App Router · 页面 · API 路由
│   ├── components/          # React 组件（UI 与业务）
│   ├── lib/                 # 核心逻辑
│   │   ├── pdf/             #   PDF 验证、分析、解析、渲染
│   │   ├── markdown/        #   Markdown 处理与翻译引擎
│   │   ├── translation/     #   分块、编排、重试
│   │   ├── image/           #   图片文字检测与翻译
│   │   ├── config/          #   环境与模型配置
│   │   └── output/          #   多格式输出生成
│   ├── store/               # Zustand 状态
│   └── types/               # TypeScript 类型定义
├── .env                     # 默认示例（提交）
├── Dockerfile
└── docker-compose.yml
```

---

## 开发

```bash
npm run dev          # 开发模式（Turbopack，默认）
npm run dev:webpack  # 开发模式（Webpack，遇 PDF.js worker 问题时可用）
npm test             # 运行测试
npm run build        # 生产构建
npm start            # 生产运行
```

---

## 文档

完整文档索引见 **[文档中心](docs/README.md)**：

- [变更日志](CHANGELOG.md) — 版本更新与功能变更记录
- [上下文总结](docs/CONTEXT_SUMMARY.md) — 项目全貌与最新状态
- [需求文档](docs/specs/requirements.md) · [设计文档](docs/specs/design.md) · [任务清单](docs/specs/tasks.md)
- [PDF→Markdown 技术方案](docs/specs/features/PDF_TO_MARKDOWN_GLM_OCR.md) — 多模态 OCR 管线（🚧 开发中）
- [故障排除](docs/troubleshooting/TROUBLESHOOTING.md)

---

## 许可证

[ISC](LICENSE)
