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
    matches: { chunk: KnowledgeChunk; similarity: number }[];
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
          <div className="pt-2 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono text-neutral-500">
              <span>
                STATUS:{" "}
                {testResults.passedThreshold
                  ? `PASSED (${testResults.matches.length} MATCHES)`
                  : "BELOW THRESHOLD"}
              </span>
              <span>LATENCY: {testResults.latencyMs}MS</span>
            </div>

            {testResults.matches.length === 0 ? (
              <div className="p-3 bg-white dark:bg-[#181818] text-xs text-neutral-500 font-mono text-center">
                No matching chunks found above threshold. Guardrail triggered.
              </div>
            ) : (
              <div className="space-y-1.5">
                {testResults.matches.map((match, i) => (
                  <div
                    key={match.chunk.id}
                    className="p-3 bg-white dark:bg-[#181818] text-xs space-y-1 shadow-xs"
                  >
                    <div className="flex items-center justify-between font-mono">
                      <span className="font-medium text-black dark:text-white">
                        [{i + 1}] {match.chunk.sourceName} (Chunk #{match.chunk.chunkIndex + 1})
                      </span>
                      <span className="text-neutral-500">
                        {Math.round(match.similarity * 100)}% Match
                      </span>
                    </div>
                    <p className="text-neutral-600 dark:text-neutral-400 font-mono text-[11px] line-clamp-2">
                      {match.chunk.text}
                    </p>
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
