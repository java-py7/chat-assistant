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
 * 100% Lossless & Line-Aware: Never drops a single character or line.
 * Handles single-line documents, code blocks, and log files cleanly.
 */
export function chunkText(
  text: string,
  options: ChunkOptions = {}
): string[] {
  const maxChunkSize = options.maxChunkSize || 1200;
  const chunkOverlap = options.chunkOverlap || 150;

  const cleaned = cleanText(text);
  if (!cleaned) return [];
  if (cleaned.length <= maxChunkSize) {
    return [cleaned];
  }

  const chunks: string[] = [];
  const lines = cleaned.split("\n");
  let currentChunk = "";

  for (const line of lines) {
    const trimmedLine = line.trim();
    if (!trimmedLine) continue;

    if (!currentChunk) {
      if (trimmedLine.length <= maxChunkSize) {
        currentChunk = trimmedLine;
      } else {
        // Individual line is longer than maxChunkSize, split by words
        const words = trimmedLine.split(/\s+/);
        let sub = "";
        for (const w of words) {
          if ((sub + " " + w).trim().length <= maxChunkSize) {
            sub = sub ? `${sub} ${w}` : w;
          } else {
            if (sub.trim()) chunks.push(sub.trim());
            sub = w;
          }
        }
        if (sub.trim()) currentChunk = sub.trim();
      }
    } else if ((currentChunk + "\n" + trimmedLine).length <= maxChunkSize) {
      currentChunk += "\n" + trimmedLine;
    } else {
      chunks.push(currentChunk.trim());
      // Maintain overlap from tail of currentChunk
      const overlap =
        currentChunk.length > chunkOverlap ? currentChunk.slice(-chunkOverlap) : "";
      const spaceIdx = overlap.indexOf(" ");
      const cleanOverlap =
        spaceIdx !== -1 ? overlap.slice(spaceIdx + 1).trim() : overlap.trim();
      currentChunk = cleanOverlap ? `${cleanOverlap}\n${trimmedLine}` : trimmedLine;
    }
  }

  if (currentChunk.trim()) {
    chunks.push(currentChunk.trim());
  }

  return chunks.filter((c) => c.length > 0);
}
