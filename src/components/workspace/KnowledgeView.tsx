import React, { useState, useRef } from "react";
import {
  Assistant,
  KnowledgeSource,
  KnowledgeChunk,
  AppSettings,
  SourceType,
} from "@/types/assistant";
import {
  saveSource,
  deleteSource,
  saveChunks,
  getChunks,
} from "@/lib/storage";
import { chunkText } from "@/lib/text-processing";
import { generateLocalEmbedding } from "@/lib/vector-engine";
import { generateId, formatBytes, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import {
  Upload,
  Globe,
  FileText,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Layers,
  Sparkles,
  FileCode,
  FileCheck,
  Plus,
} from "lucide-react";

interface KnowledgeViewProps {
  assistant: Assistant;
  sources: KnowledgeSource[];
  settings: AppSettings;
  onRefreshSources: () => void;
}

export function KnowledgeView({
  assistant,
  sources,
  settings,
  onRefreshSources,
}: KnowledgeViewProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [urlError, setUrlError] = useState("");
  const [isScraping, setIsScraping] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // File Upload & Pipeline Handler
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploading(true);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const filename = file.name;
      const ext = filename.split(".").pop()?.toLowerCase();

      let sourceType: SourceType = "txt";
      if (ext === "pdf") sourceType = "pdf";
      else if (ext === "docx") sourceType = "docx";
      else if (ext === "txt" || ext === "md" || ext === "json" || ext === "csv")
        sourceType = "txt";
      else {
        alert(
          `Unsupported file type .${ext}. Only PDF, DOCX, and TXT are supported.`
        );
        continue;
      }

      const sourceId = generateId("src");
      const initialSource: KnowledgeSource = {
        id: sourceId,
        assistantId: assistant.id,
        name: filename,
        type: sourceType,
        size: file.size,
        chunkCount: 0,
        status: "processing",
        createdAt: Date.now(),
      };

      // Save initial processing status
      saveSource(initialSource);
      onRefreshSources();

      try {
        setUploadStatusText(`Extracting text from ${filename}...`);

        let extractedText = "";

        if (sourceType === "txt") {
          extractedText = await file.text();
        } else {
          // Send to server-side parser
          const formData = new FormData();
          formData.append("file", file);

          const res = await fetch("/api/parse-doc", {
            method: "POST",
            body: formData,
          });

          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || "Failed to parse document");
          }
          extractedText = data.text;
        }

        if (!extractedText.trim()) {
          throw new Error("No readable text found in document.");
        }

        // 3. Divide into chunks
        setUploadStatusText(`Dividing ${filename} into semantic chunks...`);
        const textChunks = chunkText(extractedText, {
          maxChunkSize: 700,
          chunkOverlap: 100,
        });

        if (textChunks.length === 0) {
          throw new Error("Text was too short to create chunks.");
        }

        // 4. Generate Embeddings
        setUploadStatusText(
          `Generating vector embeddings for ${textChunks.length} chunks...`
        );

        let embeddings: number[][] = [];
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
                texts: textChunks,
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
              const embedData = await embedRes.json();
              if (embedData.embeddings && embedData.embeddings.length === textChunks.length) {
                embeddings = embedData.embeddings;
              }
            }
          } catch (embedErr) {
            console.warn(
              "Remote embedding failed, falling back to local vectorizer:",
              embedErr
            );
          }
        }

        // Fallback to deterministic local high-performance vector representation if remote failed
        if (embeddings.length === 0) {
          embeddings = textChunks.map((chunk) => generateLocalEmbedding(chunk));
        }

        // 5. Build Chunk Objects
        const knowledgeChunks: KnowledgeChunk[] = textChunks.map(
          (text, idx) => ({
            id: generateId("chk"),
            assistantId: assistant.id,
            sourceId,
            sourceName: filename,
            sourceType,
            chunkIndex: idx,
            text,
            embedding: embeddings[idx],
          })
        );

        // 6. Save Chunks in IndexedDB
        setUploadStatusText(`Indexing ${textChunks.length} chunks into storage...`);
        await saveChunks(assistant.id, knowledgeChunks);

        // 7. Update Source status to completed
        saveSource({
          ...initialSource,
          charCount: extractedText.length,
          chunkCount: knowledgeChunks.length,
          status: "completed",
        });
      } catch (err: unknown) {
        console.error("Ingestion error:", err);
        const errMsg = err instanceof Error ? err.message : "Processing failed";
        saveSource({
          ...initialSource,
          status: "failed",
          errorMessage: errMsg,
        });
      }

      onRefreshSources();
    }

    setIsUploading(false);
    setUploadStatusText("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // Website Scrape Handler
  const handleWebsiteScrape = async (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError("");

    if (!websiteUrl.trim()) {
      setUrlError("Please enter a valid website URL");
      return;
    }

    try {
      const parsed = new URL(websiteUrl.trim());
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        setUrlError("URL must begin with http:// or https://");
        return;
      }
    } catch {
      setUrlError("Please enter a valid, well-formed URL");
      return;
    }

    setIsScraping(true);
    const sourceId = generateId("src");
    const sourceName = websiteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");

    const initialSource: KnowledgeSource = {
      id: sourceId,
      assistantId: assistant.id,
      name: sourceName,
      type: "url",
      url: websiteUrl.trim(),
      chunkCount: 0,
      status: "processing",
      createdAt: Date.now(),
    };

    saveSource(initialSource);
    onRefreshSources();

    try {
      // 1. Fetch & extract text
      const res = await fetch("/api/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: websiteUrl.trim() }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to extract website content");
      }

      const extractedText = data.text;
      const title = data.title || sourceName;

      // 2. Chunk text
      const textChunks = chunkText(extractedText, {
        maxChunkSize: 700,
        chunkOverlap: 100,
      });

      if (textChunks.length === 0) {
        throw new Error("Web page content was too short to chunk.");
      }

      // 3. Generate embeddings
      let embeddings: number[][] = [];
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
              texts: textChunks,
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
            const embedData = await embedRes.json();
            if (embedData.embeddings && embedData.embeddings.length === textChunks.length) {
              embeddings = embedData.embeddings;
            }
          }
        } catch (embedErr) {
          console.warn("Remote embedding failed, using local fallback:", embedErr);
        }
      }

      if (embeddings.length === 0) {
        embeddings = textChunks.map((chunk) => generateLocalEmbedding(chunk));
      }

      // 4. Build KnowledgeChunk objects
      const knowledgeChunks: KnowledgeChunk[] = textChunks.map((text, idx) => ({
        id: generateId("chk"),
        assistantId: assistant.id,
        sourceId,
        sourceName: title,
        sourceType: "url",
        chunkIndex: idx,
        text,
        embedding: embeddings[idx],
        metadata: { title },
      }));

      // 5. Store in IndexedDB
      await saveChunks(assistant.id, knowledgeChunks);

      // 6. Update source
      saveSource({
        ...initialSource,
        name: title,
        charCount: extractedText.length,
        chunkCount: knowledgeChunks.length,
        status: "completed",
      });

      setWebsiteUrl("");
    } catch (err: unknown) {
      console.error("Website ingestion error:", err);
      const errMsg = err instanceof Error ? err.message : "Website crawling failed";
      saveSource({
        ...initialSource,
        status: "failed",
        errorMessage: errMsg,
      });
    } finally {
      setIsScraping(false);
      onRefreshSources();
    }
  };

  // Remove Source
  const handleDeleteSource = async (sourceId: string) => {
    if (confirm("Remove this knowledge source and purge its embeddings?")) {
      await deleteSource(assistant.id, sourceId);
      onRefreshSources();
    }
  };

  // Starter Sample Template Ingestion (for instant non-technical testing)
  const handleLoadSampleHandbook = async () => {
    setIsUploading(true);
    setUploadStatusText("Loading Enterprise Employee Handbook sample...");

    const sampleText = `
# Acme Global Enterprise Employee Handbook & Operational Guide

## Chapter 1: Working Hours & Remote Work Policy
Acme Global operates on a core hours schedule between 10:00 AM and 4:00 PM in the employee's local time zone. Full-time team members are expected to work 40 hours per week.
Remote work is supported across all departments with manager pre-approval. Employees working remotely are provided an annual home-office stipend of $750 for ergonomic chairs, monitors, and high-speed internet.

## Chapter 2: Paid Time Off (PTO) & Parental Leave
Full-time employees receive 22 days of paid time off per calendar year, accrued monthly at 1.83 days per month. Unused PTO can roll over up to a maximum of 5 days into the following year.
In addition to standard PTO, Acme offers:
- 12 weeks of fully paid parental leave for primary and secondary caregivers, eligible after 6 months of continuous employment.
- 5 paid wellness & mental health days annually.
- Comprehensive bereavement leave of up to 5 consecutive paid days.

## Chapter 3: Health Benefits & Wellness
Health insurance coverage starts on the first calendar day of the month following the employee's start date. Acme covers 90% of individual medical, dental, and vision premiums, and 75% for dependents.
Employees have 24/7 access to mental health counseling through our Employee Assistance Program (EAP) with 10 free therapy sessions per calendar year.

## Chapter 4: Travel & Business Expense Reimbursement
All business travel must be booked through the company corporate portal.
- Meal per-diem allowance: Up to $85 per day during domestic travel and $120 per day during international travel.
- Receipts must be submitted in the Concur expense system within 30 days of incurring the expense.
- Alcohol is non-reimbursable unless part of an authorized client entertainment dinner with Director-level pre-approval.

## Chapter 5: Code of Conduct & Confidentiality
All corporate information, source code, client records, and roadmaps are strictly confidential under the signed Proprietary Information Agreement.
Security protocols require multi-factor authentication (MFA) on all devices accessing company systems. Lost or stolen laptops must be reported to security@acmeglobal.internal within 2 hours.
    `.trim();

    const sourceId = generateId("src");
    const source: KnowledgeSource = {
      id: sourceId,
      assistantId: assistant.id,
      name: "Acme_Global_Employee_Handbook_2026.pdf",
      type: "pdf",
      size: sampleText.length,
      charCount: sampleText.length,
      chunkCount: 0,
      status: "processing",
      createdAt: Date.now(),
    };

    saveSource(source);
    onRefreshSources();

    const textChunks = chunkText(sampleText, { maxChunkSize: 600, chunkOverlap: 80 });
    const embeddings = textChunks.map((chunk) => generateLocalEmbedding(chunk));

    const knowledgeChunks: KnowledgeChunk[] = textChunks.map((text, idx) => ({
      id: generateId("chk"),
      assistantId: assistant.id,
      sourceId,
      sourceName: source.name,
      sourceType: "pdf",
      chunkIndex: idx,
      text,
      embedding: embeddings[idx],
    }));

    await saveChunks(assistant.id, knowledgeChunks);

    saveSource({
      ...source,
      chunkCount: knowledgeChunks.length,
      status: "completed",
    });

    setIsUploading(false);
    setUploadStatusText("");
    onRefreshSources();
  };

  const completedSources = sources.filter((s) => s.status === "completed");
  const totalChunks = completedSources.reduce((acc, s) => acc + s.chunkCount, 0);

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-8 space-y-8 animate-in fade-in duration-200">
      {/* Header Info */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200/80 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Layers className="w-5 h-5 text-indigo-500" />
            Knowledge Base
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Documents and approved websites indexed specifically for{" "}
            <strong>{assistant.name}</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="info">
            {sources.length} {sources.length === 1 ? "Source" : "Sources"}
          </Badge>
          <Badge variant="success">
            {totalChunks} Chunks Indexed
          </Badge>
        </div>
      </div>

      {/* Upload & Ingestion Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* File Ingestion Card */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-400 flex items-center justify-center">
                <Upload className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Upload Documents
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
              Upload PDF, DOCX, or TXT company manuals, guidelines, FAQs, or
              specifications.
            </p>
          </div>

          <div>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              multiple
              accept=".pdf,.docx,.txt,.md,.csv,.json"
              className="hidden"
            />
            <Button
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              loading={isUploading}
              className="w-full text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white"
            >
              <Upload className="w-3.5 h-3.5 mr-1.5" />
              Select Files (PDF, DOCX, TXT)
            </Button>

            <button
              onClick={handleLoadSampleHandbook}
              disabled={isUploading}
              className="w-full mt-2 text-[11px] text-slate-500 hover:text-indigo-500 dark:text-slate-400 dark:hover:text-indigo-300 py-1 flex items-center justify-center gap-1 transition-colors"
            >
              <Sparkles className="w-3 h-3 text-amber-400" />
              Load Sample Employee Handbook (Demo)
            </button>
          </div>
        </div>

        {/* Website Ingestion Card */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 rounded-lg bg-sky-500/15 text-sky-400 flex items-center justify-center">
                <Globe className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Ingest Approved Website
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
              Extract readable text from public intranet pages, documentation
              wikis, or portals.
            </p>
          </div>

          <form onSubmit={handleWebsiteScrape} className="space-y-2">
            <Input
              value={websiteUrl}
              onChange={(e) => {
                setWebsiteUrl(e.target.value);
                setUrlError("");
              }}
              placeholder="https://example.com/company-docs"
              error={urlError}
              disabled={isScraping}
              icon={<Globe className="w-3.5 h-3.5 text-slate-400" />}
            />
            <Button
              type="submit"
              disabled={isScraping || !websiteUrl.trim()}
              loading={isScraping}
              variant="secondary"
              className="w-full text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5 mr-1" />
              Ingest & Index Webpage
            </Button>
          </form>
        </div>
      </div>

      {/* In-Flight Pipeline Status Banner */}
      {(isUploading || isScraping) && (
        <div className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center gap-3 text-xs text-indigo-400 animate-pulse">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-400 shrink-0" />
          <span>
            {uploadStatusText || "Ingesting knowledge source and processing embeddings..."}
          </span>
        </div>
      )}

      {/* Sources List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Connected Knowledge Sources ({sources.length})
          </h3>
          <span className="text-[11px] text-slate-400">
            Strictly isolated to {assistant.name}
          </span>
        </div>

        {sources.length === 0 ? (
          <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30">
            <FileCode className="w-8 h-8 text-slate-400 mx-auto mb-2 opacity-60" />
            <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No knowledge sources added yet
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1 mb-4">
              Upload company documents or add approved website URLs above to ground
              this assistant.
            </p>
            <Button
              onClick={handleLoadSampleHandbook}
              size="xs"
              variant="outline"
              className="text-xs"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400 mr-1.5" />
              Quick Start with Sample Handbook
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 overflow-hidden shadow-sm">
            {sources.map((src) => (
              <div
                key={src.id}
                className="p-4 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                    {src.type === "url" ? (
                      <Globe className="w-4 h-4 text-sky-400" />
                    ) : (
                      <FileText className="w-4 h-4 text-indigo-400" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {src.name}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                      <span className="uppercase font-mono">{src.type}</span>
                      <span>•</span>
                      {src.size ? <span>{formatBytes(src.size)}</span> : null}
                      {src.size ? <span>•</span> : null}
                      <span>Added {formatDate(src.createdAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {src.status === "completed" && (
                    <Badge variant="success" className="gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                      <span>{src.chunkCount} Chunks</span>
                    </Badge>
                  )}

                  {src.status === "processing" && (
                    <Badge variant="warning" className="gap-1 animate-pulse">
                      <Loader2 className="w-3 h-3 animate-spin text-amber-500" />
                      <span>Processing...</span>
                    </Badge>
                  )}

                  {src.status === "failed" && (
                    <Badge
                      variant="danger"
                      className="gap-1"
                      title={src.errorMessage || "Failed to parse document"}
                    >
                      <AlertCircle className="w-3 h-3 text-rose-500" />
                      <span>Failed</span>
                    </Badge>
                  )}

                  <button
                    onClick={() => handleDeleteSource(src.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                    title="Remove source and delete embeddings"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
