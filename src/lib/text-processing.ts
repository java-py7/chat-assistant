export interface ChunkOptions {
  maxChunkSize?: number;
  chunkOverlap?: number;
}

export function cleanText(rawText: string): string {
  if (!rawText) return "";
  return rawText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\t/g, " ")
    .replace(/[ \u00A0]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Splits text into semantic chunks with overlap.
 * Uses paragraph and sentence boundaries for coherent knowledge units.
 */
export function chunkText(
  text: string,
  options: ChunkOptions = {}
): string[] {
  const maxChunkSize = options.maxChunkSize || 750;
  const chunkOverlap = options.chunkOverlap || 100;

  const cleaned = cleanText(text);
  if (!cleaned) return [];
  if (cleaned.length <= maxChunkSize) {
    return [cleaned];
  }

  const chunks: string[] = [];
  // Split primarily on paragraph breaks
  const paragraphs = cleaned.split(/\n\s*\n/);
  let currentChunk = "";

  for (const para of paragraphs) {
    const trimmedPara = para.trim();
    if (!trimmedPara) continue;

    // If paragraph itself fits into current chunk
    if ((currentChunk + "\n\n" + trimmedPara).trim().length <= maxChunkSize) {
      currentChunk = currentChunk ? `${currentChunk}\n\n${trimmedPara}` : trimmedPara;
    } else {
      // If current chunk has content, push it
      if (currentChunk.trim().length > 0) {
        chunks.push(currentChunk.trim());
        // Create overlap from the end of current chunk
        const overlapText = getOverlapText(currentChunk, chunkOverlap);
        currentChunk = overlapText;
      }

      // If the paragraph itself is longer than maxChunkSize, split by sentences
      if (trimmedPara.length > maxChunkSize) {
        const sentences = splitIntoSentences(trimmedPara);
        for (const sentence of sentences) {
          if ((currentChunk + " " + sentence).trim().length <= maxChunkSize) {
            currentChunk = currentChunk ? `${currentChunk} ${sentence}` : sentence;
          } else {
            if (currentChunk.trim().length > 0) {
              chunks.push(currentChunk.trim());
              currentChunk = getOverlapText(currentChunk, chunkOverlap);
            }
            // If single sentence is still larger than maxChunkSize, force split by words
            if (sentence.length > maxChunkSize) {
              const words = sentence.split(" ");
              for (const word of words) {
                if ((currentChunk + " " + word).length <= maxChunkSize) {
                  currentChunk = currentChunk ? `${currentChunk} ${word}` : word;
                } else {
                  if (currentChunk.trim()) chunks.push(currentChunk.trim());
                  currentChunk = word;
                }
              }
            } else {
              currentChunk = currentChunk ? `${currentChunk} ${sentence}` : sentence;
            }
          }
        }
      } else {
        currentChunk = currentChunk ? `${currentChunk}\n\n${trimmedPara}` : trimmedPara;
      }
    }
  }

  if (currentChunk.trim().length > 0) {
    chunks.push(currentChunk.trim());
  }

  // Filter out any tiny degenerate chunks
  return chunks.filter((c) => c.length >= 20);
}

function getOverlapText(text: string, overlapSize: number): string {
  if (text.length <= overlapSize) return text;
  const slice = text.slice(-overlapSize);
  // Try to find a whitespace boundary so we don't cut words in half
  const spaceIndex = slice.indexOf(" ");
  if (spaceIndex !== -1 && spaceIndex < slice.length - 1) {
    return slice.slice(spaceIndex + 1);
  }
  return slice;
}

function splitIntoSentences(text: string): string[] {
  // Regex that splits on .!? followed by whitespace and a capital letter or end of line
  const matches = text.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g);
  if (!matches) return [text];
  return matches.map((s) => s.trim()).filter(Boolean);
}
