/**
 * PDF.js 初始化配置
 * 必须在任何 pdfjs-dist 相关模块导入之前执行
 * 这个文件应该在应用启动时最早加载
 */

// 在服务端环境中，在模块加载时立即设置环境变量
if (typeof window === "undefined") {
  // 设置环境变量来禁用 worker
  process.env.PDFJS_DISABLE_WORKER = "1";
  
  // 确保 NODE_ENV 已设置（使用类型断言绕过只读限制）
  if (!process.env.NODE_ENV) {
    (process.env as any).NODE_ENV = "production";
  }
}

// 导出空对象，确保模块被加载
export {};
