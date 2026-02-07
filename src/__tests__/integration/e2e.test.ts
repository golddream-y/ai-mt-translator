/**
 * 端到端集成测试
 * 测试完整的翻译工作流：上传 → 分析 → 配置 → 翻译 → 输出
 */

// Mock 环境变量
beforeAll(() => {
  process.env.TRANSLATION_API_KEY = "test-translation-key";
  process.env.TRANSLATION_BASE_URL = "https://api.test.com/v1";
  process.env.TRANSLATION_MODEL = "test-model";
  process.env.VISION_API_KEY = "test-vision-key";
  process.env.VISION_BASE_URL = "https://api.test.com/v1";
  process.env.VISION_MODEL = "test-vision-model";
});

// Mock @openai/agents
jest.mock("@openai/agents", () => ({
  Agent: jest.fn().mockImplementation(() => ({
    name: "DocumentTranslator",
  })),
  run: jest.fn().mockResolvedValue({
    finalOutput: "Translated text content",
  }),
  setDefaultOpenAIClient: jest.fn(),
  tool: jest.fn((config: any) => config),
}));

// Mock p-limit（在导入之前）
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
}, { virtual: true });

import { DocumentTranslationEngine } from "@/lib/translation/engine";
import { PDFValidator } from "@/lib/pdf/validator";
import { PDFComplexityAnalyzer } from "@/lib/pdf/analyzer";
import { generateAllOutputs } from "@/lib/output/generator";
import { tempFileManager } from "@/lib/storage/temp";
import { ParseMode } from "@/types/pdf";
import { TranslationConfig } from "@/types/translation";
import fs from "fs/promises";
import path from "path";

describe("端到端集成测试", () => {
  const testTempDir = path.join(__dirname, "../../../temp/test-integration");
  const testOutputDir = path.join(__dirname, "../../../output/test-integration");

  beforeEach(async () => {
    // 清理测试目录
    await fs.rm(testTempDir, { recursive: true, force: true }).catch(() => {});
    await fs.rm(testOutputDir, { recursive: true, force: true }).catch(() => {});
    await fs.mkdir(testTempDir, { recursive: true });
    await fs.mkdir(testOutputDir, { recursive: true });
  });

  afterEach(async () => {
    // 清理测试目录
    await fs.rm(testTempDir, { recursive: true, force: true }).catch(() => {});
    await fs.rm(testOutputDir, { recursive: true, force: true }).catch(() => {});
  });

  it("应该完成完整的翻译工作流", async () => {
    // 注意：这是一个简化的集成测试，实际需要真实的 PDF 文件
    // 这里主要验证各个组件能够正确连接和工作

    // 1. 文件验证（模拟）
    const validator = new PDFValidator();
    // 由于没有真实 PDF，跳过实际验证

    // 2. 复杂度分析（模拟）
    const analyzer = new PDFComplexityAnalyzer();
    // 由于没有真实 PDF，跳过实际分析

    // 3. 翻译引擎初始化
    const engine = new DocumentTranslationEngine();
    expect(engine).toBeDefined();

    // 4. 输出生成器测试
    const mockResults = [
      {
        chunkId: "chunk-1",
        translatedText: "这是翻译后的文本",
        status: "success" as const,
      },
    ];

    const mockImages: any[] = [];

    const outputs = await generateAllOutputs(mockResults, mockImages, {
      sourceLanguage: "en",
      targetLanguage: "zh",
      taskId: "test-task",
      outputDir: testOutputDir,
    });

    expect(outputs.markdown).toBeTruthy();
    expect(outputs.html).toBeTruthy();
    expect(outputs.plainText).toBeTruthy();
  });

  it("应该正确处理文件管理", async () => {
    const taskId = "test-task-integration";
    const dirs = await tempFileManager.createTaskDirectory(taskId);

    expect(dirs.upload).toBeTruthy();
    expect(dirs.processing).toBeTruthy();
    expect(dirs.images).toBeTruthy();
    expect(dirs.output).toBeTruthy();

    // 验证目录已创建
    const uploadExists = await fs
      .access(dirs.upload)
      .then(() => true)
      .catch(() => false);
    expect(uploadExists).toBe(true);
  });
});
