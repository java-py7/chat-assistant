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

    // 3. Local Inference (Ollama / Local OpenAI-Compatible Server)
    if (provider === "local") {
      const rawUrl = (localUrl || "http://localhost:11434").trim();
      const baseUrl = rawUrl.replace(/\/$/, "");

      let fetchedModels: Array<{
        id: string;
        name: string;
        description?: string;
        provider: "local";
      }> = [];

      let errorMessages: string[] = [];

      // Try Ollama native endpoint (/api/tags)
      try {
        const ollamaRes = await fetch(`${baseUrl}/api/tags`, {
          signal: AbortSignal.timeout(6000),
        });

        if (ollamaRes.ok) {
          const data = await ollamaRes.json();
          if (data?.models && Array.isArray(data.models) && data.models.length > 0) {
            fetchedModels = data.models.map(
              (m: { name: string; details?: { parameter_size?: string } }) => ({
                id: m.name,
                name: m.name,
                description: m.details?.parameter_size
                  ? `Local ${m.details.parameter_size} parameter model`
                  : "Local Ollama model",
                provider: "local" as const,
              })
            );
          }
        } else {
          errorMessages.push(`Ollama /api/tags returned status ${ollamaRes.status}`);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Connection failed";
        errorMessages.push(`Ollama /api/tags: ${msg}`);
      }

      // If Ollama didn't return models, try OpenAI-compatible endpoint (/v1/models)
      if (fetchedModels.length === 0) {
        try {
          const v1Res = await fetch(`${baseUrl}/v1/models`, {
            signal: AbortSignal.timeout(6000),
          });

          if (v1Res.ok) {
            const data = await v1Res.json();
            if (data?.data && Array.isArray(data.data) && data.data.length > 0) {
              fetchedModels = data.data.map((m: { id: string }) => ({
                id: m.id,
                name: m.id,
                description: "Local inference model",
                provider: "local" as const,
              }));
            }
          } else {
            errorMessages.push(`/v1/models returned status ${v1Res.status}`);
          }
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : "Connection failed";
          errorMessages.push(`/v1/models: ${msg}`);
        }
      }

      if (fetchedModels.length === 0) {
        return NextResponse.json(
          {
            error: `Could not connect to local inference server at ${baseUrl}. Please ensure your local server (e.g. Ollama or LM Studio) is running and accessible.`,
            details: errorMessages,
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
