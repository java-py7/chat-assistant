import {
  Assistant,
  KnowledgeSource,
  KnowledgeChunk,
  Conversation,
  Message,
  MessageFeedback,
  UnansweredQuery,
  AppSettings,
} from "@/types/assistant";
import { get, set, del } from "idb-keyval";

const KEYS = {
  ASSISTANTS: "chatassistant_assistants",
  ACTIVE_ASSISTANT_ID: "chatassistant_active_assistant_id",
  SOURCES: "chatassistant_sources",
  CONVERSATIONS: "chatassistant_conversations",
  MESSAGES: "chatassistant_messages",
  UNANSWERED: "chatassistant_unanswered",
  SETTINGS: "chatassistant_settings",
};

const DEFAULT_SETTINGS: AppSettings = {
  theme: "dark",
  geminiApiKey: "",
  openaiApiKey: "",
  localServerUrl: "http://127.0.0.1:8080",
  localApiKey: "",
  localCustomModel: "",
  localSelectedModel: "",
  activeProvider: "gemini",
  discoveredModels: [],
};

function safeGetItem<T>(key: string, defaultValue: T): T {
  if (typeof window === "undefined") return defaultValue;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaultValue;
    return JSON.parse(raw) as T;
  } catch (e) {
    console.error(`Error reading ${key} from localStorage:`, e);
    return defaultValue;
  }
}

function safeSetItem<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error(`Error writing ${key} to localStorage:`, e);
  }
}

// ----------------- ASSISTANTS -----------------

export function getAssistants(): Assistant[] {
  return safeGetItem<Assistant[]>(KEYS.ASSISTANTS, []);
}

export function getAssistant(id: string): Assistant | undefined {
  const list = getAssistants();
  return list.find((a) => a.id === id);
}

export function saveAssistant(assistant: Assistant): void {
  const list = getAssistants();
  const index = list.findIndex((a) => a.id === assistant.id);
  if (index >= 0) {
    list[index] = { ...assistant, updatedAt: Date.now() };
  } else {
    list.unshift(assistant);
  }
  safeSetItem(KEYS.ASSISTANTS, list);
}

export async function deleteAssistant(assistantId: string): Promise<void> {
  // 1. Remove from assistants
  const list = getAssistants().filter((a) => a.id !== assistantId);
  safeSetItem(KEYS.ASSISTANTS, list);

  // 2. Remove sources
  const sources = safeGetItem<KnowledgeSource[]>(KEYS.SOURCES, []).filter(
    (s) => s.assistantId !== assistantId
  );
  safeSetItem(KEYS.SOURCES, sources);

  // 3. Remove conversations & their messages
  const convos = safeGetItem<Conversation[]>(KEYS.CONVERSATIONS, []);
  const remainingConvos = convos.filter((c) => c.assistantId !== assistantId);
  const deletedConvoIds = new Set(
    convos.filter((c) => c.assistantId === assistantId).map((c) => c.id)
  );
  safeSetItem(KEYS.CONVERSATIONS, remainingConvos);

  const messages = safeGetItem<Message[]>(KEYS.MESSAGES, []).filter(
    (m) => !deletedConvoIds.has(m.conversationId)
  );
  safeSetItem(KEYS.MESSAGES, messages);

  // 4. Remove unanswered queries
  const unanswered = safeGetItem<UnansweredQuery[]>(KEYS.UNANSWERED, []).filter(
    (u) => u.assistantId !== assistantId
  );
  safeSetItem(KEYS.UNANSWERED, unanswered);

  // 5. Purge chunks in IndexedDB
  await deleteChunksForAssistant(assistantId);

  // 6. Update active assistant if this was selected
  const activeId = getActiveAssistantId();
  if (activeId === assistantId) {
    setActiveAssistantId(list[0]?.id || null);
  }
}

export function getActiveAssistantId(): string | null {
  return safeGetItem<string | null>(KEYS.ACTIVE_ASSISTANT_ID, null);
}

export function setActiveAssistantId(id: string | null): void {
  safeSetItem(KEYS.ACTIVE_ASSISTANT_ID, id);
}

// ----------------- KNOWLEDGE SOURCES -----------------

export function getSources(assistantId?: string): KnowledgeSource[] {
  const all = safeGetItem<KnowledgeSource[]>(KEYS.SOURCES, []);
  if (!assistantId) return all;
  return all.filter((s) => s.assistantId === assistantId);
}

export function saveSource(source: KnowledgeSource): void {
  const all = safeGetItem<KnowledgeSource[]>(KEYS.SOURCES, []);
  const index = all.findIndex((s) => s.id === source.id);
  if (index >= 0) {
    all[index] = source;
  } else {
    all.push(source);
  }
  safeSetItem(KEYS.SOURCES, all);
}

export async function deleteSource(
  assistantId: string,
  sourceId: string
): Promise<void> {
  const all = safeGetItem<KnowledgeSource[]>(KEYS.SOURCES, []);
  const filtered = all.filter((s) => s.id !== sourceId);
  safeSetItem(KEYS.SOURCES, filtered);

  // Purge chunks for this source in IndexedDB
  await deleteChunksForSource(assistantId, sourceId);
}

