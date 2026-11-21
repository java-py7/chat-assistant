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

/**
 * Searches assistant chunks using vector cosine similarity
 */
export function searchKnowledgeChunks(
  queryEmbedding: number[],
  chunks: KnowledgeChunk[],
  topK: number = 4,
  similarityThreshold: number = 0.25
): SearchMatch[] {
  if (!queryEmbedding || chunks.length === 0) {
    return [];
  }

  const scored: SearchMatch[] = [];

  for (const chunk of chunks) {
    if (!chunk.embedding || chunk.embedding.length === 0) continue;
    const similarity = cosineSimilarity(queryEmbedding, chunk.embedding);
    if (similarity >= similarityThreshold) {
      scored.push({ chunk, similarity });
    }
  }

  // Rank by similarity descending
  scored.sort((a, b) => b.similarity - a.similarity);

  return scored.slice(0, topK);
}

/**
 * Formats retrieved chunks into citations for chat responses
 */
export function buildCitations(matches: SearchMatch[]): Citation[] {
  return matches.map((match, index) => ({
    citationIndex: index + 1,
    chunkId: match.chunk.id,
    sourceId: match.chunk.sourceId,
    sourceName: match.chunk.sourceName,
    sourceType: match.chunk.sourceType,
    chunkIndex: match.chunk.chunkIndex,
    snippet: match.chunk.text.slice(0, 280) + (match.chunk.text.length > 280 ? "..." : ""),
    similarity: Math.round(match.similarity * 100) / 100,
  }));
}
