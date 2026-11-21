import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

interface GeminiModelItem {
  name: string;
  displayName?: string;
  description?: string;
  supportedGenerationMethods?: string[];
}

export async function POST(req: NextRequest) {
  try {
    const { provider, apiKey, localUrl } = await req.json();

    if (!provider) {
      return NextResponse.json(
        { error: "Provider is required (gemini, openai, or local)" },
        { status: 400 }
      );
    }

    // 1. Google Gemini Models Fetching
    if (provider === "gemini") {
      const key = apiKey || process.env.GEMINI_API_KEY;
      if (!key) {
        return NextResponse.json(
          { error: "Google Gemini API Key is required to fetch available models." },
          { status: 400 }
        );
      }

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${key}`
      );
      const data = await res.json();

      if (!res.ok) {
        return NextResponse.json(
          {
            error:
              data?.error?.message ||
              `Gemini API returned error (${res.status}): ${res.statusText}`,
          },
          { status: res.status }
        );
      }

      if (!data.models || !Array.isArray(data.models)) {
        return NextResponse.json(
          { error: "Unexpected response format from Gemini API" },
          { status: 500 }
        );
      }

      // Filter models that support chat/generateContent
      const chatModels = data.models
        .filter((m: GeminiModelItem) =>
          m.supportedGenerationMethods?.includes("generateContent")
        )
        .map((m: GeminiModelItem) => {
          const modelId = m.name.replace(/^models\//, "");
          return {
            id: modelId,
            name: m.displayName || modelId,
            description: m.description,
            provider: "gemini" as const,
          };
        });

      return NextResponse.json({ success: true, models: chatModels });
    }

    // 2. OpenAI Models Fetching
    if (provider === "openai") {
      const key = apiKey || process.env.OPENAI_API_KEY;
      if (!key) {
        return NextResponse.json(
          { error: "OpenAI API Key is required to fetch available models." },
          { status: 400 }
        );
      }

      const openai = new OpenAI({ apiKey: key });
      const response = await openai.models.list();

      const chatModels = response.data
        .filter(
          (m) =>
            m.id.startsWith("gpt-") ||
            m.id.startsWith("o1") ||
            m.id.startsWith("chatgpt-")
        )
        .map((m) => ({
          id: m.id,
          name: m.id,
          provider: "openai" as const,
        }))
        .sort((a, b) => a.id.localeCompare(b.id));

      return NextResponse.json({ success: true, models: chatModels });
    }

    // 3. Local / Custom OpenAI-Compatible Server Models Fetching
    if (provider === "local") {
      const rawUrl = (localUrl || "http://localhost:1234/v1").trim();
      const cleanUrl = rawUrl.replace(/\/+$/, "");

      // Determine candidate endpoints for OpenAI-compatible model discovery
      const candidateUrls: string[] = [];
      if (cleanUrl.endsWith("/v1")) {
        candidateUrls.push(`${cleanUrl}/models`);
        candidateUrls.push(`${cleanUrl.replace(/\/v1$/, "")}/models`);
      } else {
        candidateUrls.push(`${cleanUrl}/v1/models`);
        candidateUrls.push(`${cleanUrl}/models`);
        candidateUrls.push(`${cleanUrl}/api/tags`); // Legacy Ollama fallback
      }

      let fetchedModels: Array<{
        id: string;
        name: string;
        description?: string;
        provider: "local";
      }> = [];

      let lastErrorStatus: number | null = null;
      let lastErrorMessage: string = "";

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (apiKey && typeof apiKey === "string" && apiKey.trim().length > 0) {
        headers["Authorization"] = `Bearer ${apiKey.trim()}`;
      }

      for (const targetUrl of candidateUrls) {
        try {
          const res = await fetch(targetUrl, {
            method: "GET",
            headers,
            signal: AbortSignal.timeout(8000),
          });

          if (!res.ok) {
            lastErrorStatus = res.status;
            lastErrorMessage = `HTTP ${res.status}: ${res.statusText}`;
            continue;
          }

          const data = await res.json();

          // Format A: Standard OpenAI { object: "list", data: [ { id: "..." } ] }
          if (data?.data && Array.isArray(data.data) && data.data.length > 0) {
            fetchedModels = data.data
              .map((m: any) => {
                const id = typeof m === "string" ? m : m.id || m.name || "";
                if (!id) return null;
                return {
                  id,
                  name: m.name || id,
                  description: m.owned_by
                    ? `OpenAI-compatible (${m.owned_by})`
                    : "Local OpenAI-compatible model",
                  provider: "local" as const,
                };
              })
              .filter((item: any): item is { id: string; name: string; description: string; provider: "local" } => Boolean(item && item.id));
            if (fetchedModels.length > 0) break;
          }

          // Format B: Array of models [ { id: "..." } ] or [ "model-id" ]
          if (Array.isArray(data) && data.length > 0) {
            fetchedModels = data
              .map((m: any) => {
                const id = typeof m === "string" ? m : m.id || m.name || "";
                if (!id) return null;
                return {
                  id,
                  name: m.name || id,
                  description: "Local model",
                  provider: "local" as const,
                };
              })
              .filter((item: any): item is { id: string; name: string; description: string; provider: "local" } => Boolean(item && item.id));
            if (fetchedModels.length > 0) break;
          }

          // Format C: Ollama models object { models: [ { name: "..." } ] }
          if (data?.models && Array.isArray(data.models) && data.models.length > 0) {
            fetchedModels = data.models
              .map((m: any) => {
                const id = m.name || m.id || "";
                if (!id) return null;
                return {
                  id,
                  name: id,
                  description: m.details?.parameter_size
                    ? `${m.details.parameter_size} parameter model`
                    : "Local model",
                  provider: "local" as const,
                };
              })
              .filter((item: any): item is { id: string; name: string; description: string; provider: "local" } => Boolean(item && item.id));
            if (fetchedModels.length > 0) break;
          }
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : "Connection failed";
          lastErrorMessage = msg;
        }
      }

      if (fetchedModels.length === 0) {
        let userAdvice = `Could not connect to local model runtime at ${rawUrl}.`;
        if (lastErrorStatus === 401 || lastErrorStatus === 403) {
          userAdvice = `Authentication required (${lastErrorStatus}) at ${rawUrl}. Please provide an API key or Bearer token in Settings.`;
        } else if (lastErrorStatus === 404) {
          userAdvice = `Models route not found (404) at ${rawUrl}. Verify that your local server (e.g. LM Studio, llama.cpp, Ollama, vLLM) exposes a /models endpoint, or enter your model name manually.`;
        } else if (lastErrorMessage.includes("fetch failed") || lastErrorMessage.includes("ECONNREFUSED")) {
          userAdvice = `Connection refused at ${rawUrl}. Please verify your local LLM server is actively running and listening on this host and port.`;
        } else if (lastErrorMessage.includes("timeout")) {
          userAdvice = `Connection to ${rawUrl} timed out after 8 seconds. Please ensure your local server is responsive.`;
        }

        return NextResponse.json(
          {
            error: userAdvice,
            details: lastErrorMessage,
          },
          { status: 502 }
        );
      }

      return NextResponse.json({ success: true, models: fetchedModels });
    }

    return NextResponse.json(
      { error: `Unsupported provider: ${provider}` },
      { status: 400 }
    );
  } catch (err: unknown) {
    console.error("Models fetch error:", err);
    const message = err instanceof Error ? err.message : "Failed to fetch models";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
