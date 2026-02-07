/**
 * PDF.js 动态加载器
 * 在运行时动态加载 pdfjs-dist，避免模块加载时的 worker 初始化问题
 * 
 * 重要：在 Node.js 服务端环境中，pdfjs-dist 的 worker 机制非常复杂。
 * 我们使用 disableWorker 选项和设置空的 workerSrc 来禁用 worker。
 */

let pdfjsLib: any = null;
let isInitialized = false;

/**
 * 获取 pdfjs-dist 实例（延迟加载）
 */
export async function getPdfjsLib() {
  if (pdfjsLib && isInitialized) {
    return pdfjsLib;
  }

  // 动态导入 pdfjs-dist
  pdfjsLib = await import("pdfjs-dist");

  // 在服务端环境中禁用 worker
  if (typeof window === "undefined") {
    // 设置 workerSrc 为空字符串，强制使用主线程模式
    if (pdfjsLib.GlobalWorkerOptions) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = "";
    }
  }
  
  isInitialized = true;
  return pdfjsLib;
}

/**
 * 使用 pdfjs-dist 加载 PDF 文档
 * @param data PDF 文件的 Uint8Array 或文件路径
 */
export async function loadPdfDocument(data: Uint8Array | string) {
  const pdfjs = await getPdfjsLib();
  
  // 创建加载任务，强制禁用 worker
  const loadingTask = pdfjs.getDocument({
    data: typeof data === "string" ? undefined : data,
    url: typeof data === "string" ? data : undefined,
    useSystemFonts: true,
    verbosity: 0,
    // 关键：禁用 worker
    disableWorker: true,
    isEvalSupported: false,
  });

  return loadingTask.promise;
}
