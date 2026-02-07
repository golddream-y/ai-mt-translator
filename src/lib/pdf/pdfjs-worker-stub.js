/**
 * PDF.js Worker Stub
 * 用于替换 pdfjs-dist 的 worker 文件，避免在 Node.js 环境中加载 worker
 * 
 * pdfjs-dist 的 worker 文件使用 UMD 格式，导出 pdfjsWorker
 */

(function webpackUniversalModuleDefinition(root, factory) {
  if(typeof exports === 'object' && typeof module === 'object')
    module.exports = root.pdfjsWorker = factory();
  else if(typeof define === 'function' && define.amd)
    define("pdfjs-dist/build/pdf.worker", [], () => { return (root.pdfjsWorker = factory()); });
  else if(typeof exports === 'object')
    exports["pdfjs-dist/build/pdf.worker"] = root.pdfjsWorker = factory();
  else
    root["pdfjs-dist/build/pdf.worker"] = root.pdfjsWorker = factory();
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this, () => {
  // 返回一个假的 worker 实现
  // pdfjs-dist 期望有 WorkerMessageHandler 类
  const FakeWorkerMessageHandler = class {
    constructor() {}
    setup() {
      return Promise.resolve();
    }
    destroy() {}
    send() {}
    on() {}
  };
  
  return {
    Worker: class FakeWorker {
      constructor() {}
      postMessage() {}
      terminate() {}
      addEventListener() {}
      removeEventListener() {}
    },
    WorkerMessageHandler: FakeWorkerMessageHandler,
    WorkerTask: class FakeWorkerTask {},
    setup: function() {
      return Promise.resolve();
    },
    postMessage: function() {},
    terminate: function() {},
  };
});
