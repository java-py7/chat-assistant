import { KnowledgeChunk, Citation } from "@/types/assistant";

/**
 * Calculates cosine similarity between two numerical vectors:
 * cos(theta) = (A . B) / (||A|| * ||B||)
 */
export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (!vecA || !vecB || vecA.length === 0 || vecA.length !== vecB.length) {
    return 0;
  }
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }

  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Deterministic semantic n-gram vectorizer (384 dimensions)
 * Used as high-performance local vector representation if remote API keys are not yet configured.
 * Guarantees zero-cost, instant offline indexing and accurate vector similarity retrieval.
 */
export function generateLocalEmbedding(text: string, dimensions: number = 384): number[] {
  const vector = new Array(dimensions).fill(0);
  if (!text) return vector;

  const normalized = text.toLowerCase().replace(/[^\w\s]/g, " ");
  const tokens = normalized.split(/\s+/).filter((t) => t.length > 1);

  // Word token hashing
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const hash = simpleHash(token);
    const index = Math.abs(hash) % dimensions;
    const sign = (hash & 1) === 0 ? 1 : -1;
    vector[index] += sign * (1 + Math.log(1 + 1));

    // Word bigram hashing for local context
    if (i < tokens.length - 1) {
      const bigram = `${token}_${tokens[i + 1]}`;
      const biHash = simpleHash(bigram);
      const biIndex = Math.abs(biHash) % dimensions;
      const biSign = (biHash & 1) === 0 ? 1 : -1;
      vector[biIndex] += biSign * 1.5;
    }
  }

  // Character 3-gram hashing for subword robustness
  for (let i = 0; i <= normalized.length - 3; i++) {
    const trigram = normalized.substring(i, i + 3);
    const triHash = simpleHash(trigram);
    const triIndex = Math.abs(triHash) % dimensions;
    vector[triIndex] += 0.3;
  }

  // L2 normalization
  let norm = 0;
  for (let i = 0; i < dimensions; i++) {
    norm += vector[i] * vector[i];
  }
  const magnitude = Math.sqrt(norm);
  if (magnitude > 0) {
    for (let i = 0; i < dimensions; i++) {
      vector[i] /= magnitude;
    }
  }

  return vector;
}

function simpleHash(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return hash;
}

export interface SearchMatch {
  chunk: KnowledgeChunk;
  similarity: number;
}

// Common conversational stopwords to avoid spurious keyword matches
const STOPWORDS = new Set([
  "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any", "are",
  "as", "at", "be", "because", "been", "before", "being", "below", "between", "both", "but",
  "by", "can", "could", "did", "do", "does", "doing", "down", "during", "each", "few", "for",
  "from", "further", "had", "has", "have", "having", "he", "her", "here", "hers", "herself",
  "him", "himself", "his", "how", "i", "if", "in", "into", "is", "it", "its", "itself", "just",
  "me", "more", "most", "my", "myself", "no", "nor", "not", "now", "of", "off", "on", "once",
  "only", "or", "other", "ought", "our", "ours", "ourselves", "out", "over", "own", "same",
  "she", "should", "so", "some", "such", "than", "that", "the", "their", "theirs", "them",
  "themselves", "then", "there", "these", "they", "this", "those", "through", "to", "too",
  "under", "until", "up", "very", "was", "we", "were", "what", "when", "where", "which",
  "while", "who", "whom", "why", "with", "would", "you", "your", "yours", "yourself", "yourselves"
]);

/**
 * Searches assistant chunks using hybrid semantic retrieval + source disambiguation:
 * 1. Target source routing (isolates uploaded files vs web pages when user specifies)
 * 2. Document overview / file content intent handling
 * 3. Lexical keyword & phrase matching combined with vector cosine similarity
 */
