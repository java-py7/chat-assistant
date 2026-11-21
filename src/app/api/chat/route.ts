import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import OpenAI from "openai";

interface ContextChunk {
  index: number;
  text: string;
  sourceName: string;
  sourceType: string;
}

export async function POST(req: NextRequest) {
  try {
    const {
      messages,
      contextChunks = [],
      systemInstructions = "You are a knowledgeable, accurate enterprise assistant.",
      model = "gemini-2.0-flash",
      provider = "gemini",
      temperature = 0.2,
      apiKey,
      localUrl = "http://localhost:11434",
    } = await req.json();

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json({ error: "messages array is required" }, { status: 400 });
    }

    // Insufficient-Source Guardrail: If no context chunks were retrieved, do NOT call the model.
    if (!contextChunks || contextChunks.length === 0) {
      return NextResponse.json({
        success: true,
        reply: "The provided company knowledge sources do not contain sufficient information to answer this question.",
        insufficientContext: true,
      });
    }

    // Build context string from retrieved chunks with clear source identification
    const formattedContext = contextChunks
      .map(
        (c: ContextChunk, i: number) =>
          `[Source ${i + 1}: ${c.sourceName} (${c.sourceType === "url" ? "Web Page" : "Uploaded Document"})]\n${c.text}`
      )
      .join("\n\n---\n\n");

    const groundInstructions = `
${systemInstructions}

### CORE GROUNDING & RETRIEVAL-AUGMENTED INSTRUCTIONS:
You are an enterprise knowledge assistant answering strictly on behalf of the company using the provided knowledge sources.
1. Prioritize and base your answers STRICTLY on the AVAILABLE KNOWLEDGE CONTEXT below.
2. When the user asks about the contents, text, or summary of an uploaded file or document, return the REAL retrieved text and facts accurately. NEVER invent file contents, fake sections, fake policies, fake authors, or fake metadata.
3. Every factual statement in your response MUST be cited with [1], [2], etc., corresponding to [Source 1], [Source 2], etc.
4. Only cite a source if the fact is directly and explicitly stated in that specific source. Do not cite unrelated sources.
5. If the provided knowledge context does not contain sufficient information to answer the user's question, you MUST explicitly respond with:
"The provided company knowledge sources do not contain sufficient information to answer this question."
Do NOT attempt to guess, extrapolate, or invent answers from external pretraining data.

### AVAILABLE KNOWLEDGE CONTEXT:
${formattedContext}
`.trim();

    const isLocal = provider === "local" || Boolean(localUrl && !apiKey);
    const isGemini = provider === "gemini" || (model.startsWith("gemini") && !isLocal);
    const isOpenAI = provider === "openai" || (model.startsWith("gpt") && !isLocal);

    // 1. Local Model Runtime (Ollama / Local Server)
    if (isLocal) {
      const baseUrl = (localUrl || "http://localhost:11434").replace(/\/$/, "");

      try {
        // Attempt OpenAI-compatible endpoint first (/v1/chat/completions)
        const localClient = new OpenAI({
          baseURL: `${baseUrl}/v1`,
          apiKey: "local-no-key-required",
        });

        const localMessages = [
          { role: "system" as const, content: groundInstructions },
          ...messages.map((m: { role: string; content: string }) => ({
            role: (m.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
            content: m.content,
          })),
        ];

        const completion = await localClient.chat.completions.create({
          model: model || "llama3",
          temperature: Math.min(Math.max(temperature, 0), 1),
          messages: localMessages,
        });

        const reply = completion.choices[0]?.message?.content || "";
        const insufficientContext =
          reply.toLowerCase().includes("do not contain sufficient information") ||
          reply.toLowerCase().includes("not enough information in the provided") ||
          reply.toLowerCase().includes("could not find sufficient") ||
          reply.toLowerCase().includes("does not contain information") ||
          contextChunks.length === 0;

        return NextResponse.json({
          success: true,
          reply,
          insufficientContext,
        });
      } catch (openAiCompatErr) {
        // Fallback to Ollama native chat endpoint (/api/chat)
        try {
          const ollamaRes = await fetch(`${baseUrl}/api/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: model || "llama3",
              stream: false,
              options: { temperature },
              messages: [
                { role: "system", content: groundInstructions },
                ...messages.map((m: { role: string; content: string }) => ({
                  role: m.role,
                  content: m.content,
                })),
              ],
            }),
          });

          if (!ollamaRes.ok) {
            const errData = await ollamaRes.text();
            throw new Error(`Ollama chat error (${ollamaRes.status}): ${errData}`);
          }

          const ollamaData = await ollamaRes.json();
          const reply = ollamaData?.message?.content || "";

          const insufficientContext =
            reply.toLowerCase().includes("do not contain sufficient information") ||
            reply.toLowerCase().includes("not enough information in the provided") ||
            reply.toLowerCase().includes("could not find sufficient") ||
            reply.toLowerCase().includes("does not contain information") ||
            contextChunks.length === 0;

          return NextResponse.json({
            success: true,
            reply,
            insufficientContext,
          });
        } catch (ollamaErr: unknown) {
          console.error("Local inference error:", ollamaErr);
          const msg = ollamaErr instanceof Error ? ollamaErr.message : "Failed to connect to local model";
          return NextResponse.json(
            {
              error: `Local inference failed at ${baseUrl}: ${msg}. Please ensure your local server is running and the model '${model}' is loaded.`,
            },
            { status: 502 }
          );
        }
      }
    }

    // 2. Google Gemini
    if (isGemini) {
      const key = apiKey || process.env.GEMINI_API_KEY;
      if (!key) {
        return NextResponse.json(
          {
            error:
              "Google Gemini API Key is required. Please configure your key in Sidebar → API Keys & Runtime.",
            needKey: true,
          },
          { status: 400 }
        );
      }

      const genAI = new GoogleGenerativeAI(key);
      const geminiModel = genAI.getGenerativeModel({
        model: model || "gemini-2.0-flash",
        generationConfig: {
          temperature: Math.min(Math.max(temperature, 0), 1),
        },
      });

      const lastUserMsg = messages[messages.length - 1].content;
      const history = messages.slice(0, -1).map((m: { role: string; content: string }) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

      const chat = geminiModel.startChat({
        history: [
          { role: "user", parts: [{ text: groundInstructions }] },
          {
            role: "model",
            parts: [
              {
                text: "Understood. I will strictly prioritize the provided company knowledge sources, quote and summarize actual file contents faithfully without hallucinating, cite them as [1], [2], etc., and clearly state if the sources do not contain sufficient information.",
              },
            ],
          },
          ...history,
        ],
      });

      const result = await chat.sendMessage(lastUserMsg);
      const reply = result.response.text();

      const insufficientContext =
        reply.toLowerCase().includes("do not contain sufficient information") ||
        reply.toLowerCase().includes("not enough information in the provided") ||
        reply.toLowerCase().includes("could not find sufficient") ||
        reply.toLowerCase().includes("does not contain information") ||
        contextChunks.length === 0;

      return NextResponse.json({
        success: true,
        reply,
        insufficientContext,
      });
    }

    // 3. OpenAI
    if (isOpenAI) {
      const key = apiKey || process.env.OPENAI_API_KEY;
      if (!key) {
        return NextResponse.json(
          {
            error:
              "OpenAI API Key is required. Please configure your key in Sidebar → API Keys & Runtime.",
            needKey: true,
          },
          { status: 400 }
        );
      }

      const client = new OpenAI({ apiKey: key });
      const openAiMessages = [
        { role: "system" as const, content: groundInstructions },
        ...messages.map((m: { role: string; content: string }) => ({
          role: (m.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
          content: m.content,
        })),
      ];

      const completion = await client.chat.completions.create({
        model: model || "gpt-4o-mini",
        temperature: Math.min(Math.max(temperature, 0), 1),
        messages: openAiMessages,
      });

      const reply = completion.choices[0]?.message?.content || "";
      const insufficientContext =
        reply.toLowerCase().includes("do not contain sufficient information") ||
        reply.toLowerCase().includes("not enough information in the provided") ||
        reply.toLowerCase().includes("could not find sufficient") ||
        reply.toLowerCase().includes("does not contain information") ||
        contextChunks.length === 0;

      return NextResponse.json({
        success: true,
        reply,
        insufficientContext,
      });
    }

    return NextResponse.json({ error: `Unsupported model provider: ${provider}` }, { status: 400 });
  } catch (err: unknown) {
    console.error("Chat API error:", err);
    const message = err instanceof Error ? err.message : "Chat generation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
