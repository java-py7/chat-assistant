import React from "react";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { Citation, SourceType } from "@/types/assistant";
import { FileText, Globe, ExternalLink, Hash, Percent } from "lucide-react";

interface SourceViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  citation: Citation | null;
}

export function SourceViewerModal({
  isOpen,
  onClose,
  citation,
}: SourceViewerModalProps) {
  if (!citation) return null;

  const renderIcon = (type: SourceType) => {
    switch (type) {
      case "url":
        return <Globe className="w-4 h-4 text-sky-400" />;
      case "pdf":
        return <FileText className="w-4 h-4 text-rose-400" />;
      case "docx":
        return <FileText className="w-4 h-4 text-blue-400" />;
      default:
        return <FileText className="w-4 h-4 text-indigo-400" />;
    }
  };

  const scorePercent = Math.round(citation.similarity * 100);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-400 flex items-center justify-center shrink-0">
            {renderIcon(citation.sourceType)}
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
              {citation.sourceName}
            </div>
            <div className="text-[11px] text-slate-500 font-normal">
              Knowledge Source Citation [{citation.citationIndex}]
            </div>
          </div>
        </div>
      }
      maxWidth="lg"
    >
      <div className="space-y-4 pt-2">
        {/* Source Meta Strip */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge variant="info" className="uppercase font-mono">
            {citation.sourceType}
          </Badge>

          <Badge variant="success" className="flex items-center gap-1 font-mono">
            <Percent className="w-3 h-3" />
            {scorePercent}% Match Relevance
          </Badge>

          <Badge variant="outline" className="flex items-center gap-1 font-mono">
            <Hash className="w-3 h-3" />
            Chunk #{citation.chunkIndex + 1}
          </Badge>

          {citation.url && (
            <a
              href={citation.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-indigo-500 hover:text-indigo-400 underline ml-auto"
            >
              Open Website
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        {/* Verbatim Chunk Content */}
        <div>
          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
            Retrieved Knowledge Passage:
          </label>
          <div className="max-h-72 overflow-y-auto p-4 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed font-mono whitespace-pre-wrap select-text">
            {citation.snippet}
          </div>
        </div>

        {/* Grounding Explanation */}
        <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-100/60 dark:bg-slate-900/40 p-2.5 rounded-lg border border-slate-200/50 dark:border-slate-800/50">
          This exact context chunk was extracted, embedded into vector space,
          retrieved via cosine similarity ranking, and passed into the AI
          model prompt to ground the assistant response.
        </div>
      </div>
    </Modal>
  );
}
