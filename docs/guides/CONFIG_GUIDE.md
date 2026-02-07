# 模型配置指南

## 配置位置

模型配置通过**环境变量**进行设置，配置文件位置：

1. **本地开发**：项目根目录下的 `.env` 文件
2. **Docker 部署**：`docker-compose.yml` 中的 `environment` 部分或 `.env` 文件

## 快速开始

### 1. 创建配置文件

```bash
# 复制配置模板
cp .env.example .env

# 编辑配置文件
# 使用你喜欢的编辑器打开 .env 文件
```

### 2. 配置模型 API 密钥

编辑 `.env` 文件，填入你的 API 密钥：

```bash
# 翻译模型配置（必需）
TRANSLATION_BASE_URL=https://api.openai.com/v1
TRANSLATION_API_KEY=sk-your-api-key-here
TRANSLATION_MODEL=gpt-4

# 视觉模型配置（必需）
VISION_BASE_URL=https://api.openai.com/v1
VISION_API_KEY=sk-your-api-key-here
VISION_MODEL=gpt-4-vision-preview
```

## 支持的模型提供商

系统支持所有使用 **OpenAI 兼容 API 协议** 的提供商：

### 1. OpenAI（官方）

```bash
TRANSLATION_BASE_URL=https://api.openai.com/v1
TRANSLATION_API_KEY=sk-...
TRANSLATION_MODEL=gpt-4
# 或 gpt-4-turbo, gpt-3.5-turbo 等
```

### 2. 阿里云百炼

```bash
TRANSLATION_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
TRANSLATION_API_KEY=sk-...
TRANSLATION_MODEL=qwen-max
# 或 qwen-plus, qwen-turbo 等
```

### 3. 火山引擎

```bash
TRANSLATION_BASE_URL=https://ark.cn-beijing.volces.com/api/v3
TRANSLATION_API_KEY=your-api-key
TRANSLATION_MODEL=ep-20231201234567-xxxxx
```

### 4. 其他 OpenAI 兼容 API

任何支持 OpenAI 兼容 API 的服务都可以使用，只需配置对应的 `BASE_URL` 和 `API_KEY`。

## 配置说明

### 必需配置

#### 翻译模型配置

```bash
# API 基础 URL（必需）
TRANSLATION_BASE_URL=https://api.openai.com/v1

# API 密钥（必需）
TRANSLATION_API_KEY=your_api_key_here

# 模型名称（必需，默认：gpt-4）
TRANSLATION_MODEL=gpt-4
```

#### 视觉模型配置

```bash
# API 基础 URL（必需）
VISION_BASE_URL=https://api.openai.com/v1

# API 密钥（必需）
VISION_API_KEY=your_api_key_here

# 模型名称（必需，默认：gpt-4-vision-preview）
VISION_MODEL=gpt-4-vision-preview
```

**注意**：如果翻译模型和视觉模型使用相同的 API，可以设置相同的 `BASE_URL` 和 `API_KEY`。

### 可选配置

#### Agent 模型配置（可选）

如果希望使用独立的 Agent 模型，可以配置：

```bash
AGENT_BASE_URL=https://api.openai.com/v1
AGENT_API_KEY=your_agent_api_key
AGENT_MODEL=gpt-4
```

如果不配置，系统会默认使用翻译模型的配置。

### 其他配置

#### 默认设置

```bash
# 默认源语言（auto 表示自动检测）
DEFAULT_SOURCE_LANGUAGE=auto

# 默认目标语言
DEFAULT_TARGET_LANGUAGE=zh-CN

# 默认解析模式（auto/fast/precision）
DEFAULT_PARSE_MODE=auto

# 默认领域上下文
DEFAULT_DOMAIN_CONTEXT=通用
```

#### 分块参数

```bash
# 文本块最小大小（字符数，默认 2000）
CHUNK_MIN_SIZE=2000

# 文本块最大大小（字符数，默认 3000）
CHUNK_MAX_SIZE=3000

# 文本块重叠大小（字符数，默认 200）
CHUNK_OVERLAP=200
```

