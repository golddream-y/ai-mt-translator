# AI MT Translator Dockerfile
# 基于 Node.js 18-alpine，包含所需依赖

FROM node:18-alpine AS base

# 安装系统依赖（canvas 需要）
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    cairo-dev \
    jpeg-dev \
    pango-dev \
    giflib-dev \
    pixman-dev

# 设置工作目录
WORKDIR /app

# 复制 package 文件
COPY package.json package-lock.json* ./

# 安装依赖
FROM base AS deps
RUN npm ci

# 构建应用
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# 设置环境变量用于构建
ENV NEXT_TELEMETRY_DISABLED 1
ENV NODE_ENV production

# 构建 Next.js 应用
RUN npm run build

# 生产镜像
FROM base AS runner
ENV NODE_ENV production
ENV NEXT_TELEMETRY_DISABLED 1

# 创建非 root 用户
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# 复制构建产物
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/package.json ./package.json

# 创建临时和输出目录
RUN mkdir -p /app/temp /app/output && \
    chown -R nextjs:nodejs /app/temp /app/output

USER nextjs

# 暴露端口
EXPOSE 3000

ENV PORT 3000
ENV HOSTNAME "0.0.0.0"

# 启动应用
CMD ["node", "server.js"]
