# 图片翻译功能使用指南

## 功能概述

图片翻译功能使用豆包（Doubao）图生图 API，可以在翻译 Markdown 文件时自动翻译图片中的文字内容，同时保持图片的原始风格、布局和视觉效果。

## 使用步骤

### 方式一：通过 .env 文件配置（推荐）

在项目根目录的 `.env` 文件中添加以下配置：

```bash
# 图片翻译配置（可选，仅用于 Markdown 模式）
IMAGE_TRANSLATION_API_KEY=your_api_key_here
IMAGE_TRANSLATION_ENDPOINT=https://ark.cn-beijing.volces.com/api/v3/images/generations
IMAGE_TRANSLATION_MODEL=doubao-seedream-4-5-251128
IMAGE_TRANSLATION_SIZE=2K
IMAGE_TRANSLATION_ENABLED=true
```

**优点**：
- 更安全，API Key 不会暴露在前端
- 所有任务共享配置，无需每次输入
- 适合生产环境部署

**配置说明**：
- `IMAGE_TRANSLATION_API_KEY`：豆包 API Key（必填）
- `IMAGE_TRANSLATION_ENDPOINT`：API 端点（可选，有默认值）
- `IMAGE_TRANSLATION_MODEL`：模型名称（可选，默认 doubao-seedream-4-5-251128）
- `IMAGE_TRANSLATION_SIZE`：图片尺寸，可选 1K/2K/4K（可选，默认 2K）
- `IMAGE_TRANSLATION_ENABLED`：是否默认启用（可选，默认 false）

配置完成后，重启服务器：
```bash
pnpm dev  # 开发环境
# 或
docker-compose restart  # Docker 环境
```

### 方式二：通过 UI 界面配置

如果不想在 .env 中配置，也可以在使用时通过界面配置：

1. **展开高级设置**：点击"高级设置 (模型与性能)"
2. **启用图片翻译**：找到"图片翻译"开关，开启功能
3. **输入 API Key**：粘贴你的豆包 API Key
4. **配置选项**（可选）：
   - **模型名称**：默认 `doubao-seedream-4-5-251128`
   - **图片尺寸**：可选 1K/2K/4K，建议 2K
   - **额外提示词**：补充翻译要求，如"保持图表清晰度"

**注意**：UI 配置会覆盖 .env 配置（如果同时存在）。

### 获取豆包 API Key

