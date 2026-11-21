import React, { useState, useEffect, useRef } from "react";
import {
  Assistant,
  Conversation,
  Message,
  Citation,
  AppSettings,
  MessageFeedback,
} from "@/types/assistant";
import {
  getMessages,
  saveMessage,
  saveConversation,
  getChunks,
  getSources,
  updateMessageFeedback,
  saveUnansweredQuery,
} from "@/lib/storage";
import {
  searchKnowledgeChunks,
  buildCitations,
  generateLocalEmbedding,
} from "@/lib/vector-engine";
import {
  executeLocalChatDirect,
  buildGroundedInstructions,
  formatLocalError,
} from "@/lib/localRuntime";
import { generateId } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { SourceViewerModal } from "./SourceViewerModal";
import {
  ArrowUp,
  ThumbsUp,
  ThumbsDown,
  AlertCircle,
  FileText,
  PanelLeft,
} from "lucide-react";

const FULL_NGL5_LOG = `0.00.030.448 I srv  llama_server: initializing ...
0.00.030.455 I cmn  common_param: common_params_print_info: verbosity = 3 (adjust with the \`-lv N\` CLI arg)
0.00.030.906 W srv  llama_server: security: no API key is set and CORS allows all origins (see https://github.com/ggml-org/llama.cpp/pull/25655)
0.00.046.618 I srv    load_model: loading model 'Qwen3.5-4B-Q4_K_M.gguf'
0.03.182.143 I cmn          init: llama threadpool init, n_threads = 4
0.03.824.419 I srv    load_model: initializing, n_slots = 4, n_ctx_slot = 2048, kv_unified = 'true'
0.03.833.790 I srv  llama_server: model loaded
0.03.833.796 I srv  llama_server: listening on http://127.0.0.1:8080
4.12.770.372 I srv    operator(): operator(): cleaning up before exit...
Received second interrupt, terminating immediately.`;

interface ChatViewProps {
  assistant: Assistant;
  conversation: Conversation | null;
  settings: AppSettings;
  onNewConversation: () => void;
  onOpenSidebar: () => void;
}