#### 并发参数

```bash
# 最大并发翻译任务数（默认 3）
MAX_CONCURRENT=3

# 速率限制（每秒请求数，默认 10）
RATE_LIMIT=10
```

#### 系统限制

```bash
# 最大文件大小（字节，默认 50MB）
MAX_FILE_SIZE=52428800

# 最大页数（默认 200）
MAX_PAGES=200

# 预览分析的页数（默认 5）
PREVIEW_PAGES=5
```

## 配置示例

### 示例 1：使用 OpenAI

```bash
TRANSLATION_BASE_URL=https://api.openai.com/v1
TRANSLATION_API_KEY=sk-proj-xxxxxxxxxxxxx
TRANSLATION_MODEL=gpt-4

VISION_BASE_URL=https://api.openai.com/v1
VISION_API_KEY=sk-proj-xxxxxxxxxxxxx
VISION_MODEL=gpt-4-vision-preview
```

### 示例 2：使用阿里云百炼

```bash
TRANSLATION_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
TRANSLATION_API_KEY=sk-xxxxxxxxxxxxx
TRANSLATION_MODEL=qwen-max

VISION_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
VISION_API_KEY=sk-xxxxxxxxxxxxx
VISION_MODEL=qwen-vl-max
```

### 示例 3：使用火山引擎

```bash
TRANSLATION_BASE_URL=https://ark.cn-beijing.volces.com/api/v3
TRANSLATION_API_KEY=your-volcano-api-key
TRANSLATION_MODEL=ep-20231201234567-xxxxx

VISION_BASE_URL=https://ark.cn-beijing.volces.com/api/v3
VISION_API_KEY=your-volcano-api-key
VISION_MODEL=ep-20231201234567-yyyyy
```

## 配置验证

启动应用后，可以通过健康检查端点验证配置：

```bash
curl http://localhost:3000/api/health
```

如果配置正确，会返回：

```json
{
  "status": "healthy",
  "checks": {
    "environment": true,
    "diskSpace": true,
    "tempDir": true
  },
  "timestamp": 1234567890
}
```

如果配置有误，`environment` 会返回 `false`，并显示具体错误信息。

## 配置代码位置

配置相关的代码文件：

1. **环境变量定义和验证**：`src/lib/config/env.ts`
2. **模型配置管理**：`src/lib/config/models.ts`
3. **配置模板**：`.env.example`
4. **Docker 配置**：`docker-compose.yml`

## 常见问题

### Q: 如何获取 API 密钥？

- **OpenAI**：访问 https://platform.openai.com/api-keys
- **阿里云百炼**：访问 https://dashscope.console.aliyun.com/
- **火山引擎**：访问 https://console.volcengine.com/

### Q: 可以使用不同的 API 密钥吗？

可以。翻译模型和视觉模型可以使用不同的 API 密钥和基础 URL。

### Q: 如何测试配置是否正确？

1. 启动应用：`npm run dev`
2. 访问健康检查：`curl http://localhost:3000/api/health`
3. 如果 `environment: true`，说明配置正确

### Q: 配置修改后需要重启吗？

是的，修改 `.env` 文件后需要重启应用才能生效。

### Q: Docker 部署时如何配置？

有两种方式：

1. **使用 .env 文件**（推荐）：
   ```bash
   cp .env.example .env
   # 编辑 .env 文件
   docker-compose up -d
   ```

2. **直接在 docker-compose.yml 中配置**：
   编辑 `docker-compose.yml` 的 `environment` 部分

## 安全提示

⚠️ **重要**：

1. **不要**将 `.env` 文件提交到 Git 仓库
2. **不要**在代码中硬编码 API 密钥
3. 使用环境变量管理敏感信息
4. 定期轮换 API 密钥

`.env` 文件已在 `.gitignore` 中，不会被提交。
