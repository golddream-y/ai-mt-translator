/**
 * pdf-parse mock for testing
 */
export default async function pdfParse(buffer: Buffer) {
  // 模拟 pdf-parse 的返回结果
  return {
    numpages: 1,
    numrender: 1,
    info: {},
    metadata: {},
    text: "Mock PDF text content",
    version: "1.0.0",
  };
}
