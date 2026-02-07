# 模型提供商配置指南

本指南说明如何配置不同的模型提供商（OpenAI、火山引擎、阿里云百炼等）。

## 支持的提供商

### 1. OpenAI（默认）

```bash
TRANSLATION_BASE_URL=https://api.openai.com/v1
TRANSLATION_API_KEY=sk-...
TRANSLATION_MODEL=gpt-4
```

**支持的模型：**
- `gpt-4`, `gpt-4-turbo`, `gpt-4o`
- `gpt-3.5-turbo`
- `gpt-4-vision-preview`（视觉模型）

### 2. 火山引擎（Volcano Engine）

火山引擎的 Ark API 兼容 OpenAI SDK，使用 `/chat/completions` 端点。

#### 配置示例

```bash
# 翻译模型配置
TRANSLATION_BASE_URL=https://ark.cn-beijing.volces.com/api/v3
TRANSLATION_API_KEY=your_volcano_api_key_here
TRANSLATION_MODEL=glm-4-7-251222

# 视觉模型配置（如果支持）
VISION_BASE_URL=https://ark.cn-beijing.volces.com/api/v3
VISION_API_KEY=your_volcano_api_key_here
VISION_MODEL=glm-4v-plus
```

#### 重要说明

1. **Base URL 格式**
   - ✅ 正确：`https://ark.cn-beijing.volces.com/api/v3`
   - ❌ 错误：`https://ark.cn-beijing.volces.com/api/v3/responses`
   - OpenAI SDK 会自动在 baseURL 后添加 `/chat/completions`

2. **API Key 格式**
   - 火山引擎的 API Key 格式：`{uuid}`（在控制台创建后获得）
   - 在 Authorization header 中使用：`Bearer {api_key}`

3. **支持的模型**
   - `glm-4-7-251222`（示例）
   - `glm-4-plus`
   - `glm-4-flash`
   - `glm-4v-plus`（视觉模型，如果支持）

4. **API 兼容性**
   - ✅ 支持 `/chat/completions` 端点
   - ✅ 支持基本的 chat 功能
   - ❌ 不支持 `/api/v3/responses`（这是 OpenAI 的新 API）
   - ⚠️ 部分参数可能不支持（如 `tools`, `function_call` 等）

#### 测试配置

使用 curl 测试配置：

```bash
curl --location 'https://ark.cn-beijing.volces.com/api/v3/chat/completions' \
--header "Authorization: Bearer YOUR_VOLCANO_API_KEY" \
--header 'Content-Type: application/json' \
--data '{
    "model": "glm-4-7-251222",
    "messages": [
        {
            "role": "user",
            "content": "你好"
        }
    ]
}'
```

### 3. 阿里云百炼（Alibaba Cloud）

```bash
TRANSLATION_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
TRANSLATION_API_KEY=sk-...
TRANSLATION_MODEL=qwen-plus
```

**支持的模型：**
- `qwen-plus`, `qwen-max`, `qwen-turbo`
- `qwen-vl-plus`（视觉模型）

## 配置步骤

### 步骤 1：选择提供商

根据你的需求选择合适的提供商：
- **OpenAI**：功能最全，但可能较贵
- **火山引擎**：国内访问快，价格可能更优惠
- **阿里云百炼**：国内服务，稳定性好

### 步骤 2：获取 API Key

1. **OpenAI**: https://platform.openai.com/api-keys
2. **火山引擎**: https://console.volcengine.com/ark/region:ark+cn-beijing/apikey
3. **阿里云百炼**: https://dashscope.console.aliyun.com/apiKey

### 步骤 3：配置环境变量

编辑 `.env` 文件（或 `.env.local` 用于本地开发）：

```bash
# 复制模板
cp .env.example .env

# 编辑配置
vim .env
```

### 步骤 4：验证配置

启动应用后访问健康检查端点：

```bash
curl http://localhost:3000/api/health
```

## 常见问题

### Q1: 火山引擎的 baseURL 应该是什么？

**A:** 使用 `https://ark.cn-beijing.volces.com/api/v3`（不带 `/responses` 或 `/chat/completions`）

OpenAI SDK 会自动添加 `/chat/completions` 路径。

### Q2: 为什么我的火山引擎配置不工作？

**检查清单：**
1. ✅ baseURL 是否正确（`/api/v3`，不是 `/api/v3/responses`）
2. ✅ API Key 格式是否正确（UUID 格式）
3. ✅ 模型名称是否正确（如 `glm-4-7-251222`）
4. ✅ 网络是否可访问火山引擎 API
5. ✅ API Key 是否有足够的权限和余额

### Q3: 可以使用不同的提供商用于翻译和视觉模型吗？

**A:** 可以！分别配置 `TRANSLATION_*` 和 `VISION_*` 环境变量即可。

例如：
```bash
# 翻译使用火山引擎
TRANSLATION_BASE_URL=https://ark.cn-beijing.volces.com/api/v3
TRANSLATION_API_KEY=...
TRANSLATION_MODEL=glm-4-7-251222

# 视觉使用 OpenAI
VISION_BASE_URL=https://api.openai.com/v1
VISION_API_KEY=sk-...
VISION_MODEL=gpt-4-vision-preview
```

### Q4: 如何测试 API 连接？

**方法 1：使用健康检查**
```bash
curl http://localhost:3000/api/health
```

**方法 2：使用 curl 直接测试 API**
```bash
# 火山引擎示例
curl --location 'https://ark.cn-beijing.volces.com/api/v3/chat/completions' \
--header "Authorization: Bearer YOUR_API_KEY" \
--header 'Content-Type: application/json' \
--data '{
    "model": "glm-4-7-251222",
    "messages": [{"role": "user", "content": "测试"}]
}'
```

## 配置模板

### 火山引擎完整配置示例

```bash
# .env 文件
TRANSLATION_BASE_URL=https://ark.cn-beijing.volces.com/api/v3
TRANSLATION_API_KEY=your_volcano_api_key_here
TRANSLATION_MODEL=glm-4-7-251222

VISION_BASE_URL=https://ark.cn-beijing.volces.com/api/v3
VISION_API_KEY=your_volcano_api_key_here
VISION_MODEL=glm-4v-plus

# 其他配置...
DEFAULT_SOURCE_LANGUAGE=auto
DEFAULT_TARGET_LANGUAGE=zh-CN
CHUNK_MAX_SIZE=3000
MAX_CONCURRENT=3
```

## 参考链接

- [OpenAI API 文档](https://platform.openai.com/docs/api-reference)
- [火山引擎 Ark API 文档](https://www.volcengine.com/docs/82379)
- [阿里云百炼文档](https://help.aliyun.com/zh/model-studio/)
