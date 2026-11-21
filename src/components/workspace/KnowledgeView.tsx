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
} from "@/lib/storage";
import { chunkText } from "@/lib/text-processing";
import { generateLocalEmbedding } from "@/lib/vector-engine";
import { generateId, formatBytes, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { NoticeDialog } from "@/components/ui/NoticeDialog";
import {
  Upload,
  Globe,
  FileText,
  Trash2,
  Check,
  AlertCircle,
  Loader2,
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

  // Dialog States (Replacing browser alert and confirm)
  const [sourceToDelete, setSourceToDelete] = useState<KnowledgeSource | null>(null);
  const [unsupportedFileDialog, setUnsupportedFileDialog] = useState<string | null>(null);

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
      else if (ext === "txt" || ext === "md" || ext === "markdown" || ext === "json" || ext === "csv")
        sourceType = "txt";
      else {
        setUnsupportedFileDialog(
          `Unsupported file type .${ext}. Supported formats are PDF, DOCX, TXT, and Markdown (.md).`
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

      saveSource(initialSource);
      onRefreshSources();

      try {
        setUploadStatusText(`Extracting text from ${filename}...`);
        let extractedText = "";

        if (sourceType === "txt") {
          extractedText = await file.text();
        } else {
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

        setUploadStatusText(`Dividing ${filename} into semantic chunks...`);
        const textChunks = chunkText(extractedText, {
          maxChunkSize: 1200,
          chunkOverlap: 150,
        });

        if (textChunks.length === 0) {
          throw new Error("Text was too short to create chunks.");
        }

        setUploadStatusText(`Generating vector embeddings for ${textChunks.length} chunks...`);
        let embeddings: number[][] = [];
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
                texts: textChunks,
                provider,
                apiKey: activeKey,
                localUrl: settings.localServerUrl,
              }),
            });

            if (embedRes.ok) {
              const embedData = await embedRes.json();
              if (embedData.embeddings && embedData.embeddings.length === textChunks.length) {
                embeddings = embedData.embeddings;
              }
            }
          } catch (embedErr) {
            console.warn("Remote embedding fallback:", embedErr);
          }
        }

        if (embeddings.length === 0) {
          embeddings = textChunks.map((chunk) => generateLocalEmbedding(chunk));
        }

        const knowledgeChunks: KnowledgeChunk[] = textChunks.map((text, idx) => ({
          id: generateId("chk"),
          assistantId: assistant.id,
          sourceId,
          sourceName: filename,
          sourceType,
          chunkIndex: idx,
          text,
          embedding: embeddings[idx],
          metadata: {
            title: filename,
            totalChunks: textChunks.length,
          },
        }));

        setUploadStatusText(`Indexing ${textChunks.length} chunks...`);
        await saveChunks(assistant.id, knowledgeChunks);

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
      setUrlError("Please enter a valid URL");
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

      const textChunks = chunkText(extractedText, {
        maxChunkSize: 1200,
        chunkOverlap: 150,
      });

      if (textChunks.length === 0) {
        throw new Error("Content was too short to chunk.");
      }

      let embeddings: number[][] = [];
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
              texts: textChunks,
              provider,
              apiKey: activeKey,
              localUrl: settings.localServerUrl,
            }),
          });

          if (embedRes.ok) {
            const embedData = await embedRes.json();
            if (embedData.embeddings && embedData.embeddings.length === textChunks.length) {
              embeddings = embedData.embeddings;
            }
          }
        } catch (embedErr) {
          console.warn("Remote embedding fallback:", embedErr);
        }
      }

      if (embeddings.length === 0) {
        embeddings = textChunks.map((chunk) => generateLocalEmbedding(chunk));
      }

      const knowledgeChunks: KnowledgeChunk[] = textChunks.map((text, idx) => ({
        id: generateId("chk"),
        assistantId: assistant.id,
        sourceId,
        sourceName: title,
        sourceType: "url",
        chunkIndex: idx,
        text,
        embedding: embeddings[idx],
        metadata: {
          title,
          url: websiteUrl.trim(),
          totalChunks: textChunks.length,
        },
      }));

      await saveChunks(assistant.id, knowledgeChunks);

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

  const handleConfirmDeleteSource = async () => {
    if (sourceToDelete) {
      await deleteSource(assistant.id, sourceToDelete.id);
      setSourceToDelete(null);
      onRefreshSources();
    }
  };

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
    <div className="space-y-6 select-none">
      {/* Overview Stat Strip */}
      <div className="flex items-center justify-between text-xs font-mono text-neutral-500 pb-2">
        <span>KNOWLEDGE SOURCES: {sources.length}</span>
        <span>INDEXED CHUNKS: {totalChunks}</span>
      </div>

      {/* Ingestion Actions (File & Web) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Document Upload */}
        <div className="p-4 bg-neutral-100 dark:bg-[#121212] space-y-3 shadow-xs">
          <div>
            <div className="text-xs font-mono font-medium text-black dark:text-white mb-1">
              UPLOAD DOCUMENTS
            </div>
            <p className="text-[11px] text-neutral-500">
              PDF, Word (.docx) or Text (.txt, .md).
            </p>
          </div>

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
            size="sm"
            className="w-full text-xs bg-black text-white dark:bg-white dark:text-black font-medium"
          >
            <Upload className="w-3.5 h-3.5 mr-1.5" />
            Select Files
          </Button>

          <button
            onClick={handleLoadSampleHandbook}
            disabled={isUploading}
            className="w-full text-[11px] text-neutral-500 hover:text-black dark:hover:text-white py-1 transition-colors font-mono"
          >
            Load Sample Employee Handbook
          </button>
        </div>

        {/* Website Ingestion */}
        <div className="p-4 bg-neutral-100 dark:bg-[#121212] space-y-3 shadow-xs">
          <div>
            <div className="text-xs font-mono font-medium text-black dark:text-white mb-1">
              APPROVED WEBSITE URL
            </div>
            <p className="text-[11px] text-neutral-500">
              Extract readable text from intranet or wikis.
            </p>
          </div>

          <form onSubmit={handleWebsiteScrape} className="space-y-2">
            <Input
              value={websiteUrl}
              onChange={(e) => {
                setWebsiteUrl(e.target.value);
                setUrlError("");
              }}
              placeholder="https://example.com/handbook"
              error={urlError}
              disabled={isScraping}
            />
            <Button
              type="submit"
              disabled={isScraping || !websiteUrl.trim()}
              loading={isScraping}
              size="sm"
              variant="secondary"
              className="w-full text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5 mr-1" />
              Ingest Webpage
            </Button>
          </form>
        </div>
      </div>

      {/* Progress Status Banner */}
      {(isUploading || isScraping) && (
        <div className="p-3 bg-neutral-200 dark:bg-[#181818] text-xs font-mono text-black dark:text-white flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span>{uploadStatusText || "Processing and indexing vectors..."}</span>
        </div>
      )}

      {/* Sources List */}
      <div className="space-y-2">
        <div className="text-xs font-mono text-neutral-500">
          INDEXED SOURCES ({sources.length})
        </div>

        {sources.length === 0 ? (
          <div className="py-8 text-center text-xs text-neutral-400 bg-neutral-50 dark:bg-[#0c0c0c] font-mono">
            No knowledge sources added yet.
          </div>
        ) : (
          <div className="space-y-1">
            {sources.map((src) => (
              <div
                key={src.id}
                className="p-3 bg-neutral-100 dark:bg-[#141414] flex items-center justify-between gap-4 text-xs shadow-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {src.type === "url" ? (
                    <Globe className="w-4 h-4 text-neutral-500 shrink-0" />
                  ) : (
                    <FileText className="w-4 h-4 text-neutral-500 shrink-0" />
                  )}

                  <div className="min-w-0">
                    <div className="font-medium text-black dark:text-white truncate">
                      {src.name}
                    </div>
                    <div className="text-[10px] text-neutral-500 font-mono mt-0.5">
                      {src.type.toUpperCase()} · {src.chunkCount} chunks
                      {src.size ? ` · ${formatBytes(src.size)}` : ""}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {src.status === "completed" && (
                    <span className="text-[11px] font-mono text-neutral-500 flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> Ready
                    </span>
                  )}
                  {src.status === "processing" && (
                    <span className="text-[11px] font-mono text-neutral-400 animate-pulse flex items-center gap-1">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Processing
                    </span>
                  )}
                  {src.status === "failed" && (
                    <span
                      className="text-[11px] font-mono text-red-500 flex items-center gap-1 max-w-[200px] truncate"
                      title={src.errorMessage || "Processing failed"}
                    >
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" /> Failed{src.errorMessage ? `: ${src.errorMessage}` : ""}
                    </span>
                  )}

                  <button
                    onClick={() => setSourceToDelete(src)}
                    className="p-1 text-neutral-400 hover:text-red-500 transition-colors"
                    title="Remove source"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. shadcn/ui Confirm Dialog for Deleting Source (Replacing browser confirm) */}
      {sourceToDelete && (
        <ConfirmDialog
          isOpen={Boolean(sourceToDelete)}
          onClose={() => setSourceToDelete(null)}
          onConfirm={handleConfirmDeleteSource}
          title="Remove Knowledge Source"
          description={`Are you sure you want to remove "${sourceToDelete.name}" and purge all its chunk vectors? This action cannot be undone.`}
          confirmText="Remove Source"
          variant="danger"
        />
      )}

      {/* 4. shadcn/ui Notice Dialog for Unsupported File Type (Replacing browser alert) */}
      {unsupportedFileDialog && (
        <NoticeDialog
          isOpen={Boolean(unsupportedFileDialog)}
          onClose={() => setUnsupportedFileDialog(null)}
          title="Unsupported File Format"
          description={unsupportedFileDialog}
          buttonText="Understood"
        />
      )}
    </div>
  );
}
