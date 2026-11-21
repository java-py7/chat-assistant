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

    // Build context string from retrieved chunks
    let formattedContext = "";
    if (contextChunks.length > 0) {
      formattedContext = contextChunks
        .map(
          (c: ContextChunk, i: number) =>
            `[Source ${i + 1}: ${c.sourceName}]\n${c.text}`
        )
        .join("\n\n---\n\n");
    }

    const groundInstructions = `
${systemInstructions}

### CORE GROUNDING & RETRIEVAL-AUGMENTED INSTRUCTIONS:
You are answering questions on behalf of the company using the provided knowledge sources.
1. Prioritize the company knowledge provided below. Base your answers strictly on this context.
2. Whenever you state facts from the context, include citation markers such as [1], [2], etc., corresponding to [Source 1], [Source 2], etc.
3. GROUNDING ENFORCEMENT: If the provided knowledge sources do not contain sufficient information to answer the user's question, you MUST clearly state:
"The provided company knowledge sources do not contain sufficient information to answer this question."
Do NOT fabricate, guess, extrapolate, or invent internal company facts, policies, dates, or contact details.

### AVAILABLE KNOWLEDGE CONTEXT:
${formattedContext ? formattedContext : "(No knowledge sources were matched for this query)"}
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
                text: "Understood. I will strictly prioritize the provided company knowledge sources, cite them as [1], [2], etc., and clearly state if the sources do not contain sufficient information.",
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
