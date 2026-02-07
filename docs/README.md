# AI MT Translator 文档中心

**完整文档列表与分类见仓库根目录 [DOCS_INDEX.md](../DOCS_INDEX.md)。** 本页为 docs 目录内导航与按场景的快速入口。

## 📚 文档结构

### 规格与设计
- [需求文档](./specs/requirements.md) - 功能需求与验收标准
- [设计文档](./specs/design.md) - 系统架构与技术设计
- [任务清单](./specs/tasks.md) - 开发任务追踪
- [PDF→Markdown（GLM-OCR）方案](./specs/PDF_TO_MARKDOWN_GLM_OCR.md) - 多模态/OCR 管线方案
- [产品需求文档（PRD）](./design/AI_MT_TRANSLATOR_PRD.md) - 初始 PRD
- [技术设计文档](./design/AI_MT_TRANSLATOR_TECH_DESIGN.md) - 初始技术设计

### 使用与配置
- [配置指南](./guides/CONFIG_GUIDE.md) - 模型与翻译配置
- [环境配置](./guides/ENV_GUIDE.md) - 开发/生产环境与 .env
- [提供商配置](./guides/PROVIDER_CONFIG.md) - 各模型提供商示例
- [图片翻译指南](./guides/IMAGE_TRANSLATION_GUIDE.md) - 图片内文字翻译
- [Markdown 支持](./guides/MARKDOWN_SUPPORT.md) - Markdown 翻译说明

### 故障排除与测试
- [故障排除指南](./troubleshooting/TROUBLESHOOTING.md) - 常见问题
- [性能优化](./troubleshooting/PERFORMANCE_OPTIMIZATION.md) - 性能优化记录
- [测试状态](./testing/TEST_STATUS.md) - 测试覆盖率与已知问题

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