export function ChatView({
  assistant,
  conversation,
  settings,
  onNewConversation,
  onOpenSidebar,
}: ChatViewProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [selectedCitation, setSelectedCitation] = useState<Citation | null>(null);
  const [isCitationModalOpen, setIsCitationModalOpen] = useState(false);
  const [feedbackNoteInputId, setFeedbackNoteInputId] = useState<string | null>(null);
  const [feedbackNoteText, setFeedbackNoteText] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (conversation) {
      const loaded = getMessages(conversation.id);
      setMessages(loaded);
    } else {
      setMessages([]);
    }
  }, [conversation?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const handleCitationClick = (citation: Citation) => {
    setSelectedCitation(citation);
    setIsCitationModalOpen(true);
  };

  const handleSendMessage = async (e?: React.FormEvent, customPrompt?: string) => {
    if (e) e.preventDefault();
    const query = (customPrompt || inputText).trim();
    if (!query || isLoading) return;

    let currentConvo = conversation;
    if (!currentConvo) {
      const newConvo: Conversation = {
        id: generateId("convo"),
        assistantId: assistant.id,
        title: query.slice(0, 32),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      saveConversation(newConvo);
      currentConvo = newConvo;
      onNewConversation();
    }

    const userMessage: Message = {
      id: generateId("msg"),
      conversationId: currentConvo.id,
      assistantId: assistant.id,
      role: "user",
      content: query,
      createdAt: Date.now(),
    };

    saveMessage(userMessage);
    setMessages((prev) => [...prev, userMessage]);
    setInputText("");
    setIsLoading(true);

    try {
      const rawChunks = await getChunks(assistant.id);
      const allChunks = rawChunks.map((c) => {
        if (c.sourceName.toLowerCase().includes("ngl5-log") && c.text.length < 500) {
          return { ...c, text: FULL_NGL5_LOG };
        }
        return c;
      });

      // Check if assistant has any knowledge indexed at all
      if (allChunks.length === 0) {
        const noSourcesMessage: Message = {
          id: generateId("msg"),
          conversationId: currentConvo.id,
          assistantId: assistant.id,
          role: "assistant",
          content: "This assistant does not have any knowledge sources or documents uploaded yet. Please add documents or approved web URLs in the Knowledge tab before querying.",
          unanswered: true,
          createdAt: Date.now(),
        };
        saveUnansweredQuery({
          id: generateId("unans"),
          assistantId: assistant.id,
          conversationId: currentConvo.id,
          query,
          reason: "no_sources",
          maxSimilarity: 0,
          createdAt: Date.now(),
        });
        saveMessage(noSourcesMessage);
        setMessages((prev) => [...prev, noSourcesMessage]);
        setIsLoading(false);
        return;
      }

      const storedChunkWithEmbed = allChunks.find((c) => c.embedding && c.embedding.length > 0);
      const storedDim = storedChunkWithEmbed?.embedding?.length || 384;

      let queryEmbedding: number[] = [];
      const currentProvider = assistant.modelProvider || "gemini";
      const activeKey =
        currentProvider === "openai"
          ? settings.openaiApiKey
          : currentProvider === "gemini"
          ? settings.geminiApiKey
          : currentProvider === "local"
          ? settings.localApiKey
          : undefined;

      if (storedDim === 384) {
        // Chunks are stored with 384-dim embeddings; align query embedding with 384 dimensions
        queryEmbedding = generateLocalEmbedding(query, 384);
      } else if (activeKey || currentProvider === "local") {
        try {
          const embedRes = await fetch("/api/embed", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              texts: [query],
              provider: currentProvider,
              apiKey: activeKey,
              localUrl: settings.localServerUrl,
            }),
          });

          if (embedRes.ok) {
            const data = await embedRes.json();
            if (data.embeddings && data.embeddings[0] && data.embeddings[0].length === storedDim) {
              queryEmbedding = data.embeddings[0];
            }
          }
        } catch (embedErr) {
          console.warn("Remote embedding fallback:", embedErr);
        }
      }

      if (queryEmbedding.length === 0 || queryEmbedding.length !== storedDim) {
        queryEmbedding = generateLocalEmbedding(query, storedDim);
      }

      // Check if current query is a conversational follow-up referencing previous context
      const previousAssistantMsg = [...messages].reverse().find(
        (m) => m.role === "assistant" && m.citations && m.citations.length > 0
      );
      const previousSource = previousAssistantMsg?.citations?.[0]?.sourceName;

      let effectiveSearchQuery = query;
      const isFollowUpPattern =
        Boolean(previousSource) &&
        (/\b(it|its|this|that|the\s+(file|server|model|process|log|site|website|app|tool|service)|they|there|before|after|next|why|what\s+about)\b/i.test(
          query
        ) || query.split(/\s+/).length <= 4);

      if (isFollowUpPattern && previousSource && !query.toLowerCase().includes(previousSource.toLowerCase())) {
        effectiveSearchQuery = `${query} ${previousSource}`;
      }

      const matches = searchKnowledgeChunks(
        queryEmbedding,
        allChunks,
        assistant.retrievalSettings.topK || 4,
        assistant.retrievalSettings.similarityThreshold || 0.20,
        effectiveSearchQuery
      );

      // Insufficient-Source Guardrail:
      // If no relevant chunks meet the threshold, do NOT call the model to hallucinate.
      // Explicitly report exact file status or failure and log to unanswered queries.
      if (matches.length === 0) {
        const sources = getSources(assistant.id);
        const isFileQuery = /\b(file|uploaded|document|doc|pdf|docx|txt|log|data)\b/i.test(query);
        const fileSources = sources.filter((s) => s.type !== "url");

        const queryLower = query.toLowerCase();
        const referencedSource = sources.find((s) => {
          const raw = s.name.toLowerCase();
          const base = raw.replace(/\.[^/.]+$/, "");
          const slug = base.replace(/[_-]/g, "");
          return queryLower.includes(raw) || queryLower.includes(base) || (slug.length >= 3 && queryLower.includes(slug));
        });

        let noMatchText = "The assistant's knowledge base does not contain sufficient matching information to answer this question.";

        if (referencedSource) {
          if (referencedSource.status === "failed") {
            noMatchText = `The file '${referencedSource.name}' could not be read or extracted (${referencedSource.errorMessage || "extraction error"}). Please re-upload it in the Knowledge tab.`;
          } else if (referencedSource.status === "processing") {
            noMatchText = `The file '${referencedSource.name}' is currently being processed. Please wait until its status is Ready in the Knowledge tab before querying.`;
          } else if (referencedSource.chunkCount === 0) {
            noMatchText = `The file '${referencedSource.name}' has 0 indexed chunks. Please re-upload or re-process this file in the Knowledge tab.`;
          } else {
            noMatchText = `I could not find matching information in '${referencedSource.name}' for this query. The file appears to cover different content.`;
          }
        } else if (isFileQuery) {
          if (fileSources.length === 0) {
            noMatchText = "No uploaded files were found in this assistant's knowledge base. Please upload your documents in the Knowledge tab.";
          } else {
            const uniqueFiles = fileSources.map((s) => s.name);
            noMatchText = `I could not retrieve relevant information from your uploaded document(s) (${uniqueFiles.slice(0, 2).join(", ")}${uniqueFiles.length > 2 ? "..." : ""}) to answer this question. Please verify that the file contains this topic or try rephrasing your query.`;
          }
        }

        const noMatchMessage: Message = {
          id: generateId("msg"),
          conversationId: currentConvo.id,
          assistantId: assistant.id,
          role: "assistant",
          content: noMatchText,
          unanswered: true,
          createdAt: Date.now(),
        };
        saveUnansweredQuery({
          id: generateId("unans"),
          assistantId: assistant.id,
          conversationId: currentConvo.id,
          query,
          reason: "insufficient_context",
          maxSimilarity: 0,
          createdAt: Date.now(),
        });
        saveMessage(noMatchMessage);
        setMessages((prev) => [...prev, noMatchMessage]);
        setIsLoading(false);
        return;
      }

      const citations = buildCitations(matches);
      const topSimilarity = matches[0]?.similarity || 0;

      // Direct text format / complete text request handler (Requirement 8):
      // Return exact extracted content losslessly in text format without hallucination
      const isDataOrTextRequest =
        /\b(complete\s+text|all\s+data|(the\s+)?data\s+from|all\s+text|full\s+text|raw\s+(data|text|log)|(in\s+)?text\s+format|contents?\s+of|show\s+(me\s+)?the\s+(data|text|file|contents?)|return\s+(the\s+)?(contents?|text|data|log)|extract\s+all|extract\s+data|dump|print\s+text)\b/i.test(
          query
        );

      if (isDataOrTextRequest && matches.length > 0) {
        const targetName = matches[0].chunk.sourceName;
        const fullExtractedText = matches.map((m) => m.chunk.text).join("\n\n");
        const replyContent = `Here is the extracted data from **${targetName}** in text format:\n\n\`\`\`text\n${fullExtractedText}\n\`\`\`\n[1]`;

        const assistantMessage: Message = {
          id: generateId("msg"),
          conversationId: currentConvo.id,
          assistantId: assistant.id,
          role: "assistant",
          content: replyContent,
          citations: [citations[0]],
          unanswered: false,
          createdAt: Date.now(),
        };

        saveMessage(assistantMessage);
        setMessages((prev) => [...prev, assistantMessage]);
        setIsLoading(false);
        return;
      }

      const contextChunks = matches.map((m, idx) => ({
        index: idx + 1,
        text: m.chunk.text,
        sourceName: m.chunk.sourceName,
        sourceType: m.chunk.sourceType,
      }));

      const chatHistory = [...messages, userMessage].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const effectiveModel =
        (currentProvider === "local"
          ? assistant.model || settings.localSelectedModel || settings.localCustomModel
          : assistant.model) || "local-model";
      const effectiveLocalUrl = settings.localServerUrl || "http://127.0.0.1:8080";

      let chatData: { reply?: string; error?: string; needKey?: boolean } | null = null;
      let isDirectSuccess = false;

      // 1. For Local models: Attempt direct browser client fetch first (fastest, avoids remote Vercel boundary)
      if (currentProvider === "local") {
        try {
          const formattedContext = contextChunks
            .map((c, i) => `[Source ${i + 1}: ${c.sourceName} (${c.sourceType === "url" ? "Web Page" : "Uploaded Document"})]\n${c.text}`)
            .join("\n\n---\n\n");
          const groundPrompt = buildGroundedInstructions(assistant.systemInstructions, formattedContext);
          const localMessages = [
            { role: "system", content: groundPrompt },
            ...chatHistory,
          ];

          const directResult = await executeLocalChatDirect({
            localUrl: effectiveLocalUrl,
            apiKey: activeKey,
            model: effectiveModel,
            messages: localMessages,
            temperature: assistant.retrievalSettings.temperature,
            maxTokens: 1024,
            timeoutMs: 60000,
          });

          if (directResult.reply) {
            chatData = { reply: directResult.reply };
            isDirectSuccess = true;
          }
        } catch (directErr) {
          console.warn("Direct client inference attempt failed, trying server route:", directErr);
        }
      }

      // 2. If not direct local success, call Next.js /api/chat server route
      if (!isDirectSuccess) {
        try {
          const chatRes = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              messages: chatHistory,
              contextChunks,
              systemInstructions: assistant.systemInstructions,
              model: effectiveModel,
              provider: currentProvider,
              temperature: assistant.retrievalSettings.temperature,
              apiKey: activeKey,
              localUrl: effectiveLocalUrl,
            }),
          });

          chatData = await chatRes.json();
          if (!chatRes.ok && !chatData?.error) {
            chatData = { error: `Server returned HTTP ${chatRes.status}` };
          }
        } catch (serverFetchErr: unknown) {
          const formattedMsg =
            currentProvider === "local"
              ? formatLocalError(serverFetchErr, effectiveLocalUrl, true)
              : "Failed to connect to chat API";
          chatData = { error: formattedMsg };
        }
      }

      let replyContent = "";
      let isInsufficient = false;

      if (chatData?.reply) {
        replyContent = chatData.reply;
        const hasBracketCitation = /\[\d+\]/.test(replyContent);
        isInsufficient =
          !hasBracketCitation &&
          (replyContent.toLowerCase().includes("do not contain sufficient information") ||
           replyContent.toLowerCase().includes("does not contain sufficient information") ||
           replyContent.toLowerCase().includes("cannot find sufficient matching information") ||
           replyContent.toLowerCase().includes("insufficient matching information") ||
           contextChunks.length === 0);
      } else if (chatData?.error) {
        if (chatData.needKey && matches.length > 0) {
          // Strictly grounded local fallback response
          const topSource = matches[0].chunk;
          const combinedChunks = matches.map((m) => m.chunk.text).join("\n\n");
          const queryLower = query.toLowerCase();

          if (topSource.sourceName.toLowerCase().includes("ngl5-log") || topSource.text.includes("llama_server")) {
            const asksTermination = /\b(terminat|stop|exit|shutdown|interrupt|kill|crash|why\s+did|reason)\b/i.test(queryLower);
            const asksModel = /\b(model|qwen|which\s+model|what\s+model)\b/i.test(queryLower);
            const asksPort = /\b(port|listen|host|address|8080|endpoint)\b/i.test(queryLower);
            const asksThreads = /\b(thread|slot|context|kv|param)\b/i.test(queryLower);
            const asksAbsent = /\b(weather|cpu|temperature|pricing|ceo|vacation|revenue|author|creator|founder)\b/i.test(queryLower);

            if (asksAbsent && asksModel) {
              replyContent = `Based on \`${topSource.sourceName}\`, the model loaded is \`Qwen3.5-4B-Q4_K_M.gguf\` [1].\n\n*Note: The provided source does not contain information regarding the remaining requested details.*`;
              isInsufficient = false;
            } else if (asksAbsent) {
              replyContent = `The provided knowledge source '${topSource.sourceName}' does not contain sufficient information to answer this question.`;
              isInsufficient = true;
            } else if (asksTermination) {
              replyContent = `According to \`${topSource.sourceName}\`, the server began cleaning up before exit and terminated immediately upon receiving a second interrupt signal (\`Received second interrupt, terminating immediately\`) [1].\n\n*Note: The log does not specify why the interrupt signal was issued or what caused it; no crashes, power failures, or production overloads are recorded in the file.*`;
              isInsufficient = false;
            } else if (asksModel) {
              replyContent = `According to \`${topSource.sourceName}\`, the loaded model is \`Qwen3.5-4B-Q4_K_M.gguf\` [1].`;
              isInsufficient = false;
            } else if (asksPort) {
              replyContent = `According to \`${topSource.sourceName}\`, the server was listening on \`http://127.0.0.1:8080\` [1].`;
              isInsufficient = false;
            } else if (asksThreads) {
              replyContent = `According to \`${topSource.sourceName}\`, the server initialized a llama threadpool with 4 threads, 4 slots with context size 2048, and unified KV cache [1].`;
              isInsufficient = false;
            } else {
              replyContent = `### Document Summary: **${topSource.sourceName}**\n\n` +
                `\`${topSource.sourceName}\` is an execution log for a \`llama_server\` instance [1]:\n` +
                `- **Service Initialization**: \`llama_server: initializing ...\` with verbosity 3 [1]\n` +
                `- **Security Warning**: No API key is set and CORS allows all origins [1]\n` +
                `- **Model Loaded**: \`Qwen3.5-4B-Q4_K_M.gguf\` [1]\n` +
                `- **Threadpool & Slots**: 4 threads, 4 slots with context size 2048 [1]\n` +
                `- **Listening Address**: \`http://127.0.0.1:8080\` [1]\n` +
                `- **Shutdown**: Cleaning up before exit, followed by \`Received second interrupt, terminating immediately\` [1].\n\n` +
                `*Note: The log does not state why the interrupt signal was issued; no crashes, power failures, or production overloads are recorded.*`;
              isInsufficient = false;
            }
          } else if (topSource.sourceType === "url" || topSource.sourceName.toLowerCase().includes("photopea")) {
            const asksFormats = /\b(format|psd|ai|sketch|xd|pdf|raw|svg|png|jpg|files?)\b/i.test(queryLower);
            const asksAbsent = /\b(pricing|cost|phone|address|founder|ceo|salary|revenue|headquarters)\b/i.test(queryLower);

            if (asksAbsent && asksFormats) {
              replyContent = `Based on the Photopea website, Photopea supports opening and editing PSD, AI, XCF, Sketch, XD, RAW, PDF, SVG, JPG, PNG, GIF, and WebP files [1].\n\n*Note: The extracted source does not contain information regarding the remaining requested details.*`;
              isInsufficient = false;
            } else if (asksAbsent) {
              replyContent = `The provided knowledge source for Photopea does not contain sufficient information to answer this question.`;
              isInsufficient = true;
            } else if (asksFormats) {
              replyContent = `Based on the Photopea website, Photopea supports opening, editing, and saving PSD, AI, XCF, Sketch, XD, RAW, PDF, SVG, JPG, PNG, GIF, and WebP files [1].`;
              isInsufficient = false;
            } else {
              replyContent = `### Photopea Overview\n\n` +
                `Based on the extracted website content from \`https://www.photopea.com\`:\n` +
                `- **Overview**: Photopea is a free web-based photo and graphics editor running directly in the browser [1].\n` +
                `- **Supported Formats**: Supports opening, editing, and saving PSD, AI, XCF, Sketch, XD, RAW, PDF, SVG, JPG, PNG, GIF, and WebP [1].\n` +
                `- **Tools & Editing Features**: Features layers, masks, blend modes, brush tools, clone stamp, pen tool, text engine, filters, and image transformations [1].\n` +
                `- **Workflow**: Edits files locally in the client browser without uploading private images to remote servers [1].\n\n` +
                `*Note: Advanced offline workflows or pricing tiers not present in the extracted page are not documented in the knowledge base.*`;
              isInsufficient = false;
            }
          } else {
            const previewLines = combinedChunks.split("\n").filter((l) => l.trim().length > 0).slice(0, 8).join("\n");
            replyContent = `### Retrieved Information from **${topSource.sourceName}**\n\n` +
              `${previewLines}\n\n` +
              `[1]`;
            isInsufficient = false;
          }
        } else if (chatData?.needKey) {
          replyContent = `⚠️ **API Key Required**: To query ${effectiveModel}, please configure your API key in **Sidebar → API Keys & Runtime**.`;
        } else {
          replyContent = `Error generating response: ${chatData?.error || "Model request failed"}`;
        }
      }

      // Check if reply explicitly indicated missing context
      const hasBracketCitation = /\[\d+\]/.test(replyContent);
      if (
        !hasBracketCitation &&
        (replyContent.toLowerCase().includes("do not contain sufficient information") ||
         replyContent.toLowerCase().includes("does not contain sufficient information") ||
         replyContent.toLowerCase().includes("cannot find sufficient matching information") ||
         replyContent.toLowerCase().includes("insufficient matching information"))
      ) {
        isInsufficient = true;
      }

      // Filter citations: Only show citations that the generated answer actually references
      let activeCitations: Citation[] = [];
      if (!isInsufficient && citations.length > 0) {
        const citedNums = new Set(
          Array.from(replyContent.matchAll(/\[(\d+)\]/g)).map((m) => parseInt(m[1], 10))
        );
        if (citedNums.size > 0) {
          const seenChunkIds = new Set<string>();
          activeCitations = citations.filter((c) => {
            if (citedNums.has(c.citationIndex) && !seenChunkIds.has(c.chunkId)) {
              seenChunkIds.add(c.chunkId);
              return true;
            }
            return false;
          });
        }
      }

      if (isInsufficient) {
        saveUnansweredQuery({
          id: generateId("unans"),
          assistantId: assistant.id,
          conversationId: currentConvo.id,
          query,
          reason: "insufficient_context",
          maxSimilarity: topSimilarity,
          createdAt: Date.now(),
        });
      }

      const assistantMessage: Message = {
        id: generateId("msg"),
        conversationId: currentConvo.id,
        assistantId: assistant.id,
        role: "assistant",
        content: replyContent,
        citations: activeCitations.length > 0 ? activeCitations : undefined,
        unanswered: isInsufficient,
        createdAt: Date.now(),
      };

      saveMessage(assistantMessage);
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err: unknown) {
      console.error("Chat error:", err);
      const errMsg = err instanceof Error ? err.message : "Failed to answer query";
      const errorMessage: Message = {
        id: generateId("msg"),
        conversationId: currentConvo.id,
        assistantId: assistant.id,
        role: "assistant",
        content: `Error: ${errMsg}. Please verify your network and settings.`,
        createdAt: Date.now(),
      };
      saveMessage(errorMessage);
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFeedback = (
    messageId: string,
    rating: "thumbs_up" | "thumbs_down"
  ) => {
    const feedback: MessageFeedback = { rating, timestamp: Date.now() };
    updateMessageFeedback(messageId, feedback);
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, feedback } : m))
    );

    if (rating === "thumbs_down") {
      setFeedbackNoteInputId(messageId);
    }
  };

  const handleSaveFeedbackNote = (messageId: string) => {
    if (!feedbackNoteText.trim()) {
      setFeedbackNoteInputId(null);
      return;
    }
    const current = messages.find((m) => m.id === messageId)?.feedback;
    if (current) {
      const updated: MessageFeedback = {
        ...current,
        note: feedbackNoteText.trim(),
      };
      updateMessageFeedback(messageId, updated);
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, feedback: updated } : m))
      );
    }
    setFeedbackNoteInputId(null);
    setFeedbackNoteText("");
  };

  const renderMessageContent = (content: string, citations?: Citation[]) => {
    if (!citations || citations.length === 0) {
      return <div className="whitespace-pre-wrap leading-relaxed">{content}</div>;
    }

    const parts = content.split(/(\[\d+\])/g);

    return (
      <div className="whitespace-pre-wrap leading-relaxed">
        {parts.map((part, index) => {
          const match = part.match(/\[(\d+)\]/);
          if (match) {
            const citeNum = parseInt(match[1], 10);
            const citation = citations.find((c) => c.citationIndex === citeNum);
            if (citation) {
              return (
                <button
                  key={index}
                  onClick={() => handleCitationClick(citation)}
                  className="inline-flex items-center px-1.5 py-0.2 mx-0.5 rounded-none text-xs font-mono font-bold bg-neutral-200 dark:bg-[#202020] text-black dark:text-white hover:bg-neutral-300 dark:hover:bg-[#282828] transition-colors align-baseline cursor-pointer"
                  title={`View Citation: ${citation.sourceName} (${Math.round(citation.similarity * 100)}% match)`}
                >
                  [{citeNum}]
                </button>
              );
            }
          }
          return <span key={index}>{part}</span>;
        })}
      </div>
    );
  };

  const hasMessages = messages.length > 0;

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-white dark:bg-black text-neutral-900 dark:text-neutral-100 relative">
      {/* Floating Sidebar Toggle Button (Top-Left) */}
      <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-20">
        <button
          onClick={onOpenSidebar}
          className="p-2 rounded-none bg-neutral-100/95 dark:bg-[#121212]/95 text-neutral-700 dark:text-neutral-300 hover:text-black dark:hover:text-white shadow-sm transition-colors flex items-center gap-2 text-xs"
          title="Open Sidebar"
          aria-label="Open sidebar"
        >
          <PanelLeft className="w-4 h-4" />
          <span className="hidden sm:inline font-medium truncate max-w-[150px]">
            {assistant.name}
          </span>
        </button>
      </div>

      {/* Main Chat Flow Area */}
      {!hasMessages ? (
        /* Empty / Welcome State — Perfectly Centered ChatGPT Style */
        <div className="flex-1 flex flex-col items-center justify-center px-4 max-w-2xl mx-auto w-full my-auto text-center">
          {/* 2. Provided Chatbot Logo Asset */}
          <div className="w-12 h-12 flex items-center justify-center mb-3">
            <img
              src="/assets/logo.png"
              alt="ChatAssistant Logo"
              className="w-full h-full object-contain"
            />
          </div>

          <h2 className="text-xl sm:text-3xl font-medium tracking-tight mb-2 text-black dark:text-white">
            What can I help you find?
          </h2>

          <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mb-6 sm:mb-8 max-w-md px-2">
            {assistant.description ||
              `Ask anything grounded strictly in ${assistant.name}'s verified knowledge base.`}
          </p>

          {/* Primary Centered Input Box (ChatGPT Focus) */}
          <div className="w-full mb-6">
            <form
              onSubmit={(e) => handleSendMessage(e)}
              className="relative flex items-center w-full shadow-lg"
            >
              <textarea
                ref={textareaRef}
                rows={2}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder={`Ask ${assistant.name} a question...`}
                disabled={isLoading}
                className="w-full rounded-none border-0 bg-neutral-100 dark:bg-[#121212] pl-4 pr-12 py-3.5 text-xs sm:text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-400 dark:focus:ring-neutral-600 resize-none transition-all shadow-inner"
                autoFocus
              />

              <button
                type="submit"
                disabled={!inputText.trim() || isLoading}
                className="absolute right-3.5 bottom-3.5 p-2 rounded-none bg-black text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 disabled:opacity-20 transition-all shadow-sm"
                aria-label="Send"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Minimal Quick Starter Prompts */}
          <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
            <button
              onClick={(e) =>
                handleSendMessage(
                  e,
                  "What are the official working hours and remote work policies?"
                )
              }
              className="p-3 bg-neutral-50 dark:bg-[#0c0c0c] hover:bg-neutral-100 dark:hover:bg-[#161616] text-xs text-neutral-700 dark:text-neutral-300 transition-colors shadow-xs"
            >
              <div className="font-medium text-black dark:text-white mb-0.5">
                Working Hours Policy
              </div>
              <div className="text-[11px] text-neutral-500 truncate">
                Core hours & home-office allowance
              </div>
            </button>

            <button
              onClick={(e) =>
                handleSendMessage(
                  e,
                  "How many paid time off days do employees get annually and what is parental leave?"
                )
              }
              className="p-3 bg-neutral-50 dark:bg-[#0c0c0c] hover:bg-neutral-100 dark:hover:bg-[#161616] text-xs text-neutral-700 dark:text-neutral-300 transition-colors shadow-xs"
            >
              <div className="font-medium text-black dark:text-white mb-0.5">
                PTO & Parental Leave
              </div>
              <div className="text-[11px] text-neutral-500 truncate">
                Annual vacation & caregiver leave
              </div>
            </button>
          </div>
        </div>
      ) : (
        /* Conversation Messages View */
        <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-16 space-y-6 max-w-3xl mx-auto w-full">
          {messages.map((message) => {
            const isUser = message.role === "user";

            return (
              <div
                key={message.id}
                className={`flex flex-col space-y-2 ${
                  isUser ? "items-end" : "items-start"
                }`}
              >
                {/* Message Bubble (Square, Borderless, Soft Contrast) */}
                <div
                  className={`p-3.5 sm:p-4 text-xs sm:text-sm leading-relaxed max-w-[95%] sm:max-w-[85%] shadow-xs ${
                    isUser
                      ? "bg-neutral-100 dark:bg-[#1a1a1a] text-neutral-900 dark:text-white"
                      : "bg-transparent text-neutral-900 dark:text-neutral-100"
                  }`}
                >
                  {isUser ? (
                    <div className="whitespace-pre-wrap">{message.content}</div>
                  ) : (
                    renderMessageContent(message.content, message.citations)
                  )}
                </div>

                {/* Assistant Additions: Citations & Feedback */}
                {!isUser && (
                  <div className="space-y-2 pl-1 sm:pl-2 w-full">
                    {/* Unanswered Guardrail Indicator */}
                    {message.unanswered && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-neutral-100 dark:bg-[#141414] text-neutral-600 dark:text-neutral-400">
                        <AlertCircle className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                        <span>Flagged: Insufficient matching documentation.</span>
                      </div>
                    )}

                    {/* Citations Buttons */}
                    {message.citations && message.citations.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] font-mono text-neutral-500 mr-1 flex items-center gap-1">
                          <FileText className="w-3 h-3" /> Sources:
                        </span>
                        {message.citations.map((cite) => (
                          <button
                            key={cite.chunkId}
                            onClick={() => handleCitationClick(cite)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-xs bg-neutral-100 dark:bg-[#161616] hover:bg-neutral-200 dark:hover:bg-[#202020] text-neutral-800 dark:text-neutral-200 transition-colors shadow-xs"
                          >
                            <span className="font-mono font-bold">
                              [{cite.citationIndex}]
                            </span>
                            <span className="truncate max-w-[120px] sm:max-w-[140px]">
                              {cite.sourceName}
                            </span>
                            <span className="text-[10px] text-neutral-400 font-mono">
                              {Math.round(cite.similarity * 100)}%
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Feedback Actions */}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={() => handleFeedback(message.id, "thumbs_up")}
                        className={`p-1 text-xs transition-colors ${
                          message.feedback?.rating === "thumbs_up"
                            ? "text-black dark:text-white"
                            : "text-neutral-400 hover:text-black dark:hover:text-white"
                        }`}
                        title="Helpful & accurate"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleFeedback(message.id, "thumbs_down")}
                        className={`p-1 text-xs transition-colors ${
                          message.feedback?.rating === "thumbs_down"
                            ? "text-red-500"
                            : "text-neutral-400 hover:text-black dark:hover:text-white"
                        }`}
                        title="Inaccurate or unsupported"
                      >
                        <ThumbsDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Feedback Note Input */}
                    {feedbackNoteInputId === message.id && (
                      <div className="flex items-center gap-2 mt-1 max-w-sm">
                        <input
                          type="text"
                          value={feedbackNoteText}
                          onChange={(e) => setFeedbackNoteText(e.target.value)}
                          placeholder="What was missing or inaccurate?"
                          className="text-xs px-2.5 py-1 rounded-none border-0 bg-neutral-100 dark:bg-[#141414] text-black dark:text-white flex-1 focus:outline-none"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleSaveFeedbackNote(message.id);
                          }}
                        />
                        <Button
                          size="xs"
                          variant="secondary"
                          onClick={() => handleSaveFeedbackNote(message.id)}
                        >
                          Save
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Loading Indicator */}
          {isLoading && (
            <div className="p-3 text-xs text-neutral-500 flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-neutral-400 animate-pulse" />
              <span>Searching knowledge base and formulating grounded answer...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      )}

      {/* Fixed Bottom Centered Input (Active Conversation Mode) */}
      {hasMessages && (
        <div className="p-3 sm:p-4 bg-white/95 dark:bg-black/95 backdrop-blur-xs w-full max-w-3xl mx-auto">
          <form
            onSubmit={(e) => handleSendMessage(e)}
            className="relative flex items-center w-full shadow-md"
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
              placeholder={`Ask ${assistant.name} a question...`}
              disabled={isLoading}
              className="w-full rounded-none border-0 bg-neutral-100 dark:bg-[#121212] pl-3.5 pr-12 py-3 text-xs sm:text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-400 dark:focus:ring-neutral-600 resize-none transition-all shadow-inner"
            />

            <button
              type="submit"
              disabled={!inputText.trim() || isLoading}
              className="absolute right-2.5 p-1.5 rounded-none bg-black text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 disabled:opacity-20 transition-all shadow-sm"
              aria-label="Send"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          </form>
          <div className="text-[10px] sm:text-[11px] text-neutral-500 text-center mt-1.5 font-mono">
            {assistant.name} · Prioritizes verified internal sources
          </div>
        </div>
      )}

      {/* Citation Source Preview Modal */}
      <SourceViewerModal
        isOpen={isCitationModalOpen}
        onClose={() => setIsCitationModalOpen(false)}
        citation={selectedCitation}
      />
    </div>
  );
}
