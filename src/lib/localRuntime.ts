import { AvailableModel } from "@/types/assistant";

export interface NormalizedEndpoint {
  rawUrl: string;
  baseUrl: string; // e.g. "http://127.0.0.1:8080"
  v1Url: string; // e.g. "http://127.0.0.1:8080/v1"
  isLocalhost: boolean;
  candidateModelUrls: string[];
  candidateChatUrls: string[];
  candidateEmbedUrls: string[];
}

/**
 * Normalizes any user-supplied local/custom server URL.
 * Handles missing protocols (http/https), trailing slashes, existing /v1 suffixes,
 * and detects loopback / private network IP addresses.
 */
export function normalizeLocalEndpoint(inputUrl?: string): NormalizedEndpoint {
  let trimmed = (inputUrl || "").trim();
  if (!trimmed) {
    trimmed = "http://127.0.0.1:8080";
  }

  // Auto-prepend http:// if protocol is omitted
  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = `http://${trimmed}`;
  }

  // Remove trailing slashes
  trimmed = trimmed.replace(/\/+$/, "");

  let baseUrl = trimmed;
  let v1Url = trimmed;

  if (trimmed.endsWith("/v1")) {
    v1Url = trimmed;
    baseUrl = trimmed.replace(/\/v1$/, "");
  } else {
    v1Url = `${trimmed}/v1`;
    baseUrl = trimmed;
  }

  // Detect loopback or private network
  let isLocalhost = false;
  try {
    const parsed = new URL(baseUrl);
    const host = parsed.hostname.toLowerCase();
    isLocalhost =
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.endsWith(".local") ||
      /^192\.168\./.test(host) ||
      /^10\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host);
  } catch {
    isLocalhost = trimmed.includes("localhost") || trimmed.includes("127.0.0.1");
  }

  return {
    rawUrl: trimmed,
    baseUrl,
    v1Url,
    isLocalhost,
    candidateModelUrls: [`${v1Url}/models`, `${baseUrl}/models`],
    candidateChatUrls: [`${v1Url}/chat/completions`, `${baseUrl}/chat/completions`],
    candidateEmbedUrls: [`${v1Url}/embeddings`, `${baseUrl}/embeddings`],
  };
}

/**
 * Parses assistant responses from OpenAI-compatible choices.
 * Handles both standard content and reasoning-based models (e.g. Qwen 3.5, DeepSeek R1).
 */
export function parseCompletionReply(choice: any): string {
  if (!choice) return "";

  const msg = choice.message || {};
  let content = typeof msg.content === "string" ? msg.content.trim() : "";
  const reasoning = typeof msg.reasoning_content === "string" ? msg.reasoning_content.trim() : "";
  const textChoice = typeof choice.text === "string" ? choice.text.trim() : "";

  // If content is empty but model produced reasoning tokens (e.g. Qwen 3.5 length cut-off)
  if (!content) {
    content = reasoning || textChoice || "";
  }

  // Strip <think>...</think> tags if model embedded reasoning in content
  if (content.includes("</think>")) {
    const parts = content.split("</think>");
    const afterThink = parts[parts.length - 1].trim();
    if (afterThink) {
      content = afterThink;
    }
  }

  return content;
}

/**
 * Builds standard strict grounding instructions for RAG chat completion.
 */
