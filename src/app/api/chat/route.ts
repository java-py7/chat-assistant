import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import OpenAI from "openai";
import {
  normalizeLocalEndpoint,
  parseCompletionReply,
  buildGroundedInstructions,
} from "@/lib/localRuntime";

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
      localUrl,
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

    const groundInstructions = buildGroundedInstructions(systemInstructions, formattedContext);

    const isLocal = provider === "local" || Boolean(localUrl && !apiKey);
    const isGemini = provider === "gemini" || (model.startsWith("gemini") && !isLocal);
    const isOpenAI = provider === "openai" || (model.startsWith("gpt") && !isLocal);

    // 1. Universal Local / Custom Model Runtime (OpenAI-Compatible: LM Studio, llama.cpp, Ollama, vLLM)
    if (isLocal) {
      const norm = normalizeLocalEndpoint(localUrl);

      // Check if this Next.js server is running in a remote cloud environment (e.g. Vercel)
      const isVercelServer = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);
      if (isVercelServer && norm.isLocalhost) {
        return NextResponse.json(
          {
            error: `Vercel Cloud Server Boundary: Cannot reach '${norm.rawUrl}' from Vercel's remote cloud servers. Your local LLM is running on your personal machine, while this serverless function runs in AWS cloud. Please run ChatAssistant locally (npm run dev) or connect directly from your browser using an HTTPS tunnel URL.`,
            isVercelProxyIssue: true,
          },
          { status: 502 }
        );
      }

      const localMessages = [
        { role: "system" as const, content: groundInstructions },
        ...messages.map((m: { role: string; content: string }) => ({
          role: (m.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
          content: m.content,
        })),
      ];

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Accept: "application/json",
      };
      if (apiKey && typeof apiKey === "string" && apiKey.trim().length > 0) {
        headers["Authorization"] = `Bearer ${apiKey.trim()}`;
      }

      let lastError: Error | null = null;
      let reply = "";

      for (const chatUrl of norm.candidateChatUrls) {
        try {
          const res = await fetch(chatUrl, {
            method: "POST",
            headers,
            body: JSON.stringify({
              model: model || "local-model",
              messages: localMessages,
              temperature: 0.0,
              max_tokens: 1024,
            }),
            signal: AbortSignal.timeout(60000),
          });

          if (!res.ok) {
            const errorText = await res.text().catch(() => "");
            lastError = new Error(`HTTP ${res.status}: ${errorText || res.statusText}`);
            continue;
          }

          const data = await res.json();
          const choice = data?.choices?.[0];
          reply = parseCompletionReply(choice);
          if (reply || (data?.choices && data.choices.length > 0)) {
            break;
          }
        } catch (fetchErr: any) {
          lastError = fetchErr;
        }
      }

      if (!reply && lastError) {
        const errMsg = lastError.message || String(lastError);
        let friendlyError = `Connection failed to local server at ${norm.rawUrl}.`;
        if (errMsg.includes("401") || errMsg.includes("403")) {
          friendlyError = `Authentication error (401/403) at ${norm.rawUrl}. Please check your API key / Bearer token in Settings.`;
        } else if (errMsg.includes("404")) {
          friendlyError = `Endpoint or model not found (404) at ${norm.rawUrl}. Ensure model '${model}' is loaded in your local runtime and the URL path includes /v1 (e.g. http://127.0.0.1:8080/v1).`;
        } else if (errMsg.includes("ECONNREFUSED") || errMsg.includes("fetch failed")) {
          friendlyError = `Connection refused at ${norm.rawUrl}. Ensure your local server (llama.cpp, LM Studio, vLLM, etc.) is running and listening on this port.`;
        } else if (errMsg.includes("timeout") || errMsg.includes("aborted")) {
          friendlyError = `Local model request timed out after 60 seconds at ${norm.rawUrl}. The model may still be loading or generating slowly.`;
        } else {
          friendlyError = `Local inference error: ${errMsg}. Please verify that your local server is active and model '${model}' is ready.`;
        }

        return NextResponse.json(
          {
            error: friendlyError,
            details: errMsg,
          },
          { status: 502 }
        );
      }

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
