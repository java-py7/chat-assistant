import { KnowledgeChunk, Citation } from "@/types/assistant";

/**
 * Calculates cosine similarity between two numerical vectors:
 * cos(theta) = (A . B) / (||A|| * ||B||)
 */
export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (!vecA || !vecB || vecA.length === 0 || vecB.length === 0 || vecA.length !== vecB.length) {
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
  const sim = dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  return Math.min(Math.max(sim, 0), 1);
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

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface SearchMatch {
  chunk: KnowledgeChunk;
  similarity: number;
}

export interface EvaluatedChunk {
  chunk: KnowledgeChunk;
  similarity: number;
  accepted: boolean;
  rejectionReason?: string;
}

export interface RetrievalResult {
  matches: SearchMatch[];
  evaluated: EvaluatedChunk[];
  configuredThreshold: number;
}

// Common conversational stopwords to avoid spurious keyword matching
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

interface SourceEntry {
  id: string;
  name: string;
  type: string;
  url: string;
}

/**
 * Unified diagnostic RAG retrieval engine used by BOTH actual chat AND the RAG Retrieval Inspector.
 * Fulfills Requirements 4, 5, 6, 7 & 8:
 * - Direct source retrieval for file contents, summaries, and broad website questions.
 * - Source isolation to prevent unrelated sources (e.g. Wikipedia) from polluting file requests.
 * - Dimension-aware embedding alignment & mathematically sound hybrid scoring.
 * - Full evaluation metadata: whether each chunk was accepted/rejected, similarity score, and rejection reason.
 */
export function inspectRetrieval(
  queryEmbedding: number[],
  chunks: KnowledgeChunk[],
  topK: number = 4,
  similarityThreshold: number = 0.20,
  queryText: string = ""
): RetrievalResult {
  if (!chunks || chunks.length === 0) {
    return { matches: [], evaluated: [], configuredThreshold: similarityThreshold };
  }

  const query = (queryText || "").trim().toLowerCase();

  // 1. Build Unique Source Catalog
  const uniqueSources = new Map<string, SourceEntry>();
  for (const c of chunks) {
    if (!uniqueSources.has(c.sourceId)) {
      uniqueSources.set(c.sourceId, {
        id: c.sourceId,
        name: c.sourceName,
        type: c.sourceType,
        url: c.metadata?.url || "",
      });
    }
  }

  // 2. Resolve Targeted Source (by exact name, basename, URL, or domain keyword)
  let targetSource: SourceEntry | null = null;
  for (const src of uniqueSources.values()) {
    const rawName = src.name.toLowerCase();
    const baseName = rawName.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " ");
    let urlHost = "";
    let urlDomain = "";
    if (src.url) {
      try {
        urlHost = new URL(src.url).hostname.replace(/^www\./, "").toLowerCase();
        urlDomain = urlHost.split(".")[0];
      } catch {}
    }

    if (query.includes(rawName) || (baseName.length >= 3 && query.includes(baseName))) {
      targetSource = src;
      break;
    }
    if (urlHost && query.includes(urlHost)) {
      targetSource = src;
      break;
    }
    if (urlDomain && urlDomain.length >= 3 && query.includes(urlDomain)) {
      targetSource = src;
      break;
    }

    // Check distinctive title words (e.g. "photopea" in "Photopea | Online Photo Editor")
    const words = rawName.split(/[\s|_-]+/).filter((w) => w.length >= 4 && !STOPWORDS.has(w));
    for (const w of words) {
      if (query.includes(w)) {
        targetSource = src;
        break;
      }
    }
    if (targetSource) break;
  }

  // 3. Resolve Generic Intent if no specific name matched
  const isGenericFile =
    /\b(this\s+file|the\s+file|this\s+doc(ument)?|the\s+doc(ument)?|the\s+log|this\s+log|uploaded\s+file)\b/i.test(
      query
    );
  const isGenericWeb =
    /\b(this\s+web(site|page)?|the\s+web(site|page)?|this\s+site|the\s+site|on\s+this\s+website)\b/i.test(
      query
    );

  if (!targetSource) {
    if (isGenericFile) {
      const fileSrcs = Array.from(uniqueSources.values()).filter((s) => s.type !== "url");
      if (fileSrcs.length > 0) targetSource = fileSrcs[0];
    } else if (isGenericWeb) {
      const webSrcs = Array.from(uniqueSources.values()).filter((s) => s.type === "url");
      if (webSrcs.length > 0) targetSource = webSrcs[0];
    }
  }

  // 4. Detect Content, Summary, Explanation, or Full-Text Request
  const isContentOrBroadInquiry =
    /\b(explain|summarize|summary|complete\s+text|all\s+data|all\s+text|full\s+text|contents?|what\s+is\s+in|what('s|\s+is)\s+inside|extract|give\s+me|show\s+me|read|return|print|dump|analyze|tell\s+me\s+about|what\s+does\s+(the|this)|describe|overview|how\s+to\s+use|what\s+tools|available)\b/i.test(
      query
    );

  const evaluated: EvaluatedChunk[] = [];

  // DIRECT RETRIEVAL WHEN TARGET SOURCE IS IDENTIFIED OR BROAD INQUIRY
  // When user asks to explain, summarize, extract, or get data from a document/website:
  // Retrieve the target source directly with 1.0 confidence so similarity thresholds never reject it.
  if (targetSource && (isContentOrBroadInquiry || isGenericFile || isGenericWeb)) {
    for (const c of chunks) {
      if (c.sourceId === targetSource.id) {
        evaluated.push({
          chunk: c,
          similarity: 1.0,
          accepted: true,
          rejectionReason: undefined,
        });
      } else {
        evaluated.push({
          chunk: c,
          similarity: 0,
          accepted: false,
          rejectionReason: `Excluded: Query specifically targeted source '${targetSource.name}'`,
        });
      }
    }

    // Sort target chunks in sequential order (chunkIndex ASC)
    const matches = evaluated
      .filter((e) => e.accepted)
      .sort((a, b) => a.chunk.chunkIndex - b.chunk.chunkIndex)
      .slice(0, topK)
      .map((e) => ({
        chunk: e.chunk,
        similarity: e.similarity,
      }));

    return { matches, evaluated, configuredThreshold: similarityThreshold };
  }

  // 5. HYBRID RETRIEVAL FOR TOPICAL / KEYWORD INQUIRIES
  const queryTokens = query
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));

  for (const chunk of chunks) {
    const chunkTextLower = chunk.text.toLowerCase();

    // A. Vector Cosine Similarity (Ensures compatible embedding dimensions)
    let vectorSim = 0;
    if (
      queryEmbedding &&
      chunk.embedding &&
      queryEmbedding.length > 0 &&
      queryEmbedding.length === chunk.embedding.length
    ) {
      vectorSim = cosineSimilarity(queryEmbedding, chunk.embedding);
      if (vectorSim < 0) vectorSim = 0;
    }

    // B. Whole-Word Lexical Term Recall (Prevents "port" matching "support")
    let lexicalScore = 0;
    if (queryTokens.length > 0) {
      let matchedCount = 0;
      for (const token of queryTokens) {
        const regex = new RegExp(`\\b${escapeRegex(token)}\\b`, "i");
        if (regex.test(chunk.text)) {
          matchedCount++;
        }
      }
      lexicalScore = matchedCount / queryTokens.length;
    }

    // C. Phrase & Bigram Overlap
    let phraseBonus = 0;
    if (query.length > 5 && chunkTextLower.includes(query)) {
      phraseBonus = 0.35;
    } else if (queryTokens.length >= 2) {
      for (let i = 0; i < queryTokens.length - 1; i++) {
        const bi = `${queryTokens[i]} ${queryTokens[i + 1]}`;
        if (chunkTextLower.includes(bi)) {
          phraseBonus += 0.15;
        }
      }
      phraseBonus = Math.min(phraseBonus, 0.30);
    }

    // D. Source Name Match Bonus
    let sourceBonus = 0;
    const chunkSrcName = chunk.sourceName.toLowerCase();
    if (
      query.includes(chunkSrcName) ||
      (chunk.metadata?.title && query.includes(chunk.metadata.title.toLowerCase()))
    ) {
      sourceBonus = 0.30;
    }

    // Composite Final Score:
    // If a chunk contains verbatim query keywords, lexicalScore boosts it reliably.
    const compositeScore = Math.min(
      1.0,
      Math.max(
        vectorSim,
        0.35 * vectorSim + 0.45 * lexicalScore + 0.20 * phraseBonus
      ) + sourceBonus
    );

    const roundedScore = Math.round(compositeScore * 100) / 100;
    const accepted = roundedScore >= similarityThreshold;

    let rejectionReason: string | undefined = undefined;
    if (!accepted) {
      rejectionReason = `Score ${Math.round(roundedScore * 100)}% is below configured threshold ${Math.round(similarityThreshold * 100)}%`;
    }

    evaluated.push({
      chunk,
      similarity: roundedScore,
      accepted,
      rejectionReason,
    });
  }

  // Sort evaluated descending by similarity
  evaluated.sort((a, b) => b.similarity - a.similarity);

  const matches = evaluated
    .filter((e) => e.accepted)
    .slice(0, topK)
    .map((e) => ({
      chunk: e.chunk,
      similarity: e.similarity,
    }));

  return { matches, evaluated, configuredThreshold: similarityThreshold };
}

/**
 * Searches assistant chunks using the unified retrieval engine.
 * Guarantees identical retrieval behavior between live chat conversations and the inspector.
 */
export function searchKnowledgeChunks(
  queryEmbedding: number[],
  chunks: KnowledgeChunk[],
  topK: number = 4,
  similarityThreshold: number = 0.20,
  queryText: string = ""
): SearchMatch[] {
  const result = inspectRetrieval(
    queryEmbedding,
    chunks,
    topK,
    similarityThreshold,
    queryText
  );
  return result.matches;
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
    url: match.chunk.metadata?.url,
  }));
}
