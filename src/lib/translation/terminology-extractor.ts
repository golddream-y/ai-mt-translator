/**
 * 术语提取器
 * 从文档首尾 chunks 中提取关键术语，生成「原文 -> 译文」映射表
 */

import OpenAI from "openai";
import { TextChunk, TranslationConfig, LlmCallLogEntry } from "@/types/translation";
import { logger } from "@/lib/errors/logger";

/** 文档首/尾各取最多多少字符送模型，避免过长导致超时 */
const HEAD_TAIL_CHARS = 1500;
const TERMINOLOGY_EXTRACTION_PROMPT = `请从以下文本中提取关键术语（专有名词、技术术语、重要概念），并给出它们在目标语言中的标准译法。

要求：
1. 提取专有名词、技术术语、重要概念词（如机构名、专业术语、核心概念等）
2. 每个术语给出其在目标语言中的标准译法
3. 输出格式：每行一个，格式为「原文 -> 译文」
4. 只输出术语映射，不要输出其他内容
5. 优先提取高频出现或重要的术语

示例输出格式：
advantage -> 优势
disadvantage -> 劣势
Social Security Administration -> 社会保障管理局`;

/**
 * 从 chunks 取首尾文本（各最多 HEAD_TAIL_CHARS 字）
 */
function sampleHeadAndTail(chunks: TextChunk[], maxChars: number = HEAD_TAIL_CHARS): string {
  if (chunks.length === 0) return "";
  let head = "";
  let tail = "";
  
  // 取前几个 chunk（最多 maxChars 字符）
  for (let i = 0; i < chunks.length && head.length < maxChars; i++) {
    head += chunks[i].text;
    if (head.length > maxChars) head = head.slice(0, maxChars);
  }
  
  // 取后几个 chunk（最多 maxChars 字符）
  for (let i = chunks.length - 1; i >= 0 && tail.length < maxChars; i--) {
    tail = chunks[i].text + tail;
    if (tail.length > maxChars) tail = tail.slice(-maxChars);
  }
  
  return `【文档开头摘录】\n${head}\n\n【文档结尾摘录】\n${tail}`;
}

/**
 * 解析术语表字符串，返回 Map<原文, 译文>
 */
function parseTerminologyMap(terminologyText: string): Map<string, string> {
  const terminology = new Map<string, string>();
  
  if (!terminologyText || !terminologyText.trim()) {
    return terminology;
  }
  
  const lines = terminologyText.split("\n");
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    
    // 匹配格式：原文 -> 译文 或 原文->译文
    const match = trimmed.match(/^(.+?)\s*->\s*(.+)$/);
    if (match) {
      const source = match[1].trim();
      const target = match[2].trim();
      if (source && target) {
        terminology.set(source, target);
      }
    }
  }
  
  return terminology;
}

/**
 * 提取术语表
 * @param chunks 所有 chunks
 * @param config 翻译配置
 * @param onLlmCall 可选：记录本次 LLM 请求/响应（用于 llm-calls.json）
 * @returns 术语映射表 Map<原文, 译文>，失败时返回空 Map
 */
export async function extractTerminology(
  chunks: TextChunk[],
  config: TranslationConfig,
  onLlmCall?: (entry: LlmCallLogEntry) => void
): Promise<Map<string, string>> {
  if (chunks.length === 0) {
    return new Map();
  }

  const sample = sampleHeadAndTail(chunks);
  if (!sample.trim()) {
    return new Map();
  }

  const openai = new OpenAI({
    apiKey: config.translationModel.apiKey,
    baseURL: config.translationModel.baseURL,
    timeout: 90 * 1000, // 术语提取允许 90 秒，避免 Request timed out
    maxRetries: 1,      // 超时或临时失败时重试一次
  });
  const modelName = config.translationModel.modelName;

  const prompt = `${TERMINOLOGY_EXTRACTION_PROMPT}\n\n目标语言：${config.targetLanguage}\n\n要分析的文本：\n${sample}`;
  const logRequest = {
    model: modelName,
    messages: [
      { role: "system", content: TERMINOLOGY_EXTRACTION_PROMPT },
      { role: "user", content: prompt },
    ],
    temperature: 0.3,
    max_tokens: 500,
  };

  for (let attempt = 1; attempt <= 2; attempt++) {
    const t0 = Date.now();
    const timestamp = new Date().toISOString();
    try {
      const response = await openai.chat.completions.create({
        model: modelName,
        messages: [
          { role: "system", content: TERMINOLOGY_EXTRACTION_PROMPT },
          { role: "user", content: prompt },
        ],
        temperature: 0.3,
        max_tokens: 500,
      });

      const content = response.choices[0]?.message?.content?.trim() ?? "";
      const usage = response.usage;
      const finishReason = response.choices[0]?.finish_reason;

      onLlmCall?.({
        scope: "terminology",
        model: modelName,
        request: logRequest,
        response: {
          content,
          finish_reason: finishReason,
          usage: usage ? { prompt_tokens: usage.prompt_tokens, completion_tokens: usage.completion_tokens, total_tokens: usage.total_tokens } : undefined,
        },
        durationMs: Date.now() - t0,
        timestamp,
      });

      if (!content) {
        logger.warn("术语提取返回空结果");
        return new Map();
      }

      const terminology = parseTerminologyMap(content);
      logger.info("术语表已生成", {
        count: terminology.size,
        preview: Array.from(terminology.entries()).slice(0, 5).map(([k, v]) => `${k} -> ${v}`).join(", "),
      });

      return terminology;
    } catch (err: any) {
      onLlmCall?.({
        scope: "terminology",
        model: modelName,
        request: logRequest,
        error: err?.message ?? String(err),
        durationMs: Date.now() - t0,
        timestamp,
      });
      const isTimeout = /timeout|timed out/i.test(err?.message ?? "");
      if (isTimeout && attempt === 1) {
        logger.warn("术语提取超时，正在重试一次", { error: err?.message });
        continue;
      }
      logger.warn("术语提取失败，将继续翻译但不使用术语表", { error: err?.message });
      return new Map();
    }
  }

  return new Map();
}
