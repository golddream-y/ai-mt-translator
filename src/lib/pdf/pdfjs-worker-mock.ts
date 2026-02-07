/**
 * PDF.js Worker Mock
 * 创建一个假的 worker 模块来拦截 pdfjs-dist 的 worker 加载
 */

// 在 Node.js 环境中，拦截 worker 模块的加载
if (typeof window === "undefined" && typeof require !== "undefined") {
  const Module = require("module");
  const originalRequire = Module.prototype.require;
  
  // 拦截 require，提供假的 worker
  Module.prototype.require = function(this: any, id: string) {
    // 检查是否是 worker 相关的请求
    if (
      id === "./pdf.worker.js" ||
      id === "./pdf.worker.min.js" ||
      id.endsWith("/pdf.worker.js") ||
      id.endsWith("/pdf.worker.min.js") ||
      id.includes("pdf.worker")
    ) {
      // 返回一个假的 worker 模块
      // pdfjs-dist 可能需要特定的结构
      const fakeWorkerModule: any = {
        // 提供一个假的 Worker 类
        Worker: class FakeWorker {
          constructor() {
            // 空的构造函数
          }
          postMessage() {
            // 空操作
          }
          terminate() {
            // 空操作
          }
          addEventListener() {
            // 空操作
          }
          removeEventListener() {
            // 空操作
          }
        },
        // 提供一个默认导出
        default: class FakeWorkerDefault {
          constructor() {}
          postMessage() {}
          terminate() {}
          addEventListener() {}
          removeEventListener() {}
        },
      };
      
      // 创建一个包含 setup 方法的对象
      const workerInstance = {
        setup: function() {
          // 空操作
          return Promise.resolve();
        },
        postMessage: function() {},
        terminate: function() {},
        addEventListener: function() {},
        removeEventListener: function() {},
      };
      
      // 如果 pdfjs-dist 尝试访问 worker.setup，返回 workerInstance
      fakeWorkerModule.setup = workerInstance.setup;
      fakeWorkerModule.postMessage = workerInstance.postMessage;
      fakeWorkerModule.terminate = workerInstance.terminate;
      
      // 确保所有可能的属性都存在
      return fakeWorkerModule;
    }
    
    // 对于其他模块，使用原始的 require
    return originalRequire.apply(this, arguments as any);
  };
}

// 导出空对象，确保模块被加载
export {};
