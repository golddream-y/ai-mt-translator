/**
 * 智能文本分块器
 * 将提取的文本智能分割为适合翻译的块，保持段落完整性和上下文重叠
 */

import { TextChunk, ChunkOptions } from "@/types/translation";

export interface TextChunker {
  chunk(text: string, options: ChunkOptions): TextChunk[];
}

export class SmartTextChunker implements TextChunker {
  /**
   * 将文本分割为块
   */
  chunk(text: string, options: ChunkOptions): TextChunk[] {
    const chunks: TextChunk[] = [];
    
    if (!text || text.trim().length === 0) {
      return chunks;
    }

    // 1. 按段落分割（双换行符或更多）
    const paragraphs = this.splitIntoParagraphs(text);
    
    let currentChunk = "";
    let startIndex = 0;
    let chunkId = 0;

    for (let i = 0; i < paragraphs.length; i++) {
      const paragraph = paragraphs[i];
      const paragraphWithSeparator = i > 0 ? "\n\n" + paragraph : paragraph;
      
      // 检查单个段落是否超过最大大小
      if (paragraph.length > options.maxSize) {
        // 单个段落就超过最大大小，需要先处理当前块，然后分割这个段落
        if (currentChunk.length >= options.minSize) {
          const chunkEndIndex = startIndex + currentChunk.length;
          chunks.push({
            id: `chunk_${chunkId++}`,
            text: currentChunk,
            startIndex,
            endIndex: chunkEndIndex,
          });
          const overlapText = this.getOverlapText(currentChunk, options.overlap);
          startIndex = chunkEndIndex - overlapText.length;
          currentChunk = overlapText;
        }
        
        // 在句子边界分割这个超长段落
        const sentenceChunks = this.splitBySentences(
          paragraphWithSeparator,
          options.minSize,
          options.maxSize
        );
        
        for (let j = 0; j < sentenceChunks.length; j++) {
          const sentenceChunk = sentenceChunks[j];
          const potentialChunk = currentChunk + sentenceChunk;
          
          if (potentialChunk.length <= options.maxSize) {
            currentChunk = potentialChunk;
          } else {
            if (currentChunk.length >= options.minSize) {
              const chunkEndIndex = startIndex + currentChunk.length;
              chunks.push({
                id: `chunk_${chunkId++}`,
                text: currentChunk,
                startIndex,
                endIndex: chunkEndIndex,
              });
              const overlapText = this.getOverlapText(currentChunk, options.overlap);
              startIndex = chunkEndIndex - overlapText.length;
              currentChunk = overlapText + sentenceChunk;
            } else {
              currentChunk = potentialChunk;
              // 如果仍然超过最大大小，强制分割
              if (currentChunk.length > options.maxSize * 1.5) {
                const forcedChunk = currentChunk.slice(0, options.maxSize);
                const remaining = currentChunk.slice(options.maxSize);
                const chunkEndIndex = startIndex + forcedChunk.length;
                chunks.push({
                  id: `chunk_${chunkId++}`,
                  text: forcedChunk,
                  startIndex,
                  endIndex: chunkEndIndex,
                });
                const overlapText = this.getOverlapText(forcedChunk, options.overlap);
                startIndex = chunkEndIndex - overlapText.length;
                currentChunk = overlapText + remaining;
              }
            }
          }
        }
      } else {
        // 段落大小正常，正常处理
        const potentialChunk = currentChunk + paragraphWithSeparator;
        
        if (potentialChunk.length <= options.maxSize) {
          currentChunk = potentialChunk;
        } else {
          // 需要创建新块
          if (currentChunk.length >= options.minSize) {
            const chunkEndIndex = startIndex + currentChunk.length;
            chunks.push({
              id: `chunk_${chunkId++}`,
              text: currentChunk,
              startIndex,
              endIndex: chunkEndIndex,
            });
            const overlapText = this.getOverlapText(currentChunk, options.overlap);
            startIndex = chunkEndIndex - overlapText.length;
            currentChunk = overlapText + paragraphWithSeparator;
          } else {
            currentChunk = potentialChunk;
          }
        }
      }
    }

    // 添加最后一个块
    if (currentChunk.length > 0) {
      chunks.push({
        id: `chunk_${chunkId++}`,
        text: currentChunk,
        startIndex,
        endIndex: startIndex + currentChunk.length,
      });
    }

    return chunks;
  }

  /**
   * 将文本分割为段落
   */
  private splitIntoParagraphs(text: string): string[] {
    // 使用双换行符或更多作为段落分隔符
    return text.split(/\n\n+/).filter((p) => p.trim().length > 0);
  }

  /**
   * 在句子边界分割文本
   */
  private splitBySentences(
    text: string,
    minSize: number,
    maxSize: number
  ): string[] {
    const chunks: string[] = [];
    
    // 使用正则表达式分割句子（句号、问号、感叹号后跟空格或换行）
    const sentenceRegex = /([.!?]+\s+)/g;
    const sentences: string[] = [];
    let lastIndex = 0;
    let match;

    while ((match = sentenceRegex.exec(text)) !== null) {
      const sentenceEnd = match.index + match[0].length;
      sentences.push(text.slice(lastIndex, sentenceEnd));
      lastIndex = sentenceEnd;
    }

    // 添加最后一部分
    if (lastIndex < text.length) {
      sentences.push(text.slice(lastIndex));
    }

    // 将句子组合成块
    let currentChunk = "";
    for (const sentence of sentences) {
      if (currentChunk.length + sentence.length <= maxSize) {
        currentChunk += sentence;
      } else {
        if (currentChunk.length >= minSize) {
          chunks.push(currentChunk);
          currentChunk = sentence;
        } else {
          // 如果当前块太小，继续添加句子（即使超过最大大小）
          currentChunk += sentence;
          if (currentChunk.length > maxSize * 1.5) {
            // 如果超过太多，强制分割
            chunks.push(currentChunk);
            currentChunk = "";
          }
        }
      }
    }

    if (currentChunk.length > 0) {
      chunks.push(currentChunk);
    }

    return chunks;
  }

  /**
   * 获取重叠文本（从文本末尾取指定长度的文本，尽量在句子边界）
   */
  private getOverlapText(text: string, overlapSize: number): string {
    if (text.length <= overlapSize) {
      return text;
    }

    // 从末尾取 overlapSize 个字符
    const overlapText = text.slice(-overlapSize);

    // 尝试在句子边界处截断
    const sentenceEndMatch = overlapText.match(/[.!?]+\s+/);
    if (sentenceEndMatch && sentenceEndMatch.index !== undefined) {
      // 找到句子边界，从句子结束后开始
      return overlapText.slice(sentenceEndMatch.index + sentenceEndMatch[0].length);
    }

    // 如果没有找到句子边界，尝试在单词边界处截断
    const wordBoundaryMatch = overlapText.match(/\s+\S/);
    if (wordBoundaryMatch && wordBoundaryMatch.index !== undefined) {
      return overlapText.slice(wordBoundaryMatch.index + 1);
    }

    // 如果都没有，直接返回
    return overlapText;
  }
}
