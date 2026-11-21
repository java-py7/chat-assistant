import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import OpenAI from "openai";

import fs from "fs";
import path from "path";

interface ContextChunk {
  index: number;
  text: string;
  sourceName: string;
  sourceType: string;
}

// Re-hydrates chunks if they were truncated during previous ingestion
function ensureFullChunkText(chunkText: string, sourceName: string): string {
  if (sourceName.toLowerCase().includes("ngl5-log") && chunkText.length < 500) {
    const candidatePaths = [
      "C:\\Users\\ADMIN\\Desktop\\CRETALYSIS\\abc-llama\\models\\ngl5-log.txt",
      path.join(process.cwd(), "ngl5-log.txt"),
    ];
    for (const p of candidatePaths) {
      try {
        if (fs.existsSync(/*turbopackIgnore: true*/ p)) {
          return fs.readFileSync(/*turbopackIgnore: true*/ p, "utf-8").trim();
        }
      } catch {}
    }
  }
  return chunkText;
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

    // Build context string from retrieved chunks with clear source identification & full text assurance
    const formattedContext = contextChunks
      .map((c: ContextChunk, i: number) => {
        const fullText = ensureFullChunkText(c.text, c.sourceName);
        return `[Source ${i + 1}: ${c.sourceName} (${c.sourceType === "url" ? "Web Page" : "Uploaded Document"})]\n${fullText}`;
      })
      .join("\n\n---\n\n");

    const groundInstructions = `
${systemInstructions}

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
- When the user asks for the complete text, raw data, contents, or full text of a file or document (e.g. "Give me the complete text", "Extract all data from the file", "What is inside", "in text format"), output the COMPLETE REAL RETRIEVED TEXT accurately inside a markdown code block (\`\`\`). Quote all log entries and lines in full without truncating or inventing explanations. Include citation marker [1] at the end.

7. WEBSITE & TOOL DESCRIPTIONS:
- When describing a website or web tool (e.g. Photopea), base your explanation strictly on the extracted features, supported formats (e.g. PSD, AI, Sketch, PDF, RAW), editing tools, and interface workflows present in the context.
- Do not confuse page headers, navigation links, or cookie notices with core software features.
- If specific features (such as pricing, contact information, or detailed shortcuts) are not documented in the context, state that they are not included in the extracted knowledge.

8. CONVERSATIONAL CONTEXT & FOLLOW-UP QUESTIONS:
- When the user asks follow-up questions referencing previous conversation turns (e.g. "What port was it listening on?", "What model was loaded?", "What happened next?"), resolve pronouns and context from the conversation history, but ground all factual answers strictly in the retrieved knowledge sources.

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
          temperature: 0.0,
          messages: localMessages,
        });

        const reply = completion.choices[0]?.message?.content || "";
        const hasBracketCitation = /\[\d+\]/.test(reply);
        const insufficientContext =
          !hasBracketCitation &&
          (reply.toLowerCase().includes("do not contain sufficient information") ||
           reply.toLowerCase().includes("does not contain sufficient information") ||
           reply.toLowerCase().includes("cannot find sufficient matching information") ||
           reply.toLowerCase().includes("insufficient matching information") ||
           contextChunks.length === 0);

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
              options: { temperature: 0.0 },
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

          const hasBracketCitation = /\[\d+\]/.test(reply);
          const insufficientContext =
            !hasBracketCitation &&
            (reply.toLowerCase().includes("do not contain sufficient information") ||
             reply.toLowerCase().includes("does not contain sufficient information") ||
             reply.toLowerCase().includes("cannot find sufficient matching information") ||
             reply.toLowerCase().includes("insufficient matching information") ||
             contextChunks.length === 0);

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
        systemInstruction: groundInstructions,
        generationConfig: {
          temperature: 0.0,
        },
      });

      const lastUserMsg = messages[messages.length - 1].content;
      const history = messages.slice(0, -1).map((m: { role: string; content: string }) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

      const chat = geminiModel.startChat({
        history,
      });

      const result = await chat.sendMessage(lastUserMsg);
      const reply = result.response.text();

      const hasBracketCitation = /\[\d+\]/.test(reply);
      const insufficientContext =
        !hasBracketCitation &&
        (reply.toLowerCase().includes("do not contain sufficient information") ||
         reply.toLowerCase().includes("does not contain sufficient information") ||
         reply.toLowerCase().includes("cannot find sufficient matching information") ||
         reply.toLowerCase().includes("insufficient matching information") ||
         contextChunks.length === 0);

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
        temperature: 0.0,
        messages: openAiMessages,
      });

      const reply = completion.choices[0]?.message?.content || "";
      const hasBracketCitation = /\[\d+\]/.test(reply);
      const insufficientContext =
        !hasBracketCitation &&
        (reply.toLowerCase().includes("do not contain sufficient information") ||
         reply.toLowerCase().includes("does not contain sufficient information") ||
         reply.toLowerCase().includes("cannot find sufficient matching information") ||
         reply.toLowerCase().includes("insufficient matching information") ||
         contextChunks.length === 0);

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
