/**
 * 翻译后处理器
 * 对翻译结果进行后处理优化：页码清理、中英混排清理、列表格式统一、错别字修正、边界去重等
 */

import { TranslationResult } from "@/types/translation";
import { logger } from "@/lib/errors/logger";

export interface PostProcessOptions {
  removePageNumbers?: boolean; // 删除孤立页码行
  fixRunOnSections?: boolean; // 修正 run-on 小节号（如 94.1.2）
  removeMixedLanguages?: boolean; // 清理中英混排（保留目标语言）
  normalizeListFormat?: boolean; // 统一列表格式
  fixTypos?: boolean; // 修正错别字和重复字
  boundaryDedup?: boolean; // 边界去重（1-2句相似度检测）
  terminology?: Map<string, string>; // 术语表（用于后处理统一替换）
}

/**
 * 计算两个字符串的编辑距离（Levenshtein 距离）
 */
function levenshteinDistance(str1: string, str2: string): number {
  const len1 = str1.length;
  const len2 = str2.length;
  const matrix: number[][] = [];

  for (let i = 0; i <= len1; i++) {
    matrix[i] = [i];
  }

  for (let j = 0; j <= len2; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= len1; i++) {
    for (let j = 1; j <= len2; j++) {
      if (str1[i - 1] === str2[j - 1]) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1, // deletion
          matrix[i][j - 1] + 1, // insertion
          matrix[i - 1][j - 1] + 1 // substitution
        );
      }
    }
  }

  return matrix[len1][len2];
}

/**
 * 计算两个字符串的相似度（0-1之间）
 */
function similarity(str1: string, str2: string): number {
  if (str1 === str2) return 1.0;
  if (str1.length === 0 || str2.length === 0) return 0.0;
  
  const maxLen = Math.max(str1.length, str2.length);
  const distance = levenshteinDistance(str1, str2);
  return 1 - distance / maxLen;
}

/**
 * 提取文本的最后 N 个句子
 */
function getLastSentences(text: string, count: number): string {
  const sentences = text.split(/[。！？\n]/).filter(s => s.trim().length > 0);
  return sentences.slice(-count).join("。");
}

/**
 * 提取文本的前 N 个句子
 */
function getFirstSentences(text: string, count: number): string {
  const sentences = text.split(/[。！？\n]/).filter(s => s.trim().length > 0);
  return sentences.slice(0, count).join("。");
}

/**
 * 删除孤立页码行
 */
function removePageNumberLines(text: string): string {
  // 删除仅含数字或"数字+英文点"的单独一行
  // 例如：34、83、14
  const lines = text.split("\n");
  const filtered = lines.filter(line => {
    const trimmed = line.trim();
    // 匹配：仅数字，或数字+英文点（如 "34."）
    if (/^\d+\.?$/.test(trimmed)) {
      return false;
    }
    return true;
  });
  return filtered.join("\n");
}

/**
 * 修正 run-on 小节号
 * 1) 句末紧跟「页码.节.小节」如 "。94.1.2 下一节" → 换行并只保留小节号 "。\n1.2 下一节"
 * 2) 两小节号连写如 "8.1.1 内容 94.1.2 内容" → 换行，94.1.2 视为页码+小节只保留 "1.2"
 */
function fixRunOnSectionNumbers(text: string): string {
  let out = text;
  // 句末 + 页码.节.小节（如 94.1.2）：拆行并去掉页码部分，只保留节.小节
  out = out.replace(
    /([。！？])(\d{2,})\.(\d+)\.(\d+)(\s)/g,
    (_, end, _page, sec, sub, space) => `${end}\n${sec}.${sub}${space}`
  );
  // 两段「数字.数字.数字」中间夹内容：若后者首位数字明显更大则视为页码+小节
  out = out.replace(
    /(\d+\.\d+\.\d+)\s+([^。！？\n]+?)\s+(\d+\.\d+\.\d+)/g,
    (match, section1, content, section2) => {
      const num1 = parseInt(section1.split(".")[0], 10);
      const num2 = parseInt(section2.split(".")[0], 10);
      if (num2 > num1 + 5) {
        const parts = section2.split(".");
        if (parts.length >= 3) {
          const fixedSection = parts.slice(-2).join(".");
          return `${section1} ${content}\n${fixedSection}`;
        }
      }
      return `${section1} ${content}\n${section2}`;
    }
  );
  return out;
}

/**
 * 清理中英混排（保留目标语言）
 * 这里主要处理标题等明显的中英混排情况
 */
