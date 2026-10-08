/**
 * 单块术语选择器
 * 从累计词表中筛选「在当前块源文本中出现的」术语，排序后按条数或 Token 上限截断，供注入当前块 prompt
 */

export interface TermEntry {
  source: string;
  target: string;
  count?: number;
}

export interface SelectTermsOptions {
  /** 最多保留条数，默认 20 */
  maxEntries?: number;
  /** 粗略 Token 上限（按约 2 字符/token 估算），与 maxEntries 同时满足时取先达到者 */
  maxTokens?: number;
  /** 是否按源词在块内出现次数排序（需累计词表带 count），否则按源语言排序 */
  sortByFrequency?: boolean;
}

/**
 * 粗略估算文本 token 数（英文约 4 字符/token，CJK 约 1～2 字符/token，此处统一按 2 字符/token）
 */
function estimateTokens(text: string): number {
  if (!text || text.length === 0) return 0;
  return Math.ceil(text.length / 2);
}

/**
 * 从累计词表中选出「源词出现在本块源文本中」的术语，排序后截断
 * @param accumulated 累计词表，key 为源语，value 为译语（或含 count 的结构，此处用 Map<string, string> 简化）
 * @param chunkSourceText 当前块的源文本
 * @param options 条数/Token 上限及排序方式
 * @returns 供注入本块 prompt 的 Map<源, 译>
 */
export function selectTermsForChunk(
  accumulated: Map<string, string>,
  chunkSourceText: string,
  options: SelectTermsOptions = {}
): Map<string, string> {
  const { maxEntries = 20, maxTokens = 200, sortByFrequency = false } = options;
  const result = new Map<string, string>();

  if (!chunkSourceText || accumulated.size === 0) return result;

  // 筛选：源词在本块中出现（子串匹配，忽略大小写）
  const chunkLower = chunkSourceText.toLowerCase();
  const matched: TermEntry[] = [];

  for (const [source, target] of accumulated) {
    if (!source || !target) continue;
    if (chunkLower.includes(source.toLowerCase())) {
      matched.push({ source, target });
    }
  }

  if (matched.length === 0) return result;

  // 排序：按源语言字母序（稳定），或后续可扩展按 count 降序
  matched.sort((a, b) => {
    if (sortByFrequency && (a.count != null) && (b.count != null)) {
      return b.count - a.count;
    }
    return a.source.localeCompare(b.source, "en", { sensitivity: "base" });
  });

  // 截断：按 maxEntries 与 maxTokens 取前 N 条
  let tokenAcc = 0;
  for (const { source, target } of matched) {
    if (result.size >= maxEntries) break;
    const entryTokens = estimateTokens(`${source} -> ${target}`);
    if (maxTokens > 0 && tokenAcc + entryTokens > maxTokens) break;
    result.set(source, target);
    tokenAcc += entryTokens;
  }

  return result;
}
