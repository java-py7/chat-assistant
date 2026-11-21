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
      const allChunks = await getChunks(assistant.id);

      let queryEmbedding: number[] = [];
      const currentProvider = assistant.modelProvider || "gemini";
      const activeKey =
        currentProvider === "openai"
          ? settings.openaiApiKey
          : currentProvider === "gemini"
          ? settings.geminiApiKey
          : undefined;

      if (activeKey || currentProvider === "local") {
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
            if (data.embeddings && data.embeddings[0]) {
              queryEmbedding = data.embeddings[0];
            }
          }
        } catch (embedErr) {
          console.warn("Remote embedding fallback:", embedErr);
        }
      }

      if (queryEmbedding.length === 0) {
        queryEmbedding = generateLocalEmbedding(query);
      }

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

      const matches = searchKnowledgeChunks(
        queryEmbedding,
        allChunks,
        assistant.retrievalSettings.topK || 4,
        assistant.retrievalSettings.similarityThreshold || 0.20,
        query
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

      const chatRes = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: chatHistory,
          contextChunks,
          systemInstructions: assistant.systemInstructions,
          model: assistant.model,
          provider: currentProvider,
          temperature: assistant.retrievalSettings.temperature,
          apiKey: activeKey,
          localUrl: settings.localServerUrl,
        }),
      });

      const chatData = await chatRes.json();
      let replyContent = "";
      let isInsufficient = false;

      if (!chatRes.ok) {
        const isCompleteTextRequest = /\b(complete\s+text|all\s+data|all\s+text|full\s+text|raw\s+text|show\s+(me\s+)?the\s+text|return\s+(the\s+)?text|extract\s+all)\b/i.test(query);
        if (isCompleteTextRequest && matches.length > 0) {
          // Directly fulfill complete text / raw data requests from retrieved chunk
          replyContent = `Here is the extracted text from **${matches[0].chunk.sourceName}**:\n\n\`\`\`\n${matches.map((m) => m.chunk.text).join("\n\n")}\n\`\`\`\n[1]`;
          isInsufficient = false;
        } else if (chatData.needKey) {
          replyContent = `⚠️ **API Key Required**: To query ${assistant.model}, please configure your API key in **Sidebar → API Keys & Runtime**.`;
        } else {
          replyContent = `Error generating response: ${chatData.error || "Model request failed"}`;
        }
      } else {
        replyContent = chatData.reply;
        isInsufficient = Boolean(chatData.insufficientContext);
      }

      // Check if reply explicitly indicated missing context
      if (
        replyContent.toLowerCase().includes("do not contain sufficient information") ||
        replyContent.toLowerCase().includes("not enough information in the provided") ||
        replyContent.toLowerCase().includes("could not find sufficient") ||
        replyContent.toLowerCase().includes("does not contain information")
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
          activeCitations = citations.filter((c) => citedNums.has(c.citationIndex));
        } else {
          // If no bracket citations were placed in text, keep top matching chunk that was provided
          activeCitations = [citations[0]];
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