function removeMixedLanguageContent(text: string, targetLanguage: string): string {
  // 如果目标语言是中文，删除明显的英文标题行
  if (targetLanguage === "zh" || targetLanguage === "中文") {
    // 删除仅含英文单词的行（可能是标题）
    // 但保留包含中文的行
    const lines = text.split("\n");
    const filtered = lines.filter(line => {
      const trimmed = line.trim();
      // 如果一行全是英文（没有中文字符），且长度较短，可能是标题
      if (/^[a-zA-Z\s\-'"]+$/.test(trimmed) && trimmed.length < 100) {
        // 检查前后是否有中文标题
        return false;
      }
      return true;
    });
    return filtered.join("\n");
  }
  
  return text;
}

/**
 * 统一列表格式
 */
function normalizeListMarkdownFormat(text: string): string {
  // 统一"优势/劣势"类列表格式
  // 例如：优势：... 劣势：... -> - **优势**：... - **劣势**：...
  let result = text;
  
  // 匹配：优势：或 劣势：开头的行
  result = result.replace(/^(\s*)(优势|劣势|优点|缺点|长处|短处)：\s*(.+)$/gm, (match, indent, label, content) => {
    return `${indent}- **${label}**：${content}`;
  });
  
  return result;
}

/**
 * 修正错别字和重复字
 */
function fixTypographicalErrors(text: string): string {
  let result = text;
  
  // 修正双字重复（如"目标目标" -> "目标"）
  result = result.replace(/([\u4e00-\u9fa5])\1{2,}/g, "$1");
  
  // 修正句末双句号（"。。" -> "。"）
  result = result.replace(/。{2,}/g, "。");
  
  // 修正双引号重复
  result = result.replace(/""+/g, '"');
  result = result.replace(/''+/g, "'");
  
  return result;
}

/**
 * 边界去重：对相邻块边界做 1-2 句相似度检测
 */
function applyBoundaryDedup(
  results: TranslationResult[],
  similarityThreshold: number = 0.8
): TranslationResult[] {
  if (results.length <= 1) return results;
  
  const processed: TranslationResult[] = [];
  
  for (let i = 0; i < results.length; i++) {
    const current = results[i];
    
    if (current.status !== "success" || !current.translatedText) {
      processed.push(current);
      continue;
    }
    
    let text = current.translatedText;
    
    // 检查与前一块的边界重复
    if (i > 0) {
      const prev = processed[processed.length - 1];
      if (prev.status === "success" && prev.translatedText) {
        const prevLastSentences = getLastSentences(prev.translatedText, 2);
        const currentFirstSentences = getFirstSentences(text, 2);
        
        if (prevLastSentences && currentFirstSentences) {
          const sim = similarity(prevLastSentences.trim(), currentFirstSentences.trim());
          if (sim >= similarityThreshold) {
            // 相似度超过阈值，删除当前块开头的重复部分
            const sentences = text.split(/[。！？\n]/).filter(s => s.trim().length > 0);
            if (sentences.length > 1) {
              // 删除第一句
              text = sentences.slice(1).join("。");
              logger.debug("边界去重：删除重复的开头句子", {
                chunkId: current.chunkId,
                removed: sentences[0],
                similarity: sim.toFixed(2)
              });
            }
          }
        }
      }
    }
    
    processed.push({
      ...current,
      translatedText: text
    });
  }
  
  return processed;
}

/**
 * 应用术语表后处理统一替换
 */
function applyTerminologyPostProcess(
  results: TranslationResult[],
  terminology: Map<string, string>
): TranslationResult[] {
  if (!terminology || terminology.size === 0) {
    return results;
  }
  
  return results.map(result => {
    if (result.status !== "success" || !result.translatedText) {
      return result;
    }
    
    let text = result.translatedText;
    let replacementCount = 0;
    
    // 按术语长度从长到短排序，避免短术语误替换长术语的一部分
    const sortedTerms = Array.from(terminology.entries()).sort((a, b) => b[0].length - a[0].length);
    
    for (const [source, target] of sortedTerms) {
      // 只替换完全匹配的术语（单词边界）
      const regex = new RegExp(`\\b${source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
      const matches = text.match(regex);
      if (matches) {
        text = text.replace(regex, target);
        replacementCount += matches.length;
      }
    }
    
    if (replacementCount > 0) {
      logger.debug("术语后处理替换", {
        chunkId: result.chunkId,
        replacementCount
      });
    }
    
    return {
      ...result,
      translatedText: text
    };
  });
}

/**
 * 后处理翻译结果
 */
export function postProcessTranslationResults(
  results: TranslationResult[],
  options: PostProcessOptions = {}
): TranslationResult[] {
  const {
    removePageNumbers = true,
    fixRunOnSections = true,
    removeMixedLanguages = false,
    normalizeListFormat = true,
    fixTypos = true,
    boundaryDedup = true,
    terminology,
  } = options;
  
  let processed = [...results];
  
  // 1. 边界去重（需要在文本级别处理之前）
  if (boundaryDedup) {
    processed = applyBoundaryDedup(processed);
  }
  
  // 2. 对每个成功的结果进行文本后处理
  processed = processed.map(result => {
    if (result.status !== "success" || !result.translatedText) {
      return result;
    }
    
    let text = result.translatedText;
    
    // 删除孤立页码
    if (removePageNumbers) {
      text = removePageNumberLines(text);
    }
    
    // 修正 run-on 小节号
    if (fixRunOnSections) {
      text = fixRunOnSectionNumbers(text);
    }
    
    // 清理中英混排（需要目标语言信息，这里暂时跳过，由调用方传入）
    // if (removeMixedLanguages) {
    //   text = removeMixedLanguageContent(text, targetLanguage);
    // }
    
    // 统一列表格式
    if (normalizeListFormat) {
      text = normalizeListMarkdownFormat(text);
    }
    
    // 修正错别字
    if (fixTypos) {
      text = fixTypographicalErrors(text);
    }
    
    return {
      ...result,
      translatedText: text
    };
  });
  
  // 3. 术语后处理（最后执行，确保术语一致性）
  if (terminology && terminology.size > 0) {
    processed = applyTerminologyPostProcess(processed, terminology);
  }
  
  return processed;
}
