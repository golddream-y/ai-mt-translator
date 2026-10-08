/**
 * 后处理器单元测试：页码删除、run-on 小节号修正、边界去重等
 */
import {
  postProcessTranslationResults,
  PostProcessOptions,
} from "@/lib/translation/post-processor";
import { TranslationResult } from "@/types/translation";

function successResult(translatedText: string, chunkId: string): TranslationResult {
  return {
    chunkId,
    status: "success",
    translatedText,
    sourceLanguage: "en",
    targetLanguage: "zh",
  };
}

describe("post-processor", () => {
  describe("removePageNumbers", () => {
    it("删除仅含数字的孤立行", () => {
      const results: TranslationResult[] = [
        successResult("第一段内容。\n34\n第二段内容。", "seg0_chunk0"),
      ];
      const out = postProcessTranslationResults(results, {
        removePageNumbers: true,
        fixRunOnSections: false,
        boundaryDedup: false,
      });
      expect(out[0].status).toBe("success");
      expect((out[0] as { translatedText: string }).translatedText).toBe(
        "第一段内容。\n第二段内容。"
      );
    });

    it("删除仅含数字+英文点的行", () => {
      const results: TranslationResult[] = [
        successResult("前文。\n83.\n后文。", "seg0_chunk0"),
      ];
      const out = postProcessTranslationResults(results, {
        removePageNumbers: true,
        fixRunOnSections: false,
        boundaryDedup: false,
      });
      expect((out[0] as { translatedText: string }).translatedText).toBe(
        "前文。\n后文。"
      );
    });

    it("不移除包含文字的行", () => {
      const results: TranslationResult[] = [
        successResult("第34页内容", "seg0_chunk0"),
      ];
      const out = postProcessTranslationResults(results, {
        removePageNumbers: true,
        boundaryDedup: false,
      });
      expect((out[0] as { translatedText: string }).translatedText).toBe(
        "第34页内容"
      );
    });
  });

  describe("fixRunOnSectionNumbers", () => {
    it("句末紧跟 94.1.2 时拆行并只保留小节号 1.2", () => {
      const results: TranslationResult[] = [
        successResult("什么是社会保障计划评估？94.1.2 什么是社会保障政策评估？", "seg0_chunk0"),
      ];
      const out = postProcessTranslationResults(results, {
        removePageNumbers: false,
        fixRunOnSections: true,
        boundaryDedup: false,
      });
      expect((out[0] as { translatedText: string }).translatedText).toContain(
        "？\n1.2 什么是"
      );
    });

    it("两小节号连写且后者像页码+小节时只保留小节", () => {
      const results: TranslationResult[] = [
        successResult(
          "8.1.1 什么是社会保障计划评估？94.1.2 什么是社会保障政策评估？",
          "seg0_chunk0"
        ),
      ];
      const out = postProcessTranslationResults(results, {
        removePageNumbers: false,
        fixRunOnSections: true,
        boundaryDedup: false,
      });
      const text = (out[0] as { translatedText: string }).translatedText;
      expect(text).toMatch(/\n1\.2\s/);
    });
  });

  describe("boundaryDedup", () => {
    it("相邻块首句与上一块末句相似时去重", () => {
      const results: TranslationResult[] = [
        successResult("第一段。第二段最后一句。", "seg0_chunk0"),
        successResult("第二段最后一句。第三段内容。", "seg0_chunk1"),
      ];
      const out = postProcessTranslationResults(results, {
        removePageNumbers: false,
        fixRunOnSections: false,
        boundaryDedup: true,
      });
      const t0 = (out[0] as { translatedText: string }).translatedText;
      const t1 = (out[1] as { translatedText: string }).translatedText;
      // 第二块开头若与第一块末尾重复，应被去掉或缩短
      expect(t0).toContain("最后一句");
      expect(t1).not.toMatch(/^第二段最后一句。第二段最后一句/);
    });
  });
});
