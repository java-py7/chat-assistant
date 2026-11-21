import React, { useState, useEffect } from "react";
import {
  Assistant,
  KnowledgeSource,
  KnowledgeChunk,
  UnansweredQuery,
  AppSettings,
} from "@/types/assistant";
import {
  saveAssistant,
  getChunks,
  getConversations,
  getMessages,
  getUnansweredQueries,
  deleteUnansweredQuery,
} from "@/lib/storage";
import {
  searchKnowledgeChunks,
  generateLocalEmbedding,
} from "@/lib/vector-engine";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import {
  FlaskConical,
  Share2,
  CheckCircle2,
  AlertTriangle,
  Copy,
  ExternalLink,
  Layers,
  MessageSquare,
  ThumbsUp,
  ThumbsDown,
  Trash2,
  Search,
  ArrowRight,
  ShieldAlert,
  Send,
  Sparkles,
} from "lucide-react";

interface TestingPublishingViewProps {
  assistant: Assistant;
  sources: KnowledgeSource[];
  settings: AppSettings;
  onUpdateAssistant: (updated: Assistant) => void;
}

export function TestingPublishingView({
  assistant,
  sources,
  settings,
  onUpdateAssistant,
}: TestingPublishingViewProps) {
  // Test State
  const [testQuery, setTestQuery] = useState("");
  const [isTesting, setIsTesting] = useState(false);
  const [testResults, setTestResults] = useState<{
    matches: { chunk: KnowledgeChunk; similarity: number }[];
    latencyMs: number;
    passedThreshold: boolean;
  } | null>(null);

  // Unanswered Queries & Stats
  const [unansweredList, setUnansweredList] = useState<UnansweredQuery[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);

  // Load Real Stats
  const convos = getConversations(assistant.id);
  const allMessages = convos.flatMap((c) => getMessages(c.id));
  const thumbsUpCount = allMessages.filter(
    (m) => m.feedback?.rating === "thumbs_up"
  ).length;
  const thumbsDownCount = allMessages.filter(
    (m) => m.feedback?.rating === "thumbs_down"
  ).length;
  const totalChunks = sources.reduce((acc, s) => acc + s.chunkCount, 0);

  useEffect(() => {
    setUnansweredList(getUnansweredQueries(assistant.id));
  }, [assistant.id]);

  // Handle Live RAG Test
  const handleRunTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testQuery.trim() || isTesting) return;

    setIsTesting(true);
    const startTime = performance.now();

    try {
      const allChunks = await getChunks(assistant.id);

      // Generate embedding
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
              texts: [testQuery.trim()],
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
          console.warn("Test remote embedding fallback:", embedErr);
        }
      }

      if (queryEmbedding.length === 0) {
        queryEmbedding = generateLocalEmbedding(testQuery.trim());
      }

      const matches = searchKnowledgeChunks(
        queryEmbedding,
        allChunks,
        assistant.retrievalSettings.topK || 4,
        assistant.retrievalSettings.similarityThreshold || 0.2
      );

      const endTime = performance.now();
      const latencyMs = Math.round(endTime - startTime);

      setTestResults({
        matches,
        latencyMs,
        passedThreshold:
          matches.length > 0 &&
          matches[0].similarity >=
            (assistant.retrievalSettings.similarityThreshold || 0.2),
      });
    } catch (err) {
      console.error("Test error:", err);
    } finally {
      setIsTesting(false);
    }
  };

  // Toggle Published State
  const handleTogglePublish = () => {
    const newStatus = assistant.status === "published" ? "draft" : "published";
    const updated = {
      ...assistant,
      status: newStatus as Assistant["status"],
      updatedAt: Date.now(),
    };
    saveAssistant(updated);
    onUpdateAssistant(updated);
  };

  const handleCopyShareLink = () => {
    const url = `${window.location.origin}/?assistant=${assistant.id}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleDeleteUnanswered = (id: string) => {
    deleteUnansweredQuery(id);
    setUnansweredList((prev) => prev.filter((q) => q.id !== id));
  };

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-8 space-y-8 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200/80 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-indigo-500" />
            Testing, Publishing & Analytics
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Validate retrieval quality, configure publishing lifecycle, and audit unanswered questions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge
            variant={assistant.status === "published" ? "success" : "warning"}
            className="uppercase tracking-wider font-semibold"
          >
            {assistant.status}
          </Badge>
          <Button
            onClick={handleTogglePublish}
            size="sm"
            variant={assistant.status === "published" ? "outline" : "primary"}
          >
            {assistant.status === "published" ? "Unpublish to Draft" : "Publish Assistant"}
          </Button>
        </div>
      </div>

      {/* Real Usage & Knowledge Status Strip (No fabricated data) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs mb-1">
            <Layers className="w-3.5 h-3.5 text-indigo-400" />
            Sources & Chunks
          </div>
          <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {sources.length}{" "}
            <span className="text-xs font-normal text-slate-400">
              ({totalChunks} chunks)
            </span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs mb-1">
            <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
            Conversations
          </div>
          <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {convos.length}{" "}
            <span className="text-xs font-normal text-slate-400">
              ({allMessages.length} msgs)
            </span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs mb-1">
            <ThumbsUp className="w-3.5 h-3.5 text-emerald-400" />
            Positive Feedback
          </div>
          <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
            {thumbsUpCount}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs mb-1">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
            Unanswered Queries
          </div>
          <div className="text-lg font-bold text-amber-600 dark:text-amber-400">
            {unansweredList.length}
          </div>
        </div>
      </div>

      {/* RAG Retrieval Inspector / Test Area */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-indigo-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Interactive Retrieval Inspector
            </h3>
          </div>
          <span className="text-[11px] text-slate-400">
            Tests vector cosine similarity matching against IndexedDB
          </span>
        </div>

        <form onSubmit={handleRunTest} className="flex gap-2">
          <Input
            value={testQuery}
            onChange={(e) => setTestQuery(e.target.value)}
            placeholder="Type a test question to inspect retrieved chunks..."
            icon={<Search className="w-3.5 h-3.5 text-slate-400" />}
            disabled={isTesting}
          />
          <Button
            type="submit"
            disabled={isTesting || !testQuery.trim()}
            loading={isTesting}
            size="sm"
            className="shrink-0 bg-indigo-600 hover:bg-indigo-500 text-white"
          >
            <Send className="w-3.5 h-3.5 mr-1" />
            Inspect Matches
          </Button>
        </form>

        {testResults && (
          <div className="pt-2 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                {testResults.passedThreshold ? (
                  <Badge variant="success" className="gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    Passed Similarity Threshold ({testResults.matches.length} matched)
                  </Badge>
                ) : (
                  <Badge variant="warning" className="gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    Below Threshold / Insufficient Knowledge
                  </Badge>
                )}
              </div>
              <span className="text-[11px] text-slate-400 font-mono">
                Latency: {testResults.latencyMs}ms
              </span>
            </div>

            {testResults.matches.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-xs text-slate-500 text-center">
                No matching chunks found above threshold{" "}
                {assistant.retrievalSettings.similarityThreshold}. The assistant
                will correctly trigger its grounding guardrail and state that
                sufficient info is not available.
              </div>
            ) : (
              <div className="space-y-2">
                {testResults.matches.map((match, i) => (
                  <div
                    key={match.chunk.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <span className="font-mono text-indigo-400">
                          #{i + 1}
                        </span>
                        {match.chunk.sourceName} (Chunk #{match.chunk.chunkIndex + 1})
                      </span>
                      <span className="font-mono text-[11px] font-bold text-emerald-500">
                        {Math.round(match.similarity * 100)}% Match
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 font-mono text-[11px] leading-relaxed line-clamp-3">
                      {match.chunk.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Publishing & Sharing Workflow */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 shadow-sm space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
          <Share2 className="w-4 h-4 text-violet-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Publishing & Access Configuration
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-medium text-slate-900 dark:text-slate-100">
              Access Visibility:{" "}
              <span className="capitalize font-mono text-indigo-400">
                {assistant.visibility}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {assistant.visibility === "private"
                ? "Restricted strictly to the creator on this browser device."
                : assistant.visibility === "workspace"
                ? "Accessible to verified workspace members with role-based policies."
                : "Publicly shareable via direct URL or embedded portal."}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-medium text-slate-900 dark:text-slate-100">
              Shareable Direct Link
            </div>
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={
                  typeof window !== "undefined"
                    ? `${window.location.origin}/?assistant=${assistant.id}`
                    : ""
                }
                className="w-full bg-white dark:bg-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] text-slate-400 truncate select-all"
              />
              <Button size="xs" variant="secondary" onClick={handleCopyShareLink}>
                {copiedLink ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Unanswered or Insufficiently Supported Questions Review */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Unanswered / Insufficiently Supported Questions ({unansweredList.length})
            </h3>
          </div>
          <span className="text-[11px] text-slate-400">
            Identifies gaps in your company documentation
          </span>
        </div>

        {unansweredList.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 rounded-xl bg-slate-50/50 dark:bg-slate-900/30">
            <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-1 opacity-70" />
            No unanswered questions logged yet. All queries have been answered
            with grounded citations.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {unansweredList.map((item) => (
              <div
                key={item.id}
                className="py-3 flex items-start justify-between gap-4"
              >
                <div>
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    &ldquo;{item.query}&rdquo;
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-1">
                    <Badge variant="warning">
                      {item.reason === "no_sources"
                        ? "No Sources"
                        : "Insufficient Content"}
                    </Badge>
                    <span>Logged on {formatDate(item.createdAt)}</span>
                  </div>
                </div>

                <button
                  onClick={() => handleDeleteUnanswered(item.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                  title="Mark as resolved / Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
