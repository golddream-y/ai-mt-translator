/**
 * 自动领域摘要
 * 根据文档首尾若干 chunk 的原文，用一次模型调用生成领域/主题/术语风格描述，供翻译 prompt 使用
 */

import OpenAI from "openai";
import { TextChunk } from "@/types/translation";
import { TranslationConfig } from "@/types/translation";
import { logger } from "@/lib/errors/logger";

const HEAD_TAIL_CHARS = 2000;
const DOMAIN_SUMMARY_PROMPT = `请根据以下文档的开头与结尾摘录，用 1–2 句话概括该文档的领域、主题和主要术语风格（如：社会保障、政策研究、统计与精算等），用于后续翻译时的领域上下文。只输出概括内容，不要输出摘录本身。`;

/**
 * 从 chunks 取首尾文本（各最多 HEAD_TAIL_CHARS 字）
 */
function sampleHeadAndTail(chunks: TextChunk[], maxChars: number = HEAD_TAIL_CHARS): string {
  if (chunks.length === 0) return "";
  let head = "";
  let tail = "";
  for (let i = 0; i < chunks.length && head.length < maxChars; i++) {
    head += chunks[i].text;
    if (head.length > maxChars) head = head.slice(0, maxChars);
  }
  for (let i = chunks.length - 1; i >= 0 && tail.length < maxChars; i--) {
    tail = chunks[i].text + tail;
    if (tail.length > maxChars) tail = tail.slice(-maxChars);
  }
  return `【文档开头摘录】\n${head}\n\n【文档结尾摘录】\n${tail}`;
}

/**
 * 根据首尾 chunk 原文生成领域摘要（1–2 句话）。失败时返回空字符串，调用方回退到用户领域。
 */
export async function generateDomainSummary(
  chunks: TextChunk[],
  config: TranslationConfig
): Promise<string> {
  if (chunks.length === 0) return "";

  const sample = sampleHeadAndTail(chunks);
  if (!sample.trim()) return "";

  const openai = new OpenAI({
    apiKey: config.translationModel.apiKey,
    baseURL: config.translationModel.baseURL,
    timeout: 30 * 1000,
    maxRetries: 0,
  });
  const modelName = config.translationModel.modelName;

  try {
    const response = await openai.chat.completions.create({
      model: modelName,
      messages: [
        { role: "system", content: DOMAIN_SUMMARY_PROMPT },
        { role: "user", content: sample },
      ],
      temperature: 0.3,
      max_tokens: 200,
    });

    const content = response.choices[0]?.message?.content?.trim() ?? "";
    if (content) {
      logger.info("自动领域摘要已生成", { length: content.length, preview: content.slice(0, 80) });
    }
    return content;
  } catch (err: any) {
    logger.warn("自动领域摘要失败，将使用用户填写的领域", { error: err?.message });
    return "";
  }
}
