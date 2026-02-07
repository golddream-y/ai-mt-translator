/**
 * AgentOrchestrator 属性测试
 * 测试翻译进度、并发控制、取消机制等属性
 */

import { TranslationAgentOrchestrator } from "../orchestrator";
import { TranslationConfig, TextChunk, TranslationProgress } from "@/types/translation";
import { ParseMode } from "@/types/pdf";
import * as fc from "fast-check";

// Mock @openai/agents
jest.mock("@openai/agents", () => ({
  Agent: jest.fn().mockImplementation(() => ({
    name: "DocumentTranslator",
  })),
  run: jest.fn().mockResolvedValue({
    finalOutput: "Translated text",
  }),
  setDefaultOpenAIClient: jest.fn(),
  tool: jest.fn((config: any) => config),
}));

// Mock p-limit
jest.mock("p-limit", () => {
  return jest.fn((concurrency: number) => {
    const queue: Array<() => Promise<any>> = [];
    let active = 0;

    const limit = (fn: () => Promise<any>) => {
      return new Promise((resolve, reject) => {
        const run = () => {
          active++;
          fn()
            .then((val) => {
              resolve(val);
              active--;
              if (queue.length > 0 && active < concurrency) {
                queue.shift()!();
              }
            })
            .catch((err) => {
              reject(err);
              active--;
              if (queue.length > 0 && active < concurrency) {
                queue.shift()!();
              }
            });
        };

        if (active < concurrency) {
          run();
        } else {
          queue.push(run);
        }
      });
    };

    (limit as any).activeCount = 0;
    (limit as any).pendingCount = 0;
    (limit as any).concurrency = concurrency;

    return limit;
  });
});

