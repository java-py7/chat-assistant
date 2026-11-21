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
      temperature = 0.2,
      apiKey,
      customGateway,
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

    const isGemini = model.startsWith("gemini");
    const isOpenAI = model.startsWith("gpt");
    const isProject2 = model === "project2-gateway" || Boolean(customGateway?.url);

    // 1. Google Gemini
    if (isGemini) {
      const key = apiKey || process.env.GEMINI_API_KEY;
      if (!key) {
        return NextResponse.json(
          {
            error:
              "Google Gemini API Key is required. Please set it in Settings or your environment variable.",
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

      // Format conversation history for Gemini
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

    // 2. OpenAI
    if (isOpenAI) {
      const key = apiKey || process.env.OPENAI_API_KEY;
      if (!key) {
        return NextResponse.json(
          {
            error:
              "OpenAI API Key is required. Please set it in Settings or your environment variable.",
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

    // 3. Project 2 Model Gateway / OpenAI-Compatible Runtime
    if (isProject2) {
      const baseURL = customGateway?.url || "http://localhost:11434/v1";
      const key = customGateway?.key || apiKey || "not-needed";
      const modelName = customGateway?.model || "llama3";

      const client = new OpenAI({ baseURL, apiKey: key });
      const gatewayMessages = [
        { role: "system" as const, content: groundInstructions },
        ...messages.map((m: { role: string; content: string }) => ({
          role: (m.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
          content: m.content,
        })),
      ];

      const completion = await client.chat.completions.create({
        model: modelName,
        temperature: Math.min(Math.max(temperature, 0), 1),
        messages: gatewayMessages,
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

    return NextResponse.json({ error: `Unsupported model: ${model}` }, { status: 400 });
  } catch (err: unknown) {
    console.error("Chat API error:", err);
    const message = err instanceof Error ? err.message : "Chat generation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