export function buildGroundedInstructions(
  systemInstructions: string,
  formattedContext: string
): string {
  return `
${systemInstructions || "You are a knowledgeable, accurate enterprise assistant."}

### CORE GROUNDING & RETRIEVAL-AUGMENTED INSTRUCTIONS:
You are an enterprise knowledge assistant answering strictly on behalf of the company using the provided knowledge sources. You MUST adhere to these rules without exception:

1. STRICT SOURCE GROUNDING & ZERO ASSUMPTIONS:
- Base your answers EXCLUSIVELY and STRICTLY on facts directly recorded in the AVAILABLE KNOWLEDGE CONTEXT below.
- Do NOT extrapolate, speculate, or draw from external pretraining data, general assumptions, or external websites.
- Distinguish source-confirmed facts from reasonable interpretation. If something is not explicitly written in the source, you do NOT know it. State clearly that it is unknown or not recorded in the knowledge base.

2. ZERO SPECULATION / NO HYPOTHETICAL CAUSES:
- NEVER invent, suggest, or speculate on hypothetical causes, failure modes, background events, or reasons that are not explicitly documented in the source.
- Specifically, when explaining a system log, shutdown, or termination (such as "Received second interrupt, terminating immediately"):
  * State ONLY what the log explicitly records: e.g., the service began cleanup before exit and terminated immediately after receiving a second interrupt signal.
  * NEVER invent or list possible causes such as crashes, power failures, production overload, out-of-memory errors, hardware faults, or external software bugs.
  * Explicitly state: "The log does not specify why the interrupt signal was issued or what caused it."

3. PARTIALLY ANSWERABLE QUESTIONS:
- If a question can be partially answered using the provided sources:
  * Answer the supported part accurately using the retrieved evidence and cite it with [1], [2], etc.
  * For the unsupported or missing part, explicitly state what is missing: "The provided knowledge sources do not contain information regarding [missing aspect]."
  * Do NOT reject the entire question if partial evidence exists, and NEVER fabricate the missing part.

4. ABSENT INFORMATION / NO SUPPORTING EVIDENCE:
- If the provided knowledge context does not contain any relevant information to answer the question, you MUST respond:
  "The provided company knowledge sources do not contain sufficient information to answer this question."
- Do not attempt to guess or provide ungrounded answers.

5. ACCURATE & TARGETED CITATIONS:
- Every factual claim MUST be followed by the appropriate bracket citation [1], [2], etc., corresponding to [Source 1], [Source 2], etc.
- Only cite a source if the claim is directly and explicitly stated in that specific source chunk.
- Do not attach citations to speculative statements, generic filler, or unsupported sentences.
- Avoid duplicate or redundant citations.

6. RAW DATA & COMPLETE TEXT REQUESTS:
- When the user asks for the complete text, raw data, contents, or full text of a file or document, output the COMPLETE REAL RETRIEVED TEXT accurately inside a markdown code block (\`\`\`). Include citation marker [1] at the end.

7. WEBSITE & TOOL DESCRIPTIONS:
- When describing a website or web tool (e.g. Photopea), base your explanation strictly on the extracted features, supported formats (e.g. PSD, AI, Sketch, PDF, RAW), editing tools, and interface workflows present in the context.

8. CONVERSATIONAL CONTEXT & FOLLOW-UP QUESTIONS:
- Resolve pronouns and context from conversation history, but ground all factual answers strictly in the retrieved knowledge sources.

### AVAILABLE KNOWLEDGE CONTEXT:
${formattedContext}
`.trim();
}

/**
 * Direct model discovery to candidate OpenAI-compatible endpoints.
 * Works in both browser (direct client fetch) and Node.js environments.
 */
