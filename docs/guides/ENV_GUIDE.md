# 环境配置指南 - Dev vs Prod

## 当前环境区分情况

### ✅ 已实现的区分

1. **日志系统** (`src/lib/errors/logger.ts`)
   - DEBUG 日志仅在开发环境输出
   - 生产环境只输出 ERROR、WARN、INFO

2. **Next.js 自动区分**
   - `npm run dev` → `NODE_ENV=development`
   - `npm run build` + `npm start` → `NODE_ENV=production`
   - Next.js 会自动加载对应的环境文件

### 📝 环境文件加载顺序

Next.js 按以下顺序加载环境变量（后面的会覆盖前面的）：

1. `.env.local` - 本地覆盖（所有环境，**已 git 忽略**，放真实密钥）
2. `.env.development` / `.env.production` - 根据 `NODE_ENV` 加载（**已 git 忽略**）
3. `.env` - 默认配置（**已提交到 Git**，仅示例值，克隆即可启动）

**提交到 Git**：`.env`（默认示例）、`.env.example` 等。**不提交**：`.env.local`、`.env.development`、`.env.production`。

## 推荐配置方式

### 方式 1：使用环境特定文件（推荐）

#### 开发环境

创建 `.env.local` 文件（用于本地开发）：

```bash
# 开发环境配置
TRANSLATION_API_KEY=dev_key_here
TRANSLATION_MODEL=gpt-3.5-turbo  # 使用更便宜的模型
VISION_API_KEY=dev_key_here
VISION_MODEL=gpt-4-vision-preview

# 开发环境可以使用较小的分块和并发
CHUNK_MAX_SIZE=2000
MAX_CONCURRENT=2
```

#### 生产环境

在服务器上创建 `.env.production` 或直接使用 `.env`：

```bash
# 生产环境配置
TRANSLATION_API_KEY=prod_key_here
TRANSLATION_MODEL=gpt-4  # 使用高质量模型
VISION_API_KEY=prod_key_here
VISION_MODEL=gpt-4-vision-preview

# 生产环境使用推荐值
CHUNK_MAX_SIZE=3000
MAX_CONCURRENT=3
```

### 方式 2：Docker 环境变量

在 `docker-compose.yml` 中直接配置：

```yaml
services:
  ai-mt-translator:
    environment:
      - NODE_ENV=production
      - TRANSLATION_API_KEY=${PROD_TRANSLATION_API_KEY}
      - TRANSLATION_MODEL=gpt-4
      # ... 其他配置
```

## 环境文件模板

已创建以下模板文件：

1. **`.env.example`** - 通用配置模板
2. **`.env.development.example`** - 开发环境模板
3. **`.env.production.example`** - 生产环境模板

## 当前配置检查

### 开发环境

运行 `npm run dev` 时：
- 自动加载 `.env.local`（如果存在）
- 自动加载 `.env.development`（如果存在）
- 加载 `.env` 作为默认值
- `NODE_ENV=development`
- DEBUG 日志会输出

### 生产环境

运行 `npm run build && npm start` 时：
- 自动加载 `.env.local`（如果存在）
- 自动加载 `.env.production`（如果存在）
- 加载 `.env` 作为默认值
- `NODE_ENV=production`
- DEBUG 日志不会输出

## 配置建议

### 开发环境配置（`.env.local`）

```bash
# 使用测试 API 密钥或较便宜的模型
TRANSLATION_MODEL=gpt-3.5-turbo
CHUNK_MAX_SIZE=2000
MAX_CONCURRENT=2
```

### 生产环境配置（`.env.production` 或 Docker）

```bash
# 使用生产 API 密钥和高质量模型
TRANSLATION_MODEL=gpt-4
CHUNK_MAX_SIZE=3000
MAX_CONCURRENT=3
```

## 验证环境

### 检查当前环境

```bash
# 查看 NODE_ENV
echo $NODE_ENV

# 或在代码中
console.log(process.env.NODE_ENV)
```

### 检查加载的配置

```bash
# 启动应用后访问健康检查
curl http://localhost:3000/api/health
```

## 安全提示

1. **默认即可启动**：仓库中 **`.env`** 已提交，为示例配置，克隆后可直接 `npm run dev`。
2. **真实密钥只放在不提交的文件中**：**`.env.local`**（推荐）、`.env.development`、`.env.production` 已加入 `.gitignore`，请把 API Key 等写在 `.env.local`，会覆盖 `.env`。
3. 切勿在已提交的 `.env` 中写入真实密钥；若误写，请移入 `.env.local` 并不要提交 `.env` 的修改。
4. 生产部署建议使用环境变量注入（如 Docker secrets）或服务器上的 `.env.local`/`.env.production`（不提交）。

## 总结

- ✅ 日志系统已区分 dev/prod
- ✅ Next.js 自动根据 NODE_ENV 加载对应环境文件
- ✅ 可以使用 `.env.local`、`.env.development`、`.env.production` 区分环境
- 📝 建议：开发环境使用 `.env.development` 或 `.env.local`（均已被 git 忽略），生产环境使用 Docker 环境变量或服务器上的 `.env`/`.env.production`

## 若曾将 .env 提交到 Git

若历史提交中包含 `.env`、`.env.development` 等含密钥的文件，需要从仓库中移除并避免再次提交：

```bash
# 从 Git 索引中移除（保留本地文件）
git rm --cached .env .env.local .env.development .env.production 2>/dev/null || true
# 提交这次变更，并考虑更换已泄露的 API 密钥
git add .gitignore
git commit -m "chore: ensure env files with secrets are not tracked"
```

之后确保 `.gitignore` 中已包含上述文件名，再 push 到 GitHub。
