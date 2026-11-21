import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import OpenAI from "openai";
import { normalizeLocalEndpoint } from "@/lib/localRuntime";

export async function POST(req: NextRequest) {
  try {
    const {
      texts,
      model = "gemini-text-embedding-004",
      provider = "gemini",
      apiKey,
      localUrl,
    } = await req.json();

    if (!texts || !Array.isArray(texts) || texts.length === 0) {
      return NextResponse.json({ error: "texts array is required" }, { status: 400 });
    }

    // 1. Google Gemini Embeddings
    if (provider === "gemini" || model === "gemini-text-embedding-004") {
      const key = apiKey || process.env.GEMINI_API_KEY;
      if (!key) {
        return NextResponse.json(
          { error: "Gemini API key is required for Gemini embeddings.", needKey: true },
          { status: 400 }
        );
      }

      const genAI = new GoogleGenerativeAI(key);
      const embedModel = genAI.getGenerativeModel({ model: "text-embedding-004" });

      const embeddings: number[][] = [];
      for (const text of texts) {
        const result = await embedModel.embedContent(text.slice(0, 2048));
        embeddings.push(result.embedding.values);
      }

      return NextResponse.json({ success: true, embeddings });
    }

    // 2. OpenAI Embeddings
    if (provider === "openai" || model === "openai-text-embedding-3-small") {
      const key = apiKey || process.env.OPENAI_API_KEY;
      if (!key) {
        return NextResponse.json(
          { error: "OpenAI API key is required for OpenAI embeddings.", needKey: true },
          { status: 400 }
        );
      }

      const openai = new OpenAI({ apiKey: key });
      const response = await openai.embeddings.create({
        model: "text-embedding-3-small",
        input: texts.map((t: string) => t.slice(0, 4000)),
      });

      const embeddings = response.data.map((d) => d.embedding);
      return NextResponse.json({ success: true, embeddings });
    }

    // 3. Local Model Embeddings (Universal Local / Custom OpenAI-Compatible Server)
    if (provider === "local") {
      const norm = normalizeLocalEndpoint(localUrl);

      // Check if this Next.js server is running in a remote cloud environment (e.g. Vercel)
      const isVercelServer = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);
      if (isVercelServer && norm.isLocalhost) {
        return NextResponse.json(
          {
            error: "Local embedding server cannot be reached from cloud server. Using local semantic vectorizer.",
            needFallback: true,
          },
          { status: 400 }
        );
      }

      try {
        const localClient = new OpenAI({
          baseURL: norm.v1Url,
          apiKey: apiKey && apiKey.trim().length > 0 ? apiKey.trim() : "local-no-key-required",
          timeout: 10000,
        });

        const response = await localClient.embeddings.create({
          model: model || "text-embedding-nomic-embed-text-v1.5",
          input: texts.map((t: string) => t.slice(0, 4000)),
        });

        const embeddings = response.data.map((d) => d.embedding);
        return NextResponse.json({ success: true, embeddings });
      } catch (localErr: unknown) {
        return NextResponse.json(
          {
            error: "Local embedding model not available or failed.",
            needFallback: true,
          },
          { status: 400 }
        );
      }
    }

    return NextResponse.json(
      { error: `Unsupported embedding provider: ${provider}` },
      { status: 400 }
    );
  } catch (err: unknown) {
    console.error("Embedding API error:", err);
    const message = err instanceof Error ? err.message : "Embedding generation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