describe("TranslationAgentOrchestrator", () => {
  const createMockConfig = (): TranslationConfig => ({
    sourceLanguage: "en",
    targetLanguage: "zh",
    domainContext: "技术文档",
    parseMode: ParseMode.AUTO,
    translationModel: {
      baseURL: "https://api.openai.com/v1",
      apiKey: "test-key",
      modelName: "gpt-4",
    },
    visionModel: {
      baseURL: "https://api.openai.com/v1",
      apiKey: "test-key",
      modelName: "gpt-4-vision",
    },
    concurrency: 3,
    maxRetries: 3,
    chunkOptions: {
      minSize: 2000,
      maxSize: 3000,
      overlap: 200,
    },
  });

  const createMockChunk = (id: string, text: string, pageNumber?: number): TextChunk => ({
    id,
    text,
    startIndex: 0,
    endIndex: text.length,
    pageNumber,
  });

  describe("翻译进度属性", () => {
    it("属性 1: 进度百分比在 0-100 之间", async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 100 }).map((n) => n), // 块数量
          async (chunkCount) => {
            const orchestrator = new TranslationAgentOrchestrator();
            const config = createMockConfig();
            const chunks = Array.from({ length: chunkCount }, (_, i) =>
              createMockChunk(`chunk-${i}`, `Text chunk ${i}`, i + 1)
            );

            const progressHistory: TranslationProgress[] = [];
            const onProgress = (progress: TranslationProgress) => {
              progressHistory.push(progress);
            };

            await orchestrator.translate(chunks, config, onProgress);

            // 验证所有进度记录的百分比都在 0-100 之间
            progressHistory.forEach((progress) => {
              expect(progress.percentage).toBeGreaterThanOrEqual(0);
              expect(progress.percentage).toBeLessThanOrEqual(100);
            });
          }
        ),
        { numRuns: 10 }
      );
    });

    it("属性 2: 完成的块数不超过总块数", async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 50 }).map((n) => n),
          async (chunkCount) => {
            const orchestrator = new TranslationAgentOrchestrator();
            const config = createMockConfig();
            const chunks = Array.from({ length: chunkCount }, (_, i) =>
              createMockChunk(`chunk-${i}`, `Text chunk ${i}`)
            );

            const progressHistory: TranslationProgress[] = [];
            const onProgress = (progress: TranslationProgress) => {
              progressHistory.push(progress);
            };

            await orchestrator.translate(chunks, config, onProgress);

            progressHistory.forEach((progress) => {
              expect(progress.completedChunks).toBeLessThanOrEqual(progress.totalChunks);
              expect(progress.completedChunks).toBeGreaterThanOrEqual(0);
            });
          }
        ),
        { numRuns: 10 }
      );
    });

    it("属性 3: 最终进度为 100%", async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 20 }).map((n) => n),
          async (chunkCount) => {
            const orchestrator = new TranslationAgentOrchestrator();
            const config = createMockConfig();
            const chunks = Array.from({ length: chunkCount }, (_, i) =>
              createMockChunk(`chunk-${i}`, `Text chunk ${i}`)
            );

            const progressHistory: TranslationProgress[] = [];
            const onProgress = (progress: TranslationProgress) => {
              progressHistory.push(progress);
            };

            await orchestrator.translate(chunks, config, onProgress);

            const finalProgress = progressHistory[progressHistory.length - 1];
            expect(finalProgress.percentage).toBe(100);
            expect(finalProgress.completedChunks).toBe(chunkCount);
            expect(finalProgress.totalChunks).toBe(chunkCount);
          }
        ),
        { numRuns: 10 }
      );
    });

    it("属性 4: ETA 非负", async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 20 }).map((n) => n),
          async (chunkCount) => {
            const orchestrator = new TranslationAgentOrchestrator();
            const config = createMockConfig();
            const chunks = Array.from({ length: chunkCount }, (_, i) =>
              createMockChunk(`chunk-${i}`, `Text chunk ${i}`)
            );

            const progressHistory: TranslationProgress[] = [];
            const onProgress = (progress: TranslationProgress) => {
              progressHistory.push(progress);
            };

            await orchestrator.translate(chunks, config, onProgress);

            progressHistory.forEach((progress) => {
              expect(progress.eta).toBeGreaterThanOrEqual(0);
            });
          }
        ),
        { numRuns: 10 }
      );
    });
  });

  describe("并发控制属性", () => {
    it("属性 5: 并发数不超过配置值", async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10 }).map((n) => n), // 并发数
          fc.integer({ min: 5, max: 20 }).map((n) => n), // 块数量
          async (concurrency, chunkCount) => {
            const orchestrator = new TranslationAgentOrchestrator();
            const config = createMockConfig();
            config.concurrency = concurrency;

            const chunks = Array.from({ length: chunkCount }, (_, i) =>
              createMockChunk(`chunk-${i}`, `Text chunk ${i}`)
            );

            // 跟踪同时运行的任务数
            let activeTasks = 0;
            let maxConcurrent = 0;

            // Mock run 函数来跟踪并发
            const { run } = require("@openai/agents");
            const originalRun = run;
            run.mockImplementation(async () => {
              activeTasks++;
              maxConcurrent = Math.max(maxConcurrent, activeTasks);
              await new Promise((resolve) => setTimeout(resolve, 10));
              activeTasks--;
              return { finalOutput: "Translated" };
            });

            await orchestrator.translate(chunks, config, () => {});

            // 验证最大并发数不超过配置值
            expect(maxConcurrent).toBeLessThanOrEqual(concurrency);
          }
        ),
        { numRuns: 5 }
      );
    });
  });

  describe("取消机制属性", () => {
    it("属性 6: 取消后不再处理新任务", async () => {
      const orchestrator = new TranslationAgentOrchestrator();
      const config = createMockConfig();
      const chunks = Array.from({ length: 10 }, (_, i) =>
        createMockChunk(`chunk-${i}`, `Text chunk ${i}`)
      );

      let processedCount = 0;

      // Mock run 函数
      const { run } = require("@openai/agents");
      run.mockImplementation(async () => {
        processedCount++;
        await new Promise((resolve) => setTimeout(resolve, 50));
        return { finalOutput: "Translated" };
      });

      // 启动翻译
      const translatePromise = orchestrator.translate(chunks, config, () => {});

      // 等待一些任务开始后取消
      await new Promise((resolve) => setTimeout(resolve, 100));
      orchestrator.cancel();

      await translatePromise;

      // 验证有任务被跳过
      const results = await translatePromise;
      const skippedCount = results.filter((r) => r.status === "skipped").length;
      expect(skippedCount).toBeGreaterThan(0);
    });
  });

  describe("结果完整性属性", () => {
    it("属性 7: 返回结果数量等于输入块数量", async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 30 }).map((n) => n),
          async (chunkCount) => {
            const orchestrator = new TranslationAgentOrchestrator();
            const config = createMockConfig();
            const chunks = Array.from({ length: chunkCount }, (_, i) =>
              createMockChunk(`chunk-${i}`, `Text chunk ${i}`)
            );

            const results = await orchestrator.translate(chunks, config, () => {});

            expect(results.length).toBe(chunkCount);
            expect(results.every((r) => r.chunkId)).toBe(true);
          }
        ),
        { numRuns: 10 }
      );
    });

    it("属性 8: 每个结果都有唯一 chunkId", async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 2, max: 20 }).map((n) => n),
          async (chunkCount) => {
            const orchestrator = new TranslationAgentOrchestrator();
            const config = createMockConfig();
            const chunks = Array.from({ length: chunkCount }, (_, i) =>
              createMockChunk(`chunk-${i}`, `Text chunk ${i}`)
            );

            const results = await orchestrator.translate(chunks, config, () => {});

            const chunkIds = results.map((r) => r.chunkId);
            const uniqueIds = new Set(chunkIds);
            expect(uniqueIds.size).toBe(chunkCount);
          }
        ),
        { numRuns: 10 }
      );
    });
  });
});
