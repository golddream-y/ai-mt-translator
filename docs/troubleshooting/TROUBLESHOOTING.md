# 故障排除指南

## PDF.js Worker 问题

### 问题描述
在使用 Turbopack（Next.js 16 默认）时，`pdfjs-dist` 会尝试加载 worker 文件，导致错误：
```
Setting up fake worker failed: "Cannot find module './pdf.worker.js'"
```

### 解决方案

#### 方案 1：使用 Webpack（推荐）
Turbopack 对 `pdfjs-dist` 的 worker 支持不完善，可以使用 webpack：

```bash
npm run dev:webpack
```

#### 方案 2：清除缓存并重启
```bash
# 停止服务器
# 清除 Next.js 缓存
rm -rf .next
# 重新启动
npm run dev
```

#### 方案 3：检查环境变量
确保 `.env` 文件中的 API 密钥已正确配置。

### 已实施的修复

1. **动态导入** - `src/lib/pdf/pdfjs-loader.ts` 使用动态导入避免模块加载时的 worker 初始化
2. **Worker Mock** - `src/lib/pdf/pdfjs-worker-mock.ts` 拦截 worker 模块加载
3. **初始化配置** - `src/lib/pdf/pdfjs-init.ts` 在模块加载时设置环境变量
4. **Webpack 配置** - `next.config.js` 中配置了 worker 文件的别名

### 测试状态

- ✅ 单元测试通过（PDF.js Worker 配置测试：4/4）
- ✅ API 健康检查正常
- ⚠️ 文件分析 API 在 Turbopack 模式下仍有 worker 错误

### 建议

如果问题持续存在，请：
1. 使用 `npm run dev:webpack` 启动开发服务器
2. 或者考虑降级 `pdfjs-dist` 到更早的版本（如 2.x）
