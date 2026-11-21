export type ModelProvider = 'gemini' | 'openai' | 'local';

export interface AvailableModel {
  id: string;
  name: string;
  provider: ModelProvider;
  description?: string;
}

export type SupportedEmbeddingModel =
  | 'gemini-text-embedding-004'
  | 'openai-text-embedding-3-small'
  | 'local-semantic-vector';

export type SourceType = 'pdf' | 'docx' | 'txt' | 'url';

export type SourceStatus = 'processing' | 'completed' | 'failed';

export interface RetrievalSettings {
  topK: number;
  similarityThreshold: number;
  temperature: number;
}

export type AssistantVisibility = 'private' | 'workspace' | 'public';
export type AssistantStatus = 'draft' | 'published';

export interface Assistant {
  id: string;
  name: string;
  description: string;
  intendedUse: string;
  systemInstructions: string;
  model: string; // Dynamic model ID (e.g. gemini-2.0-flash, gpt-4o, custom-model-id)
  modelProvider: ModelProvider;
  embeddingModel: SupportedEmbeddingModel;
  retrievalSettings: RetrievalSettings;
  visibility: AssistantVisibility;
  status: AssistantStatus;
  createdAt: number;
  updatedAt: number;
}

export interface KnowledgeSource {
  id: string;
  assistantId: string;
  name: string;
  type: SourceType;
  url?: string;
  size?: number;
  charCount?: number;
  chunkCount: number;
  status: SourceStatus;
  errorMessage?: string;
  createdAt: number;
}

export interface KnowledgeChunk {
  id: string;
  assistantId: string;
  sourceId: string;
  sourceName: string;
  sourceType: SourceType;
  chunkIndex: number;
  text: string;
  embedding?: number[];
  metadata?: {
    pageNumber?: number;
    title?: string;
    section?: string;
    url?: string;
    totalChunks?: number;
  };
}

export interface Citation {
  citationIndex: number;
  chunkId: string;
  sourceId: string;
  sourceName: string;
  sourceType: SourceType;
  chunkIndex: number;
  snippet: string;
  similarity: number;
  url?: string;
}

export interface MessageFeedback {
  rating: 'thumbs_up' | 'thumbs_down';
  note?: string;
  timestamp: number;
}

export interface Message {
  id: string;
  conversationId: string;
  assistantId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  citations?: Citation[];
  unanswered?: boolean;
  feedback?: MessageFeedback;
  createdAt: number;
}

export interface Conversation {
  id: string;
  assistantId: string;
  title: string;
  createdAt: number;
  updatedAt: number;
}

export interface UnansweredQuery {
  id: string;
  assistantId: string;
  conversationId: string;
  query: string;
  reason: 'low_similarity' | 'no_sources' | 'insufficient_context';
  maxSimilarity: number;
  createdAt: number;
}

export interface AppSettings {
  theme: 'dark' | 'light';
  geminiApiKey: string;
  openaiApiKey: string;
  localServerUrl: string; // e.g. http://127.0.0.1:8080 or http://localhost:PORT/v1
  localApiKey?: string; // Optional auth token or API key for local server
  localCustomModel?: string; // Optional manually specified local model ID
  localSelectedModel?: string; // The selected active model ID for local server
  activeProvider: ModelProvider;
  discoveredModels: AvailableModel[];
}
