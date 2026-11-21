import React from "react";
import { Modal } from "@/components/ui/Modal";
import { Citation } from "@/types/assistant";
import { ExternalLink } from "lucide-react";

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

  const scorePercent = Math.round(citation.similarity * 100);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs bg-neutral-200 dark:bg-[#202020] px-1.5 py-0.5">
            [{citation.citationIndex}]
          </span>
          <span className="truncate">{citation.sourceName}</span>
        </div>
      }
      description={`Source Type: ${citation.sourceType.toUpperCase()} · Chunk #${citation.chunkIndex + 1} · ${scorePercent}% Match`}
      maxWidth="lg"
    >
      <div className="space-y-4 pt-2">
        {citation.url && (
          <div>
            <a
              href={citation.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-black dark:hover:text-white underline font-mono"
            >
              <span>{citation.url}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}

        <div>
          <label className="block text-xs font-mono text-neutral-500 mb-2">
            VERBATIM RETRIEVED KNOWLEDGE PASSAGE:
          </label>
          <div className="max-h-80 overflow-y-auto p-4 bg-neutral-100 dark:bg-[#121212] text-xs sm:text-sm text-neutral-900 dark:text-neutral-200 leading-relaxed font-mono whitespace-pre-wrap select-text shadow-inner">
            {citation.snippet}
          </div>
        </div>

        <div className="text-[11px] text-neutral-500 font-mono">
          This exact context chunk was extracted, embedded into vector space, and passed to the model prompt for grounding.
        </div>
      </div>
    </Modal>
  );
}
