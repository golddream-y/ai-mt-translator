/**
 * 波次执行器：按波分批翻译，每波内并发，波间顺序；每波合并术语到累计词表，下一波为各块注入选择后的术语。
 */

import type { TranslationConfig, TextChunk, TranslationResult, TranslationProgress, ProgressCallback, ChunkDebugEntry, LlmCallLogEntry } from "@/types/translation";
import type { AgentOrchestrator, TranslateOptions, StatusCallback, LogCallback } from "./orchestrator";
import { selectTermsForChunk, type SelectTermsOptions } from "./term-selector";

export interface WaveRunnerOptions {
  /** 每波块数，默认 20 */
  waveSize?: number;
  /** 单块术语选择器选项 */
  selectTermsOptions?: SelectTermsOptions;
  /** 每块翻译成功时回调（实时预览） */
  onChunkComplete?: (chunkId: string, translatedText: string, pageNumber?: number) => void;
  /** 每块完成时回调（复盘日志） */
  onChunkDebug?: (entry: ChunkDebugEntry) => void;
  /** 每次大模型请求/响应时回调（llm-calls.json） */
  onLlmCall?: (entry: LlmCallLogEntry) => void;
}

/**
 * 将本波解析出的术语合并进累计词表；冲突时保留首次（可扩展为频率优先）。
 */
function mergeTermsInto(
  accumulated: Map<string, string>,
  extracted: Array<{ source: string; target: string }>
): void {
  for (const { source, target } of extracted) {
    if (!source?.trim() || !target?.trim()) continue;
    if (accumulated.has(source)) continue;
    accumulated.set(source, target);
  }
}

/**
 * 波次翻译：分波调用 orchestrator，每波使用累计词表为各块生成注入术语并请求模型返回术语，合并后进入下一波。
 * 支持 progress/status/log 与取消 signal；progress 按全局 chunk 总数与已完成数上报。
 * 返回译文结果与本次累计术语表，供结果页展示或后续纠错。
 */
export async function runWaveTranslation(
  chunks: TextChunk[],
  config: TranslationConfig,
  orchestrator: AgentOrchestrator,
  onProgress: ProgressCallback,
  onStatus?: StatusCallback,
  onLog?: LogCallback,
  signal?: AbortSignal,
  options: WaveRunnerOptions = {}
): Promise<WaveTranslationResult> {
  const waveSize = Math.max(1, options.waveSize ?? 20);
  const selectOpts = options.selectTermsOptions ?? {};
  const totalChunks = chunks.length;
  const totalWaves = Math.ceil(totalChunks / waveSize);
  const accumulated = new Map<string, string>();
  const allResults: TranslationResult[] = [];

  onLog?.("info", `波次翻译开始：共 ${totalWaves} 波，每波最多 ${waveSize} 块，总计 ${totalChunks} 块`, {
    totalWaves,
    waveSize,
    totalChunks,
  });

  for (let waveStart = 0; waveStart < totalChunks; waveStart += waveSize) {
    if (signal?.aborted) break;

    const waveChunks = chunks.slice(waveStart, waveStart + waveSize);
    const waveIndex = Math.floor(waveStart / waveSize) + 1;
    onStatus?.(`第 ${waveIndex}/${totalWaves} 波翻译中（${waveChunks.length} 块）…`);
    onLog?.("info", `第 ${waveIndex}/${totalWaves} 波开始，本波 ${waveChunks.length} 块，当前累计词表 ${accumulated.size} 条`, {
      waveIndex,
      totalWaves,
      waveChunkCount: waveChunks.length,
      accumulatedTerms: accumulated.size,
    });

    const perChunkTerminology = new Map<string, Map<string, string>>();
    for (const chunk of waveChunks) {
      const termMap = selectTermsForChunk(accumulated, chunk.text, selectOpts);
      perChunkTerminology.set(chunk.id, termMap);
    }

    const translateOptions: TranslateOptions = {
      perChunkTerminology,
      returnTerms: true,
      onChunkComplete: options.onChunkComplete,
      onChunkDebug: options.onChunkDebug,
      onLlmCall: options.onLlmCall,
    };

    const progressOffset = waveStart;
    const wrappedProgress: ProgressCallback = (p) => {
      const done = progressOffset + p.completedChunks + p.failedChunks + (p.skippedChunks ?? 0);
      const global: TranslationProgress = {
        ...p,
        completedChunks: progressOffset + p.completedChunks,
        totalChunks,
        percentage: Math.min(100, Math.round((done / totalChunks) * 100)),
      };
      onProgress(global);
    };

    const waveResults = await orchestrator.translate(
      waveChunks,
      config,
      wrappedProgress,
      (s) => onStatus?.(`第 ${waveIndex}/${totalWaves} 波：${s}`),
      onLog,
      undefined,
      signal,
      translateOptions
    );

    const sizeBeforeWave = accumulated.size;
    for (const r of waveResults) {
      if (r.extractedTerms?.length) {
        mergeTermsInto(accumulated, r.extractedTerms);
      }
      allResults.push(r);
    }
    const waveNewTerms = accumulated.size - sizeBeforeWave;
    onLog?.("info", `第 ${waveIndex}/${totalWaves} 波完成，本波合并 ${waveNewTerms} 条新术语，累计词表 ${accumulated.size} 条`, {
      waveIndex,
      totalWaves,
      waveNewTerms,
      accumulatedTerms: accumulated.size,
    });
  }

  onLog?.("info", `波次翻译完成，累计术语 ${accumulated.size} 条`, {
    totalChunks: allResults.length,
    accumulatedTerms: accumulated.size,
  });
  return { results: allResults, terminology: accumulated };
}

export interface WaveTranslationResult {
  results: TranslationResult[];
  terminology: Map<string, string>;
}