// ----------------- CHUNKS (INDEXEDDB) -----------------

const getChunkStorageKey = (assistantId: string) => `chunks_${assistantId}`;

export async function getChunks(assistantId: string): Promise<KnowledgeChunk[]> {
  if (typeof window === "undefined") return [];
  try {
    const data = await get<KnowledgeChunk[]>(getChunkStorageKey(assistantId));
    return data || [];
  } catch (err) {
    console.error("Error reading chunks from IndexedDB, falling back:", err);
    return [];
  }
}

export async function saveChunks(
  assistantId: string,
  newChunks: KnowledgeChunk[]
): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const existing = await getChunks(assistantId);
    const updated = [...existing, ...newChunks];
    await set(getChunkStorageKey(assistantId), updated);
  } catch (err) {
    console.error("Error saving chunks to IndexedDB:", err);
  }
}

export async function deleteChunksForSource(
  assistantId: string,
  sourceId: string
): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const existing = await getChunks(assistantId);
    const remaining = existing.filter((c) => c.sourceId !== sourceId);
    await set(getChunkStorageKey(assistantId), remaining);
  } catch (err) {
    console.error("Error deleting chunks for source:", err);
  }
}

export async function deleteChunksForAssistant(
  assistantId: string
): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    await del(getChunkStorageKey(assistantId));
  } catch (err) {
    console.error("Error purging assistant chunks:", err);
  }
}

// ----------------- CONVERSATIONS & MESSAGES -----------------

export function getConversations(assistantId: string): Conversation[] {
  const all = safeGetItem<Conversation[]>(KEYS.CONVERSATIONS, []);
  return all
    .filter((c) => c.assistantId === assistantId)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveConversation(convo: Conversation): void {
  const all = safeGetItem<Conversation[]>(KEYS.CONVERSATIONS, []);
  const index = all.findIndex((c) => c.id === convo.id);
  if (index >= 0) {
    all[index] = convo;
  } else {
    all.unshift(convo);
  }
  safeSetItem(KEYS.CONVERSATIONS, all);
}

export function deleteConversation(convoId: string): void {
  const all = safeGetItem<Conversation[]>(KEYS.CONVERSATIONS, []);
  safeSetItem(
    KEYS.CONVERSATIONS,
    all.filter((c) => c.id !== convoId)
  );

  const messages = safeGetItem<Message[]>(KEYS.MESSAGES, []);
  safeSetItem(
    KEYS.MESSAGES,
    messages.filter((m) => m.conversationId !== convoId)
  );
}

export function getMessages(conversationId: string): Message[] {
  const all = safeGetItem<Message[]>(KEYS.MESSAGES, []);
  return all
    .filter((m) => m.conversationId === conversationId)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export function saveMessage(message: Message): void {
  const all = safeGetItem<Message[]>(KEYS.MESSAGES, []);
  all.push(message);
  safeSetItem(KEYS.MESSAGES, all);

  // Update conversation updatedAt
  const convos = safeGetItem<Conversation[]>(KEYS.CONVERSATIONS, []);
  const convo = convos.find((c) => c.id === message.conversationId);
  if (convo) {
    convo.updatedAt = message.createdAt;
    safeSetItem(KEYS.CONVERSATIONS, convos);
  }
}

export function updateMessageFeedback(
  messageId: string,
  feedback: MessageFeedback
): void {
  const all = safeGetItem<Message[]>(KEYS.MESSAGES, []);
  const msg = all.find((m) => m.id === messageId);
  if (msg) {
    msg.feedback = feedback;
    safeSetItem(KEYS.MESSAGES, all);
  }
}

// ----------------- UNANSWERED QUESTIONS -----------------

export function getUnansweredQueries(assistantId: string): UnansweredQuery[] {
  const all = safeGetItem<UnansweredQuery[]>(KEYS.UNANSWERED, []);
  return all
    .filter((u) => u.assistantId === assistantId)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function saveUnansweredQuery(query: UnansweredQuery): void {
  const all = safeGetItem<UnansweredQuery[]>(KEYS.UNANSWERED, []);
  all.unshift(query);
  safeSetItem(KEYS.UNANSWERED, all);
}

export function deleteUnansweredQuery(queryId: string): void {
  const all = safeGetItem<UnansweredQuery[]>(KEYS.UNANSWERED, []);
  safeSetItem(
    KEYS.UNANSWERED,
    all.filter((q) => q.id !== queryId)
  );
}

// ----------------- APP SETTINGS -----------------

export function getAppSettings(): AppSettings {
  return safeGetItem<AppSettings>(KEYS.SETTINGS, DEFAULT_SETTINGS);
}

export function saveAppSettings(updates: Partial<AppSettings>): AppSettings {
  const current = getAppSettings();
  const updated = { ...current, ...updates };
  safeSetItem(KEYS.SETTINGS, updated);
  return updated;
}