export async function discoverLocalModelsDirect(options: {
  localUrl?: string;
  apiKey?: string;
  timeoutMs?: number;
}): Promise<AvailableModel[]> {
  const norm = normalizeLocalEndpoint(options.localUrl);
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (options.apiKey && options.apiKey.trim()) {
    headers["Authorization"] = `Bearer ${options.apiKey.trim()}`;
  }

  let lastError: Error | null = null;
  const timeoutMs = options.timeoutMs || 8000;

  for (const targetUrl of norm.candidateModelUrls) {
    try {
      const res = await fetch(targetUrl, {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!res.ok) {
        lastError = new Error(`HTTP ${res.status}: ${res.statusText}`);
        continue;
      }

      const data = await res.json();
      let models: AvailableModel[] = [];

      const parseModelItem = (m: any): AvailableModel | null => {
        if (!m) return null;
        const id = typeof m === "string" ? m : m.id || m.name || m.model || "";
        if (!id) return null;
        return {
          id,
          name: typeof m === "object" && m.name ? m.name : id,
          description:
            typeof m === "object" && m.owned_by
              ? `OpenAI-compatible (${m.owned_by})`
              : typeof m === "object" && m.details?.parameter_size
              ? `${m.details.parameter_size} model`
              : "Local model",
          provider: "local",
        };
      };

      // Format A: Standard OpenAI { object: "list", data: [ { id: "..." } ] }
      if (data?.data && Array.isArray(data.data) && data.data.length > 0) {
        for (const item of data.data) {
          const parsed = parseModelItem(item);
          if (parsed) models.push(parsed);
        }
      }

      // Format B: Array of models [ { id: "..." } ] or [ "model-id" ]
      if (models.length === 0 && Array.isArray(data) && data.length > 0) {
        for (const item of data) {
          const parsed = parseModelItem(item);
          if (parsed) models.push(parsed);
        }
      }

      // Format C: Models object { models: [ { name: "...", model: "..." } ] }
      if (models.length === 0 && data?.models && Array.isArray(data.models) && data.models.length > 0) {
        for (const item of data.models) {
          const parsed = parseModelItem(item);
          if (parsed) models.push(parsed);
        }
      }

      if (models.length > 0) {
        return models;
      }
    } catch (err: any) {
      lastError = err;
    }
  }

  throw lastError || new Error(`Could not discover models from ${norm.rawUrl}`);
}

/**
 * Direct chat completion request to candidate OpenAI-compatible endpoints.
 */
export async function executeLocalChatDirect(options: {
  localUrl?: string;
  apiKey?: string;
  model: string;
  messages: Array<{ role: string; content: string }>;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<{ reply: string; raw: any }> {
  const norm = normalizeLocalEndpoint(options.localUrl);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (options.apiKey && options.apiKey.trim()) {
    headers["Authorization"] = `Bearer ${options.apiKey.trim()}`;
  }

  const payload = {
    model: options.model || "local-model",
    messages: options.messages,
    temperature: options.temperature ?? 0.0,
    max_tokens: options.maxTokens ?? 1024,
  };

  let lastError: Error | null = null;
  const timeoutMs = options.timeoutMs || 60000;

  for (const chatUrl of norm.candidateChatUrls) {
    try {
      const res = await fetch(chatUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!res.ok) {
        const errorText = await res.text().catch(() => "");
        lastError = new Error(`HTTP ${res.status}: ${errorText || res.statusText}`);
        continue;
      }

      const data = await res.json();
      const choice = data?.choices?.[0];
      const reply = parseCompletionReply(choice);

      if (reply || (data?.choices && data.choices.length > 0)) {
        return { reply, raw: data };
      }
    } catch (err: any) {
      lastError = err;
    }
  }

  throw lastError || new Error(`Inference failed on local server at ${norm.rawUrl}`);
}

/**
 * Diagnoses and formats understandable, actionable errors for local LLM networking.
 */
export function formatLocalError(
  err: unknown,
  localUrl: string,
  isClientSide: boolean = false
): string {
  const norm = normalizeLocalEndpoint(localUrl);
  const errMsg = err instanceof Error ? err.message : String(err);
  const errLower = errMsg.toLowerCase();

  const isBrowserHttps =
    isClientSide && typeof window !== "undefined" && window.location.protocol === "https:";

  // 1. Browser Mixed-Content & Private Network Access (PNA)
  if (isBrowserHttps && norm.isLocalhost && norm.rawUrl.startsWith("http://")) {
    return `Browser Security Restriction: When accessing ChatAssistant over HTTPS (e.g. Vercel), modern browsers block insecure HTTP requests to local loopback addresses (${norm.rawUrl}). To connect your local LLM from this web deployment: 1) Expose your local server via an HTTPS tunnel (e.g. ngrok: 'ngrok http 8080' or Cloudflare Tunnel) and enter the https:// tunnel URL, or 2) Run ChatAssistant locally (http://localhost:3000).`;
  }

  // 2. Vercel cloud server attempting to proxy localhost
  if (
    !isClientSide &&
    (process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV)) &&
    norm.isLocalhost
  ) {
    return `Vercel Cloud Server Boundary: Cannot reach '${norm.rawUrl}' from Vercel's remote cloud servers. Your local LLM is running on your personal machine, while this serverless function runs in AWS cloud. Please run ChatAssistant locally or connect directly using an HTTPS tunnel URL.`;
  }

  // 3. Connection refused
  if (errLower.includes("econnrefused") || errLower.includes("fetch failed") || errLower.includes("failed to fetch")) {
    return `Connection refused at ${norm.rawUrl}. Please verify your local LLM server (llama.cpp, LM Studio, etc.) is running and listening on this host and port.`;
  }

  // 4. Authentication error
  if (errLower.includes("401") || errLower.includes("403")) {
    return `Authentication failed (HTTP 401/403) at ${norm.rawUrl}. Please check your API key / Bearer token in Settings.`;
  }

  // 5. 404 Route Not Found
  if (errLower.includes("404")) {
    return `Endpoint or model route not found (404) at ${norm.rawUrl}. Ensure your local server exposes OpenAI-compatible /v1/chat/completions or /models routes.`;
  }

  // 6. Timeout
  if (errLower.includes("timeout") || errLower.includes("aborted")) {
    return `Connection to ${norm.rawUrl} timed out. The local server may be generating slowly or overloaded.`;
  }

  return `Local connection error: ${errMsg}`;
}
