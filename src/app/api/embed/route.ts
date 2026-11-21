import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import OpenAI from "openai";


export async function POST(req: NextRequest) {
  try {
    const {
      texts,
      model = "gemini-text-embedding-004",
      provider = "gemini",
      apiKey,
      customGateway,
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

      // Embed each text (batching or sequential for rate-limit protection)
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

    // 3. Project 2 Gateway / OpenAI-Compatible Runtime
    if (provider === "project2" || customGateway?.url) {
      const baseURL = customGateway?.url || "http://localhost:11434/v1";
      const key = customGateway?.key || apiKey || "not-needed";
      const modelName = customGateway?.model || "text-embedding-3-small";

      const client = new OpenAI({ baseURL, apiKey: key });
      const response = await client.embeddings.create({
        model: modelName,
        input: texts.map((t: string) => t.slice(0, 4000)),
      });

      const embeddings = response.data.map((d) => d.embedding);
      return NextResponse.json({ success: true, embeddings });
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
