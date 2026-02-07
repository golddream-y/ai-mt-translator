# MinerU Markdown 支持说明

## 功能概述

系统现已支持上传 MinerU 解析后的 Markdown 文件进行翻译。

## 特性

### 1. 自动下载远程图片

- 识别 Markdown 中的远程图片链接 (http/https)
- 自动下载到本地 `images/` 目录
- 替换为本地相对路径

### 2. 保留文档结构

- 保留标题层级
- 保留代码块（不翻译）
- 保留图片位置

### 3. 智能文本分块

- 按段落提取可翻译内容
- 自动跳过代码块和图片
- 支持配置分块大小和重叠

## 使用方法

### 步骤 1: 准备 Markdown 文件

使用 MinerU 解析 PDF：

```bash
mineru -p input.pdf -o output_dir
```

这会生成包含远程图片链接的 Markdown 文件。

### 步骤 2: 上传文件

在系统中上传 `.md` 文件，系统会：

1. 分析 Markdown 结构
2. 统计图片数量
3. 估算页数
4. 检测语言

### 步骤 3: 配置翻译参数

选择：
- 源语言
- 目标语言
- 领域上下文
- 并发数和速率

### 步骤 4: 开始翻译

系统会：

1. 下载所有远程图片到本地
2. 提取可翻译文本段落
3. 并发翻译
4. 重建 Markdown（包含本地图片引用）

## 输出文件

翻译完成后，在输出目录会看到：

```
output/
├── translation.md          # 翻译后的 Markdown
└── images/                 # 下载的图片
    ├── image_0.jpg
    ├── image_1.png
    └── ...
```

## 图片处理示例

### 输入 (MinerU 生成)

```markdown
![diagram](https://cdn-mineru.openxlab.org.cn/result/2026-02-03/xxx.jpg)
```

### 输出 (翻译后)

```markdown
![diagram](./images/xxx_0.jpg)
```

## 技术实现

### 核心模块

1. **MarkdownProcessor** (`src/lib/markdown/processor.ts`)
   - 解析图片链接
   - 下载远程图片
   - 替换为本地路径

2. **MarkdownTranslationEngine** (`src/lib/markdown/engine.ts`)
   - 提取可翻译段落
   - 调用翻译服务
   - 重建 Markdown 结构

3. **API 端点**
   - `POST /api/analyze` - 支持 .md 文件分析
   - `POST /api/translate` - 支持 Markdown 翻译

### 代码示例

```typescript
// 处理 Markdown
const processor = new MarkdownProcessor();
const processed = await processor.process(
  'input.md',
  'output_dir'
);

// 翻译
const engine = new MarkdownTranslationEngine();
const result = await engine.translate(
  'input.md',
  'output_dir',
  config,
  onProgress
);
```

## 注意事项

1. **图片下载失败**
   - 如果某些图片无法下载，会记录在日志中
   - 翻译会继续进行
   - 失败的图片链接保持原样

2. **性能优化**
   - 图片并发下载
   - 30秒超时机制
   - 支持断点续传

3. **格式限制**
   - 仅处理 `![alt](url)` 格式的图片
   - HTML `<img>` 标签不会被处理
   - 代码块中的图片语法会被忽略

## 下一步计划

- [ ] 直接集成 MinerU CLI
- [ ] 支持批量处理
- [ ] 图片压缩优化
- [ ] 增量翻译（仅翻译修改部分）
