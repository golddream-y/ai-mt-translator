/**
 * detect-language mock for testing
 */
export default async function detectLanguage(text: string) {
  // 简单的语言检测 mock
  if (!text || text.trim().length === 0) {
    return { language: "unknown", confidence: 0 };
  }

  // 简单的启发式检测
  const chineseRegex = /[\u4e00-\u9fa5]/;
  const japaneseRegex = /[\u3040-\u309f\u30a0-\u30ff]/;
  const koreanRegex = /[\uac00-\ud7a3]/;

  if (chineseRegex.test(text)) {
    return { language: "zh", confidence: 0.8 };
  }
  if (japaneseRegex.test(text)) {
    return { language: "ja", confidence: 0.8 };
  }
  if (koreanRegex.test(text)) {
    return { language: "ko", confidence: 0.8 };
  }

  // 默认英语
  return { language: "en", confidence: 0.7 };
}
