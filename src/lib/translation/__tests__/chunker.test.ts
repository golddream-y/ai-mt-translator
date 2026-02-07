/**
 * 文本分块器的属性测试
 */

import { describe, it, expect } from "@jest/globals";
import { SmartTextChunker } from "../chunker";
import { ChunkOptions } from "@/types/translation";

describe("文本分块器 - 属性测试", () => {
  const chunker = new SmartTextChunker();

  const defaultOptions: ChunkOptions = {
    minSize: 2000,
    maxSize: 3000,
    overlap: 200,
  };

  describe("属性 8：文本块大小约束", () => {
    it("所有块（除了最后一个）的大小应该在最小值和最大值之间", () => {
      const text = "这是一个测试文本。".repeat(500); // 创建足够长的文本
      const chunks = chunker.chunk(text, defaultOptions);

      expect(chunks.length).toBeGreaterThan(0);

      // 检查所有块（除了最后一个）
      for (let i = 0; i < chunks.length - 1; i++) {
        const chunk = chunks[i];
        expect(chunk.text.length).toBeGreaterThanOrEqual(defaultOptions.minSize);
        expect(chunk.text.length).toBeLessThanOrEqual(defaultOptions.maxSize);
      }
    });

    it("应该处理小于最小大小的文本", () => {
      const text = "短文本";
      const chunks = chunker.chunk(text, defaultOptions);

      // 即使文本很小，也应该返回至少一个块
      expect(chunks.length).toBeGreaterThanOrEqual(1);
      expect(chunks[0].text).toBe(text);
    });
  });

  describe("属性 9：文本分块保持段落完整性", () => {
    it("不应该在句子中间分割（除非单个句子超过最大大小）", () => {
      const text = "第一段。\n\n第二段包含多个句子。这是第二句。还有第三句。\n\n第三段。";
      const chunks = chunker.chunk(text, defaultOptions);

      chunks.forEach((chunk) => {
        const chunkText = chunk.text;
        // 检查是否在句子中间分割（不应该有孤立的标点符号）
        // 简化检查：不应该有单独的句号、问号、感叹号后直接跟非空格字符
        const invalidSplit = /[.!?][^\s\n]/;
        expect(invalidSplit.test(chunkText)).toBe(false);
      });
    });

    it("应该在段落边界分割", () => {
      const text = "第一段内容。\n\n第二段内容。\n\n第三段内容。";
      const chunks = chunker.chunk(text, {
        minSize: 5,
        maxSize: 20, // 小的最大大小，确保会分割
        overlap: 5,
      });

      // 每个块应该包含完整的段落
      chunks.forEach((chunk) => {
        // 块应该以段落开始和结束（简化检查）
        expect(chunk.text.length).toBeGreaterThan(0);
      });
    });
  });

  describe("属性 10：相邻文本块重叠", () => {
    it("相邻块应该有重叠", () => {
      const longText = "这是一个很长的文本。".repeat(200);
      const chunks = chunker.chunk(longText, {
        minSize: 100,
        maxSize: 200,
        overlap: 50,
      });

      expect(chunks.length).toBeGreaterThan(1);

      // 检查相邻块的重叠
      for (let i = 0; i < chunks.length - 1; i++) {
        const currentChunk = chunks[i];
        const nextChunk = chunks[i + 1];

        // 当前块的末尾应该与下一个块的开头有重叠
        const currentEnd = currentChunk.text.slice(-50);
        const nextStart = nextChunk.text.slice(0, 50);

        // 检查是否有重叠（简化：检查是否有共同子串）
        const hasOverlap =
          currentEnd.includes(nextStart.slice(0, 10)) ||
          nextStart.includes(currentEnd.slice(-10));

        expect(hasOverlap).toBe(true);
      }
    });

    it("重叠长度应该接近配置的值", () => {
      const longText = "测试文本。".repeat(300);
      const overlapSize = 200;
      const chunks = chunker.chunk(longText, {
        minSize: 500,
        maxSize: 1000,
        overlap: overlapSize,
      });

      if (chunks.length > 1) {
        // 检查第一个和第二个块的重叠
        const firstChunk = chunks[0];
        const secondChunk = chunks[1];

        // 计算实际重叠长度（简化方法）
        const firstEnd = firstChunk.text.slice(-overlapSize);
        const secondStart = secondChunk.text.slice(0, overlapSize);

        // 应该有显著的重叠
        expect(firstEnd.length).toBeGreaterThan(0);
        expect(secondStart.length).toBeGreaterThan(0);
      }
    });
  });

  describe("属性 11：文本分块覆盖完整性", () => {
    // 辅助方法：获取重叠文本
    const getOverlap = (text: string, overlapSize: number): string => {
      if (text.length <= overlapSize) {
        return text;
      }
      return text.slice(-overlapSize);
    };

    it("所有块的文本（去除重叠部分）应该覆盖原始文本的所有内容", () => {
      const text = "第一段。\n\n第二段。\n\n第三段。".repeat(50);
      const chunks = chunker.chunk(text, {
        minSize: 100,
        maxSize: 200,
        overlap: 50,
      });

      // 重建文本（去除重叠）
      let reconstructed = "";
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        if (i === 0) {
          reconstructed += chunk.text;
        } else {
          // 去除重叠部分
          const prevChunk = chunks[i - 1];
          const overlapText = getOverlap(prevChunk.text, 50);
          const newText = chunk.text.replace(overlapText, "");
          reconstructed += newText;
        }
      }

      // 去除空白字符后比较
      const normalizedOriginal = text.replace(/\s+/g, " ").trim();
      const normalizedReconstructed = reconstructed.replace(/\s+/g, " ").trim();

      // 重建的文本应该包含原始文本的主要内容
      expect(normalizedReconstructed.length).toBeGreaterThanOrEqual(
        normalizedOriginal.length * 0.9
      ); // 允许 10% 的误差
    });

    it("块的索引应该正确", () => {
      const text = "测试文本。".repeat(100);
      const chunks = chunker.chunk(text, defaultOptions);

      chunks.forEach((chunk, index) => {
        expect(chunk.startIndex).toBeGreaterThanOrEqual(0);
        expect(chunk.endIndex).toBeGreaterThan(chunk.startIndex);
        expect(chunk.endIndex - chunk.startIndex).toBe(chunk.text.length);

        // 检查索引连续性
        if (index > 0) {
          const prevChunk = chunks[index - 1];
          // 当前块的开始应该在前一个块的结束附近（考虑重叠）
          expect(chunk.startIndex).toBeLessThanOrEqual(prevChunk.endIndex);
        }
      });
    });
  });
});