1. 访问 [火山引擎 ARK 平台](https://console.volcengine.com/ark)
2. 注册/登录账号
3. 创建 API Key
4. 复制 API Key 备用

### 执行翻译

1. 上传 Markdown 文件（需包含远程图片链接）
2. 配置翻译参数（源语言、目标语言等）
3. 点击"开始翻译"
4. 系统会：
   - 下载远程图片到本地
   - 翻译图片中的文字内容
   - 替换 Markdown 中的图片链接为翻译后的图片
   - 生成完整的翻译结果

## 工作流程

```
Markdown 文件上传
    ↓
提取图片链接
    ↓
下载远程图片
    ↓
[如果启用] 图片翻译
    ├─ 读取本地图片
    ├─ 调用豆包 API 生成翻译后的图片
    └─ 保存翻译后的图片
    ↓
翻译文本内容
    ↓
生成最终结果（使用翻译后的图片）
```

## API 调用示例

系统会自动构建如下格式的请求：

```bash
curl -X POST https://ark.cn-beijing.volces.com/api/v3/images/generations \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -d '{
    "model": "doubao-seedream-4-5-251128",
    "prompt": "请将图片中的英文文字翻译成简体中文，保持图片的原始风格、布局和视觉效果不变。",
    "image": "data:image/jpeg;base64,/9j/4AAQSkZJRg...",
    "sequential_image_generation": "disabled",
    "response_format": "url",
    "size": "2K",
    "stream": false,
    "watermark": true
  }'
```

## 提示词生成规则

系统会根据你的翻译配置自动生成图片翻译提示词：

- **基础提示词**：`请将图片中的{源语言}文字翻译成{目标语言}，保持图片的原始风格、布局和视觉效果不变。`
- **附加提示词**：如果配置了"额外提示词"，会追加到基础提示词后

示例：
- 英译中：`请将图片中的英文文字翻译成简体中文，保持图片的原始风格、布局和视觉效果不变。`
- 中译英：`请将图片中的简体中文文字翻译成英文，保持图片的原始风格、布局和视觉效果不变。`

## 注意事项

### 功能限制

1. **仅支持 Markdown 模式**：图片翻译功能仅在上传 Markdown 文件时可用
2. **需要远程图片**：图片必须是 `http://` 或 `https://` 开头的远程链接
3. **API 配额**：注意豆包 API 的使用配额和费用
4. **处理速度**：每张图片翻译需要 1-3 秒，多张图片会依次处理

### 性能优化

1. **请求间隔**：为避免 API 限流，每张图片翻译后会自动等待 1 秒
2. **错误处理**：如果某张图片翻译失败，会继续处理其他图片，不影响整体流程
3. **日志监控**：实时日志会显示每张图片的下载和翻译进度

### 成本考虑

- 图片翻译会产生额外的 API 调用费用
- 建议先用少量图片测试效果
- 可以先禁用图片翻译，只翻译文本内容

## 实时日志示例

启用图片翻译后，你会看到如下日志：

```
[INFO] 开始下载 3 张远程图片...
[INFO] 图片下载成功: image_0.jpg
[INFO] 图片下载成功: image_1.png
[INFO] 图片下载成功: image_2.jpg
[INFO] 图片下载完成: 3/3 张成功
[INFO] 开始翻译图片...
[INFO] 翻译图片 (1/3): image_0.jpg
[INFO] 图片翻译成功: image_0.jpg
[INFO] 翻译图片 (2/3): image_1.png
[INFO] 图片翻译成功: image_1.png
[INFO] 翻译图片 (3/3): image_2.jpg
[INFO] 图片翻译成功: image_2.jpg
[INFO] 图片翻译完成: 3/3 张成功
```

## 输出结果

翻译完成后，输出目录结构：

```
output/{taskId}/
  ├── images/
  │   ├── image_0.jpg              # 原始图片
  │   ├── image_0_translated.jpg   # 翻译后的图片
  │   ├── image_1.png
  │   ├── image_1_translated.png
  │   └── ...
  ├── translation.md               # 翻译后的 Markdown（使用翻译后的图片）
  ├── translation.html
  └── result.zip                   # 打包所有文件
```

## 故障排查

### 图片翻译失败

**可能原因**：
1. API Key 无效或过期
2. 网络连接问题
3. 图片格式不支持
4. API 配额用尽

**解决方法**：
1. 检查 API Key 是否正确
2. 查看实时日志中的错误信息
3. 尝试禁用图片翻译，先完成文本翻译

### 部分图片翻译失败

**情况说明**：
- 这是正常的，系统会继续处理其他图片
- 失败的图片会使用原始版本
- 查看日志了解失败原因

### 翻译效果不理想

**优化建议**：
1. 调整"额外提示词"，补充具体要求
2. 尝试不同的图片尺寸
3. 检查原图质量是否清晰

## 技术实现

### 核心文件

- **图片翻译服务**：`src/lib/image/translator.ts`
- **Markdown 处理器**：`src/lib/markdown/processor.ts`
- **翻译引擎**：`src/lib/markdown/engine.ts`
- **配置界面**：`src/components/TranslationConfig.tsx`

### API 集成

```typescript
import { ImageTranslator } from "@/lib/image/translator";

const translator = new ImageTranslator({
  apiKey: "YOUR_API_KEY",
  model: "doubao-seedream-4-5-251128",
  size: "2K",
  enabled: true,
});

const result = await translator.translateImage({
  imagePath: "./images/original.jpg",
  prompt: "请将图片中的英文翻译成中文...",
  config: translatorConfig,
});
```

## 后续优化

可能的功能增强：

1. **批量并发翻译**：支持多张图片同时处理
2. **更多模型**：支持其他图生图 API
3. **翻译预览**：在翻译前预览效果
4. **智能跳过**：自动检测无文字的图片
5. **缓存机制**：避免重复翻译相同图片
