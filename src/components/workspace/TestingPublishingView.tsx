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
  inspectRetrieval,
  generateLocalEmbedding,
  EvaluatedChunk,
  SearchMatch,
} from "@/lib/vector-engine";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  Search,
  Check,
  Copy,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Send,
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
  const [testQuery, setTestQuery] = useState("");
  const [isTesting, setIsTesting] = useState(false);
  const [testResults, setTestResults] = useState<{
    query: string;
    matches: SearchMatch[];
    evaluated: EvaluatedChunk[];
    configuredThreshold: number;
    latencyMs: number;
    passedThreshold: boolean;
  } | null>(null);

  const [unansweredList, setUnansweredList] = useState<UnansweredQuery[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);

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

  const handleRunTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testQuery.trim() || isTesting) return;

    setIsTesting(true);
    const startTime = performance.now();

    try {
      const allChunks = await getChunks(assistant.id);

      // Check embedding dimension used by stored chunks
      const storedDim =
        allChunks.find((c) => c.embedding && c.embedding.length > 0)?.embedding?.length || 384;

      let queryEmbedding: number[] = [];

      // If stored chunks use local 384-dim embeddings, align query with local embedding directly
      if (storedDim === 384) {
        queryEmbedding = generateLocalEmbedding(testQuery.trim(), 384);
      } else {
        const provider = assistant.modelProvider || "gemini";
        const activeKey =
          provider === "openai"
            ? settings.openaiApiKey
            : provider === "gemini"
            ? settings.geminiApiKey
            : undefined;

        if (activeKey || provider === "local") {
          try {
            const embedRes = await fetch("/api/embed", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                texts: [testQuery.trim()],
                provider,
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
            console.warn("Test remote embedding fallback:", embedErr);
          }
        }

        if (queryEmbedding.length === 0) {
          queryEmbedding = generateLocalEmbedding(testQuery.trim(), 384);
        }
      }

      const threshold = assistant.retrievalSettings.similarityThreshold ?? 0.20;
      const retrieval = inspectRetrieval(
        queryEmbedding,
        allChunks,
        assistant.retrievalSettings.topK || 4,
        threshold,
        testQuery.trim()
      );

      const endTime = performance.now();
      const latencyMs = Math.round(endTime - startTime);

      setTestResults({
        query: testQuery.trim(),
        matches: retrieval.matches,
        evaluated: retrieval.evaluated,
        configuredThreshold: threshold,
        latencyMs,
        passedThreshold: retrieval.matches.length > 0,
      });
    } catch (err) {
      console.error("Test error:", err);
    } finally {
      setIsTesting(false);
    }
  };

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
    <div className="space-y-6 select-none">
      {/* Real Usage Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="p-3 bg-neutral-100 dark:bg-[#121212] shadow-xs">
          <div className="text-[11px] font-mono text-neutral-500">CHUNKS</div>
          <div className="text-base font-medium text-black dark:text-white mt-0.5">
            {totalChunks}
          </div>
        </div>

        <div className="p-3 bg-neutral-100 dark:bg-[#121212] shadow-xs">
          <div className="text-[11px] font-mono text-neutral-500">CONVERSATIONS</div>
          <div className="text-base font-medium text-black dark:text-white mt-0.5">
            {convos.length}
          </div>
        </div>

        <div className="p-3 bg-neutral-100 dark:bg-[#121212] shadow-xs">
          <div className="text-[11px] font-mono text-neutral-500">POSITIVE FEEDBACK</div>
          <div className="text-base font-medium text-black dark:text-white mt-0.5">
            {thumbsUpCount}
          </div>
        </div>

        <div className="p-3 bg-neutral-100 dark:bg-[#121212] shadow-xs">
          <div className="text-[11px] font-mono text-neutral-500">UNANSWERED</div>
          <div className="text-base font-medium text-black dark:text-white mt-0.5">
            {unansweredList.length}
          </div>
        </div>
      </div>

      {/* RAG Retrieval Inspector */}
      <div className="p-4 bg-neutral-100 dark:bg-[#121212] space-y-3 shadow-xs">
        <div className="text-xs font-mono font-medium text-black dark:text-white">
          RAG RETRIEVAL INSPECTOR
        </div>

        <form onSubmit={handleRunTest} className="flex gap-2">
          <Input
            value={testQuery}
            onChange={(e) => setTestQuery(e.target.value)}
            placeholder="Type a test query to test vector similarity..."
            disabled={isTesting}
          />
          <Button
            type="submit"
            disabled={isTesting || !testQuery.trim()}
            loading={isTesting}
            size="sm"
            className="shrink-0 bg-black text-white dark:bg-white dark:text-black font-medium"
          >
            <Send className="w-3.5 h-3.5 mr-1" />
            Inspect
          </Button>
        </form>

        {testResults && (
          <div className="pt-2 space-y-3">
            <div className="p-2.5 bg-white dark:bg-[#181818] space-y-1 text-xs font-mono text-neutral-500 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>QUERY: &quot;{testResults.query}&quot;</span>
                <span>THRESHOLD: {Math.round(testResults.configuredThreshold * 100)}%</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-neutral-100 dark:border-neutral-800">
                <span className={testResults.passedThreshold ? "text-emerald-500 font-medium" : "text-amber-500 font-medium"}>
                  STATUS: {testResults.passedThreshold ? `PASSED (${testResults.matches.length} ACCEPTED)` : "ALL BELOW THRESHOLD"}
                </span>
                <span>LATENCY: {testResults.latencyMs}MS · EVALUATED: {testResults.evaluated.length}</span>
              </div>
            </div>

            {testResults.matches.length === 0 ? (
              <div className="p-3 bg-white dark:bg-[#181818] text-xs text-neutral-500 font-mono text-center">
                No matching chunks found above threshold. Guardrail triggered.
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-medium">
                  ACCEPTED CHUNKS PASSED TO MODEL CONTEXT ({testResults.matches.length}):
                </div>
                {testResults.matches.map((match, i) => (
                  <div
                    key={match.chunk.id}
                    className="p-3 bg-white dark:bg-[#181818] text-xs space-y-1 shadow-xs border-l-2 border-emerald-500"
                  >
                    <div className="flex items-center justify-between font-mono">
                      <span className="font-medium text-black dark:text-white">
                        [{i + 1}] {match.chunk.sourceName} (Chunk #{match.chunk.chunkIndex + 1})
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                        {Math.round(match.similarity * 100)}% Score (Accepted)
                      </span>
                    </div>
                    <p className="text-neutral-600 dark:text-neutral-400 font-mono text-[11px] line-clamp-3">
                      {match.chunk.text}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* Display Rejected Chunks with explicit Rejection Reasons */}
            {testResults.evaluated.some((e) => !e.accepted) && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-mono text-neutral-500 font-medium">
                  REJECTED CHUNKS ({testResults.evaluated.filter((e) => !e.accepted).length}):
                </div>
                {testResults.evaluated
                  .filter((e) => !e.accepted)
                  .map((evalEntry) => (
                    <div
                      key={`rej_${evalEntry.chunk.id}`}
                      className="p-2.5 bg-neutral-50 dark:bg-[#101010] text-[11px] space-y-1 font-mono text-neutral-500"
                    >
                      <div className="flex items-center justify-between">
                        <span className="truncate max-w-[200px] sm:max-w-[280px]">
                          {evalEntry.chunk.sourceName} (Chunk #{evalEntry.chunk.chunkIndex + 1})
                        </span>
                        <span className="text-amber-600 dark:text-amber-500">
                          {Math.round(evalEntry.similarity * 100)}% Score
                        </span>
                      </div>
                      <div className="text-[10px] text-neutral-400 italic">
                        Reason: {evalEntry.rejectionReason || "Below threshold"}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Publishing Controls */}
      <div className="p-4 bg-neutral-100 dark:bg-[#121212] space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="text-xs font-mono font-medium text-black dark:text-white">
            PUBLISHING STATUS: {assistant.status.toUpperCase()}
          </div>
          <Button
            onClick={handleTogglePublish}
            size="xs"
            variant="secondary"
            className="text-xs font-mono uppercase"
          >
            {assistant.status === "published" ? "Unpublish to Draft" : "Publish Assistant"}
          </Button>
        </div>

        <div>
          <label className="block text-[11px] font-mono text-neutral-500 mb-1">
            SHAREABLE DIRECT URL
          </label>
          <div className="flex items-center gap-2">
            <input
              readOnly
              value={
                typeof window !== "undefined"
                  ? `${window.location.origin}/?assistant=${assistant.id}`
                  : ""
              }
              className="w-full rounded-none border-0 bg-white dark:bg-[#181818] px-3 py-2 text-xs font-mono text-neutral-500 truncate select-all"
            />
            <Button size="xs" variant="secondary" onClick={handleCopyShareLink}>
              {copiedLink ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Unanswered Queries Log */}
      <div className="p-4 bg-neutral-100 dark:bg-[#121212] space-y-3 shadow-xs">
        <div className="text-xs font-mono font-medium text-black dark:text-white">
          UNANSWERED QUESTIONS REVIEW ({unansweredList.length})
        </div>

        {unansweredList.length === 0 ? (
          <div className="py-4 text-center text-xs text-neutral-400 font-mono">
            No unanswered questions logged.
          </div>
        ) : (
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {unansweredList.map((item) => (
              <div
                key={item.id}
                className="py-2.5 flex items-center justify-between gap-4 text-xs"
              >
                <div>
                  <div className="font-medium text-black dark:text-white">
                    &ldquo;{item.query}&rdquo;
                  </div>
                  <div className="text-[10px] text-neutral-400 font-mono mt-0.5">
                    {item.reason === "no_sources" ? "No Sources" : "Insufficient Context"} ·{" "}
                    {formatDate(item.createdAt)}
                  </div>
                </div>

                <button
                  onClick={() => handleDeleteUnanswered(item.id)}
                  className="p-1 text-neutral-400 hover:text-red-500 transition-colors"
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