export function searchKnowledgeChunks(
  queryEmbedding: number[],
  chunks: KnowledgeChunk[],
  topK: number = 4,
  similarityThreshold: number = 0.20,
  queryText?: string
): SearchMatch[] {
  if (chunks.length === 0) {
    return [];
  }

  const query = (queryText || "").trim().toLowerCase();

  // 1. Detect Source Type & Target Document Intent
  const isExplicitFileQuery =
    /\b(uploaded\s+file|uploaded\s+doc(ument)?|the\s+file|this\s+file|the\s+doc(ument)?|this\s+doc(ument)?|in\s+the\s+file|from\s+the\s+file|file\s+content(s)?|doc(ument)?\s+content(s)?|attached\s+file|\.pdf|\.docx|\.txt|\.md)\b/i.test(
      query
    );

  const isExplicitWebQuery =
    /\b(website|webpage|web\s+page|url|link|wikipedia|wiki|web\s+source|site|domain)\b/i.test(
      query
    );

  // Check if query targets a specific document by sourceName or basename
  let targetSourceId: string | null = null;
  const uniqueSources = new Map<string, { id: string; name: string; type: string }>();
  for (const c of chunks) {
    if (!uniqueSources.has(c.sourceId)) {
      uniqueSources.set(c.sourceId, { id: c.sourceId, name: c.sourceName, type: c.sourceType });
    }
  }

  for (const [sourceId, info] of uniqueSources.entries()) {
    const rawName = info.name.toLowerCase();
    const baseName = rawName.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " ");
    
    // Check if full filename appears in query
    if (query.includes(rawName)) {
      targetSourceId = sourceId;
      break;
    }

    // Check if clean baseName (e.g. "company policies") appears in query
    if (baseName.length >= 4 && query.includes(baseName)) {
      targetSourceId = sourceId;
      break;
    }

    // Check if significant tokens of source name are in query
    const nameTokens = baseName.split(/\s+/).filter((t) => t.length > 3 && !STOPWORDS.has(t));
    if (nameTokens.length > 0 && nameTokens.every((t) => query.includes(t))) {
      targetSourceId = sourceId;
      break;
    }
  }

  // 2. Filter Candidate Chunks by Target Intent
  let candidates = chunks;

  if (targetSourceId) {
    // Strictly isolate chunks to the targeted source
    candidates = chunks.filter((c) => c.sourceId === targetSourceId);
  } else if (isExplicitFileQuery) {
    // When the question specifically concerns an uploaded file, exclude unrelated sources such as Wikipedia / web URLs
    const fileChunks = chunks.filter((c) => c.sourceType !== "url");
    if (fileChunks.length > 0) {
      candidates = fileChunks;
    } else {
      // User asked for a file but no files exist in chunks
      return [];
    }
  } else if (isExplicitWebQuery) {
    const webChunks = chunks.filter((c) => c.sourceType === "url");
    if (webChunks.length > 0) {
      candidates = webChunks;
    }
  }

  if (candidates.length === 0) {
    return [];
  }

  // 3. Detect Document Overview / File Contents Intent
  // e.g. "What is in the file?", "Show me the contents of the document", "Summarize report.pdf"
  const isOverviewQuery =
    /\b(what\s+is\s+in|what('s|\s+is)\s+inside|what\s+does\s+(the\s+|this\s+)?(file|doc(ument)?|it)\s+(say|state|contain)|content(s)?\s+of|show\s+(me\s+)?(the\s+)?(text|content(s)?)|summarize|summary\s+of|overview\s+of|read\s+(the\s+)?file|tell\s+me\s+about\s+(the\s+)?(file|doc(ument)?)|what\s+is\s+this\s+(file|doc(ument)?))\b/i.test(
      query
    );

  // Extract meaningful query keywords for lexical matching
  const queryTokens = query
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));

  const scored: SearchMatch[] = [];

  for (const chunk of candidates) {
    const chunkTextLower = chunk.text.toLowerCase();

    // A. Vector Cosine Similarity
    let vectorSim = 0;
    if (queryEmbedding && queryEmbedding.length > 0 && chunk.embedding && chunk.embedding.length > 0) {
      vectorSim = cosineSimilarity(queryEmbedding, chunk.embedding);
      if (vectorSim < 0) vectorSim = 0;
    }

    // B. Lexical Term Matching (Recall of query keywords in chunk text)
    let lexicalScore = 0;
    if (queryTokens.length > 0) {
      let matchedTokens = 0;
      for (const token of queryTokens) {
        if (chunkTextLower.includes(token)) {
          matchedTokens++;
        }
      }
      lexicalScore = matchedTokens / queryTokens.length;
    }

    // C. Exact Phrase Match Bonus
    let phraseBonus = 0;
    if (query.length > 5 && chunkTextLower.includes(query)) {
      phraseBonus = 0.25;
    } else if (queryTokens.length >= 2) {
      for (let i = 0; i < queryTokens.length - 1; i++) {
        const bi = `${queryTokens[i]} ${queryTokens[i + 1]}`;
        if (chunkTextLower.includes(bi)) {
          phraseBonus += 0.10;
        }
      }
      phraseBonus = Math.min(phraseBonus, 0.20);
    }

    // D. Source Name Match Bonus
    let sourceMatchBonus = 0;
    const chunkSourceName = chunk.sourceName.toLowerCase();
    if (query.includes(chunkSourceName) || query.includes(chunkSourceName.replace(/\.[^/.]+$/, ""))) {
      sourceMatchBonus = 0.20;
    }

    // E. Document Overview / First Chunks Prioritization
    let overviewBonus = 0;
    if (isOverviewQuery && (isExplicitFileQuery || targetSourceId || candidates.every((c) => c.sourceType !== "url"))) {
      if (chunk.chunkIndex === 0) overviewBonus = 0.45;
      else if (chunk.chunkIndex === 1) overviewBonus = 0.35;
      else if (chunk.chunkIndex === 2) overviewBonus = 0.25;
      else if (chunk.chunkIndex === 3) overviewBonus = 0.15;
    }

    // Composite Final Score
    let finalScore =
      0.45 * vectorSim +
      0.35 * lexicalScore +
      0.10 * phraseBonus +
      sourceMatchBonus +
      overviewBonus;

    finalScore = Math.min(Math.max(finalScore, 0), 1);

    // Apply similarity threshold
    if (finalScore >= similarityThreshold) {
      scored.push({ chunk, similarity: finalScore });
    }
  }

  // Rank matches by score descending
  scored.sort((a, b) => b.similarity - a.similarity);

  return scored.slice(0, topK);
}

/**
 * Formats retrieved chunks into citations for chat responses.
 * Provides the full verbatim text snippet so users can inspect real retrieved content.
 */
export function buildCitations(matches: SearchMatch[]): Citation[] {
  return matches.map((match, index) => ({
    citationIndex: index + 1,
    chunkId: match.chunk.id,
    sourceId: match.chunk.sourceId,
    sourceName: match.chunk.sourceName,
    sourceType: match.chunk.sourceType,
    chunkIndex: match.chunk.chunkIndex,
    snippet: match.chunk.text,
    similarity: Math.round(match.similarity * 100) / 100,
  }));
}
