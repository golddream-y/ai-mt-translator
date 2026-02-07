/** @type {import('next').NextConfig} */
const nextConfig = {
  // 启用 standalone 输出模式，用于 Docker 部署
  output: 'standalone',
  // 配置需要转译的包（处理 ESM 兼容性问题）
  transpilePackages: ['pdf-parse'],
  // Turbopack 配置（Next.js 16 默认使用 Turbopack）
  turbopack: {
    // Turbopack 不支持 resolveAlias 中的 false 值
    // 我们通过动态导入和初始化配置来解决 worker 问题
  },
  // Webpack 配置：仅在构建时使用（生产构建仍使用 webpack）
  webpack: (config, { isServer }) => {
    if (isServer) {
      // 服务端：创建一个假的 worker 模块
      const path = require('path');
      const fakeWorkerPath = path.join(__dirname, 'src', 'lib', 'pdf', 'pdfjs-worker-stub.js');
      
      config.resolve.alias = {
        ...config.resolve.alias,
        // 将 worker 文件重定向到假的 stub
        'pdfjs-dist/build/pdf.worker.js': fakeWorkerPath,
        'pdfjs-dist/build/pdf.worker.min.js': fakeWorkerPath,
        './pdf.worker.js': fakeWorkerPath,
        './pdf.worker.min.js': fakeWorkerPath,
      };
      
      // 将原生模块标记为外部依赖，避免 Webpack 尝试打包它们
      config.externals = config.externals || [];
      config.externals.push({
        'canvas': 'commonjs canvas',
        'pdfjs-dist': 'commonjs pdfjs-dist',
      });
    }
    
    // 忽略 .node 文件（原生模块二进制文件）
    config.module = config.module || {};
    config.module.rules = config.module.rules || [];
    config.module.rules.push({
      test: /\.node$/,
      use: 'node-loader',
      type: 'javascript/auto',
    });
    
    return config;
  },
  // 服务端外部包配置
  serverExternalPackages: ['canvas', 'pdfjs-dist'],
}

module.exports = nextConfig
