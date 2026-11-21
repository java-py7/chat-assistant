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
  updateMessageFeedback,
  saveUnansweredQuery,
} from "@/lib/storage";
import {
  searchKnowledgeChunks,
  buildCitations,
  generateLocalEmbedding,
} from "@/lib/vector-engine";
import { generateId, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { SourceViewerModal } from "./SourceViewerModal";
import {
  Send,
  Bot,
  User,
  ThumbsUp,
  ThumbsDown,
  Sparkles,
  HelpCircle,
  FileText,
  AlertTriangle,
  RotateCcw,
  Check,
  ChevronRight,
  ExternalLink,
} from "lucide-react";

interface ChatViewProps {
  assistant: Assistant;
  conversation: Conversation | null;
  settings: AppSettings;
  onNewConversation: () => void;
}

export function ChatView({
  assistant,
  conversation,
  settings,
  onNewConversation,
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

  // Load messages when active conversation changes
  useEffect(() => {
    if (conversation) {
      const loaded = getMessages(conversation.id);
      setMessages(loaded);
    } else {
      setMessages([]);
    }
  }, [conversation?.id]);

  // Auto-scroll to bottom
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

    // Ensure we have an active conversation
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
      // Step 1: Retrieve Assistant's Knowledge Chunks from IndexedDB
      const allChunks = await getChunks(assistant.id);

      // Step 2: Vectorize User Query
      let queryEmbedding: number[] = [];
      const activeKey =
        settings.geminiApiKey ||
        settings.openaiApiKey ||
        settings.project2ApiKey;

      if (activeKey) {
        try {
          const provider = settings.geminiApiKey
            ? "gemini"
            : settings.openaiApiKey
            ? "openai"
            : "project2";

          const embedRes = await fetch("/api/embed", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              texts: [query],
              provider,
              apiKey: activeKey,
              customGateway: {
                url: settings.project2GatewayUrl,
                key: settings.project2ApiKey,
                model: settings.project2ModelName,
              },
            }),
          });

          if (embedRes.ok) {
            const data = await embedRes.json();
            if (data.embeddings && data.embeddings[0]) {
              queryEmbedding = data.embeddings[0];
            }
          }
        } catch (embedErr) {
          console.warn("Remote embedding failed for query, using local vector:", embedErr);
        }
      }

      if (queryEmbedding.length === 0) {
        queryEmbedding = generateLocalEmbedding(query);
      }

      // Step 3: Cosine Similarity Vector Search & Top-K Retrieval
      const matches = searchKnowledgeChunks(
        queryEmbedding,
        allChunks,
        assistant.retrievalSettings.topK || 4,
        assistant.retrievalSettings.similarityThreshold || 0.2
      );

      const citations = buildCitations(matches);
      const topSimilarity = matches[0]?.similarity || 0;

      // Step 4: Construct Context-Aware Payload & Call LLM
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
          temperature: assistant.retrievalSettings.temperature,
          apiKey: activeKey,
          customGateway: {
            url: settings.project2GatewayUrl,
            key: settings.project2ApiKey,
            model: settings.project2ModelName,
          },
        }),
      });

      const chatData = await chatRes.json();
      let replyContent = "";
      let isInsufficient = false;

      if (!chatRes.ok) {
        // If API key was missing or request failed, provide grounded notification
        if (chatData.needKey) {
          replyContent = `⚠️ **API Key Required**: To query ${assistant.model}, please configure your API key in **Settings** (gear icon in sidebar).`;
        } else {
          replyContent = `Error generating response: ${chatData.error || "Model request failed"}`;
        }
      } else {
        replyContent = chatData.reply;
        isInsufficient = Boolean(chatData.insufficientContext);
      }

      // If matches are empty or similarity was very low, flag as unanswered/insufficient
      if (matches.length === 0 || isInsufficient) {
        isInsufficient = true;
        saveUnansweredQuery({
          id: generateId("unans"),
          assistantId: assistant.id,
          conversationId: currentConvo.id,
          query,
          reason: matches.length === 0 ? "no_sources" : "insufficient_context",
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
        citations: citations.length > 0 ? citations : undefined,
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
        content: `An error occurred: ${errMsg}. Please verify your network and model settings.`,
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
    const feedback: MessageFeedback = {
      rating,
      timestamp: Date.now(),
    };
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

  // Render clickable citation brackets in text e.g. [1], [2]
  const renderMessageContent = (content: string, citations?: Citation[]) => {
    if (!citations || citations.length === 0) {
      return <div className="whitespace-pre-wrap">{content}</div>;
    }

    // Replace [1], [2] with clickable interactive badge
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
                  className="inline-flex items-center px-1.5 py-0.2 mx-0.5 rounded text-[11px] font-mono font-bold bg-indigo-500/20 text-indigo-400 hover:bg-indigo-500/30 border border-indigo-500/30 transition-colors align-baseline cursor-pointer"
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

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-white dark:bg-[#0B0F17] relative">
      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 space-y-6">
        {messages.length === 0 ? (
          /* Empty / Welcome State */
          <div className="h-full flex flex-col items-center justify-center max-w-lg mx-auto text-center my-auto py-12">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center mb-4 border border-indigo-500/20 shadow-sm">
              <Bot className="w-6 h-6" />
            </div>

            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 mb-1">
              {assistant.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mb-6 leading-relaxed">
              {assistant.description ||
                "Ask questions grounded strictly in this assistant's uploaded documents and approved websites."}
            </p>

            {/* Suggested Starter Prompts */}
            <div className="w-full space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Sample Queries
              </div>
              <button
                onClick={(e) =>
                  handleSendMessage(
                    e,
                    "What are the official working hours and remote work policies?"
                  )
                }
                className="w-full p-3 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/40 hover:bg-slate-100 dark:hover:bg-slate-800/60 text-xs text-left text-slate-700 dark:text-slate-300 transition-all flex items-center justify-between group"
              >
                <span>What are the official working hours and remote work policies?</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-400 transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                onClick={(e) =>
                  handleSendMessage(
                    e,
                    "How many paid time off days do employees get annually and what is parental leave?"
                  )
                }
                className="w-full p-3 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/40 hover:bg-slate-100 dark:hover:bg-slate-800/60 text-xs text-left text-slate-700 dark:text-slate-300 transition-all flex items-center justify-between group"
              >
                <span>How many paid time off days do employees get annually?</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-400 transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                onClick={(e) =>
                  handleSendMessage(
                    e,
                    "What are the expense reimbursement limits for meals during business travel?"
                  )
                }
                className="w-full p-3 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/40 hover:bg-slate-100 dark:hover:bg-slate-800/60 text-xs text-left text-slate-700 dark:text-slate-300 transition-all flex items-center justify-between group"
              >
                <span>What are the expense reimbursement limits for business travel?</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-400 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>
        ) : (
          messages.map((message) => {
            const isUser = message.role === "user";

            return (
              <div
                key={message.id}
                className={`flex gap-3 max-w-3xl mx-auto ${
                  isUser ? "justify-end" : "justify-start"
                }`}
              >
                {!isUser && (
                  <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-500/20 mt-1">
                    <Bot className="w-4 h-4" />
                  </div>
                )}

                <div
                  className={`flex flex-col space-y-2 max-w-[85%] sm:max-w-[78%] ${
                    isUser ? "items-end" : "items-start"
                  }`}
                >
                  {/* Message Bubble */}
                  <div
                    className={`p-4 rounded-2xl text-xs sm:text-sm shadow-sm ${
                      isUser
                        ? "bg-indigo-600 text-white rounded-tr-sm"
                        : "bg-slate-100 dark:bg-slate-900/80 text-slate-800 dark:text-slate-100 rounded-tl-sm border border-slate-200/60 dark:border-slate-800/80"
                    }`}
                  >
                    {isUser ? (
                      <div className="whitespace-pre-wrap">{message.content}</div>
                    ) : (
                      renderMessageContent(message.content, message.citations)
                    )}
                  </div>

                  {/* Assistant Extra: Citations tray & Grounding note */}
                  {!isUser && (
                    <div className="w-full space-y-2 pt-0.5">
                      {/* Insufficient Support Warning Badge */}
                      {message.unanswered && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-500 text-[11px]">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>
                            Question flagged: Insufficient matching knowledge sources.
                          </span>
                        </div>
                      )}

                      {/* Clickable Citations Tray */}
                      {message.citations && message.citations.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[10px] uppercase font-semibold text-slate-400 mr-1 flex items-center gap-1">
                            <FileText className="w-3 h-3" />
                            Sources:
                          </span>
                          {message.citations.map((cite) => (
                            <button
                              key={cite.chunkId}
                              onClick={() => handleCitationClick(cite)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] bg-slate-200/70 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors border border-slate-300/40 dark:border-slate-700/60"
                            >
                              <span className="font-mono text-indigo-400 font-bold">
                                [{cite.citationIndex}]
                              </span>
                              <span className="truncate max-w-[140px]">
                                {cite.sourceName}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {Math.round(cite.similarity * 100)}%
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Feedback Buttons */}
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          onClick={() => handleFeedback(message.id, "thumbs_up")}
                          className={`p-1 rounded text-xs transition-colors ${
                            message.feedback?.rating === "thumbs_up"
                              ? "text-emerald-400 bg-emerald-500/10"
                              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                          }`}
                          title="Accurate and helpful"
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleFeedback(message.id, "thumbs_down")}
                          className={`p-1 rounded text-xs transition-colors ${
                            message.feedback?.rating === "thumbs_down"
                              ? "text-rose-400 bg-rose-500/10"
                              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                          }`}
                          title="Inaccurate or unsupported"
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                        </button>

                        {message.feedback && (
                          <span className="text-[10px] text-slate-400">
                            Feedback recorded
                          </span>
                        )}
                      </div>

                      {/* Feedback Comment Input */}
                      {feedbackNoteInputId === message.id && (
                        <div className="flex items-center gap-2 mt-1 w-full max-w-sm">
                          <input
                            type="text"
                            value={feedbackNoteText}
                            onChange={(e) => setFeedbackNoteText(e.target.value)}
                            placeholder="What was incorrect or missing?"
                            className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 flex-1 focus:outline-none focus:ring-1 focus:ring-indigo-500"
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

                {isUser && (
                  <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 mt-1">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </div>
            );
          })
        )}

        {/* Loading Indicator */}
        {isLoading && (
          <div className="flex gap-3 max-w-3xl mx-auto items-center">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-500/20">
              <Bot className="w-4 h-4 animate-pulse" />
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200/60 dark:border-slate-800/80 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-block w-2 h-2 rounded-full bg-indigo-500 animate-ping" />
              <span>Retrieving knowledge and formulating grounded response...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Bar Area */}
      <div className="p-4 sm:px-8 border-t border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-[#0B0F17]/80 backdrop-blur-md">
        <form
          onSubmit={(e) => handleSendMessage(e)}
          className="max-w-3xl mx-auto relative flex items-center"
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
            className="w-full rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800/80 pl-4 pr-12 py-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 resize-none shadow-sm transition-all"
          />

          <button
            type="submit"
            disabled={!inputText.trim() || isLoading}
            className="absolute right-2.5 p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-30 disabled:hover:bg-indigo-600 text-white transition-all shadow-sm"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        <div className="max-w-3xl mx-auto flex items-center justify-between text-[11px] text-slate-400 mt-2 px-1">
          <span>Model: {assistant.model}</span>
          <span>Prioritizes verified sources with citations</span>
        </div>
      </div>

      {/* Citation Details Modal */}
      <SourceViewerModal
        isOpen={isCitationModalOpen}
        onClose={() => setIsCitationModalOpen(false)}
        citation={selectedCitation}
      />
    </div>
  );
}
