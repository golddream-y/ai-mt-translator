# AI MT Translator 文档中心

本页为项目文档的完整索引与导航中心。

## 📚 完整文档索引

### 一、项目概览

| 文档 | 说明 |
|------|------|
| [上下文总结](./CONTEXT_SUMMARY.md) | 项目现状、已实现功能、技术架构、配置与待办 |
| [待实现特性清单](./TODO.md) | 未完成的主要特性清单（功能级别） |
| [变更日志](../CHANGELOG.md) | 版本更新与功能变更记录 |

### 二、使用与配置

| 文档 | 说明 |
|------|------|
| [配置指南](./guides/CONFIG_GUIDE.md) | 模型与翻译相关配置说明 |
| [环境配置](./guides/ENV_GUIDE.md) | 开发/生产环境、.env 与 .env.local 使用 |
| [提供商配置](./guides/PROVIDER_CONFIG.md) | OpenAI、火山引擎、阿里云百炼等接入示例 |
| [图片翻译指南](./guides/IMAGE_TRANSLATION_GUIDE.md) | 图片内文字翻译（豆包 Seed）使用方式 |
| [Markdown 支持](./guides/MARKDOWN_SUPPORT.md) | Markdown 文件翻译与图片处理说明 |

### 三、规格与设计

| 文档 | 说明 |
|------|------|
| [需求文档](./specs/requirements.md) | 功能需求与验收标准 |
| [设计文档](./specs/design.md) | 系统架构、数据流、核心模块 |
| [任务清单](./specs/tasks.md) | 开发任务与进度 |
| [功能特性方案](./specs/features/) | 新功能特性的技术方案 |
| &nbsp;&nbsp;└─ [PDF→Markdown（GLM-OCR）方案](./specs/features/PDF_TO_MARKDOWN_GLM_OCR.md) | PDF 经多模态/OCR 转 Markdown 再翻译的技术方案（应用内模块化） |
| [翻译优化方案](./specs/optimization/) | 翻译产物优化相关技术方案 |
| &nbsp;&nbsp;├─ [产物优化说明](./specs/optimization/TRANSLATION_OUTPUT_OPTIMIZATION.md) | Chunk 流程处理、自动领域摘要、界面改进 |
| &nbsp;&nbsp;└─ [术语一致性方案](./specs/optimization/TERMINOLOGY_CONSISTENCY.md) | 术语表提取与一致性保证 |
| [产品需求文档（PRD）](./design/AI_MT_TRANSLATOR_PRD.md) | 初始产品需求 |
| [技术设计文档](./design/AI_MT_TRANSLATOR_TECH_DESIGN.md) | 初始技术设计 |

### 四、开发与测试

| 文档 | 说明 |
|------|------|
| [测试状态](./testing/TEST_STATUS.md) | 测试覆盖率与已知问题 |

### 五、故障排除

| 文档 | 说明 |
|------|------|
| [故障排除指南](./troubleshooting/TROUBLESHOOTING.md) | 常见问题与解决方案 |
| [性能优化](./troubleshooting/PERFORMANCE_OPTIMIZATION.md) | 性能优化记录与建议 |

---

**查找建议**：先看 [上下文总结](./CONTEXT_SUMMARY.md) 了解项目全貌，再按上表进入对应分类。

## 🎯 快速导航

### 我想...

#### 开始使用
1. 查看[项目 README](../README.md) 了解基本信息
2. 阅读[配置指南](./guides/CONFIG_GUIDE.md) 配置模型
3. 参考[环境配置](./guides/ENV_GUIDE.md) 设置开发/生产环境

#### 配置特定提供商
- [OpenAI](./guides/PROVIDER_CONFIG.md#1-openai默认)
- [火山引擎](./guides/PROVIDER_CONFIG.md#2-火山引擎volcano-engine)
- [阿里云百炼](./guides/PROVIDER_CONFIG.md#3-阿里云百炼alibaba-cloud)

#### 使用高级功能
- [翻译 Markdown 文件](./guides/MARKDOWN_SUPPORT.md)
- [翻译图片中的文字](./guides/IMAGE_TRANSLATION_GUIDE.md)

#### 解决问题
- [PDF.js Worker 问题](./troubleshooting/TROUBLESHOOTING.md#pdfjs-worker-问题)
- [性能问题](./troubleshooting/PERFORMANCE_OPTIMIZATION.md)
- [测试失败](./testing/TEST_STATUS.md#已知问题)

#### 了解架构
- [系统架构](./specs/design.md#架构)
- [数据流程](./specs/design.md#数据流)
- [核心模块](./specs/design.md#核心模块)

## 📝 最近更新

### 2026-02-04
- ✨ 新增图片翻译卡片式 UI，统一模型展示
- 🎨 优化高级设置界面，提升用户体验
- 📦 整理项目文档结构，收敛根目录文档

### 2026-02-03
- ✨ 实现 Markdown 图片翻译功能（豆包 Seed API）
- ✨ 支持三种图片翻译模式：不翻译、手动选择、自动检测
- 🐛 修复图片翻译 UI 溢出和文字遮挡问题
- 📝 更新需求文档，新增 Req 23 (图片翻译) 和 Req 24 (Markdown 支持)

## 🔄 上下文总结

### 核心功能实现
1. ✅ PDF 文档翻译（混合解析策略）
2. ✅ Markdown 文档翻译（支持远程图片下载）
3. ✅ 图片翻译（豆包 Seed API，三种模式）
4. ✅ 实时进度反馈（SSE）
5. ✅ 多格式输出（Markdown/HTML/TXT/ZIP）
6. ✅ Docker 容器化部署

### UI/UX 优化
- 统一模型配置卡片式展示
- 优化高级设置布局和交互
- API Key 隐藏式输入，点击展开
- 图片翻译模式选择器
- 智能推荐功能

### 技术架构
- Next.js 14 App Router
- TypeScript 全栈
- Zustand 状态管理
- OpenAI 兼容 API
- pdf-lib + pdf-parse
- react-markdown

### 待优化项
- [ ] 完善集成测试（p-limit ES 模块问题）
- [ ] 优化属性测试超时问题
- [ ] 增加更多模型提供商示例
- [ ] 完善错误处理和用户提示

## 📧 联系与贡献

如有问题或建议，欢迎提交 Issue 或 Pull Request。
