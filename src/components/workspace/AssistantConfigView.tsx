import React, { useState } from "react";
import {
  Assistant,
  SupportedModel,
  SupportedEmbeddingModel,
  AssistantVisibility,
} from "@/types/assistant";
import { saveAssistant } from "@/lib/storage";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import {
  Settings,
  Sliders,
  Shield,
  Bot,
  Save,
  Check,
  Eye,
  Lock,
  Globe,
  Cpu,
} from "lucide-react";

interface AssistantConfigViewProps {
  assistant: Assistant;
  onUpdate: (updated: Assistant) => void;
}

export function AssistantConfigView({
  assistant,
  onUpdate,
}: AssistantConfigViewProps) {
  const [name, setName] = useState(assistant.name);
  const [description, setDescription] = useState(assistant.description);
  const [intendedUse, setIntendedUse] = useState(assistant.intendedUse);
  const [systemInstructions, setSystemInstructions] = useState(
    assistant.systemInstructions
  );
  const [model, setModel] = useState<SupportedModel>(assistant.model);
  const [embeddingModel, setEmbeddingModel] = useState<SupportedEmbeddingModel>(
    assistant.embeddingModel || "gemini-text-embedding-004"
  );
  const [topK, setTopK] = useState(assistant.retrievalSettings.topK || 4);
  const [similarityThreshold, setSimilarityThreshold] = useState(
    assistant.retrievalSettings.similarityThreshold || 0.25
  );
  const [temperature, setTemperature] = useState(
    assistant.retrievalSettings.temperature || 0.2
  );
  const [visibility, setVisibility] = useState<AssistantVisibility>(
    assistant.visibility || "workspace"
  );
  const [isSaved, setIsSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: Assistant = {
      ...assistant,
      name: name.trim() || assistant.name,
      description: description.trim(),
      intendedUse: intendedUse.trim(),
      systemInstructions: systemInstructions.trim(),
      model,
      embeddingModel,
      retrievalSettings: {
        topK: Number(topK),
        similarityThreshold: Number(similarityThreshold),
        temperature: Number(temperature),
      },
      visibility,
      updatedAt: Date.now(),
    };

    saveAssistant(updated);
    onUpdate(updated);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
  };

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-8 space-y-8 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200/80 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Settings className="w-5 h-5 text-indigo-500" />
            Assistant Configuration
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Manage model parameters, system persona, retrieval settings, and access control.
          </p>
        </div>

        <Button
          onClick={handleSave}
          size="sm"
          className="bg-indigo-600 hover:bg-indigo-500 text-white shrink-0"
        >
          {isSaved ? (
            <>
              <Check className="w-4 h-4 mr-1.5 text-emerald-300" />
              Settings Saved
            </>
          ) : (
            <>
              <Save className="w-4 h-4 mr-1.5" />
              Save Changes
            </>
          )}
        </Button>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Core Identity */}
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <Bot className="w-4 h-4 text-indigo-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Identity & Purpose
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Assistant Name
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Assistant Name"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Intended Use Case
              </label>
              <Input
                value={intendedUse}
                onChange={(e) => setIntendedUse(e.target.value)}
                placeholder="e.g. HR Onboarding, Architecture Guide"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Description
            </label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Concise overview of duties and knowledge domain"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              System Instructions & Grounding Persona
            </label>
            <Textarea
              rows={4}
              value={systemInstructions}
              onChange={(e) => setSystemInstructions(e.target.value)}
              placeholder="Instructions defining tone, behavior, and domain constraints..."
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              The application automatically enforces strict source citation and
              unanswered question guardrails on top of these instructions.
            </p>
          </div>
        </div>

        {/* Model & Runtime Integration */}
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <Cpu className="w-4 h-4 text-sky-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Model & Embedding Integration
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Supported AI Model
              </label>
              <select
                value={model}
                onChange={(e) => setModel(e.target.value as SupportedModel)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800/80 px-3.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              >
                <option value="gemini-2.0-flash">Google Gemini 2.0 Flash (Recommended)</option>
                <option value="gemini-1.5-flash">Google Gemini 1.5 Flash</option>
                <option value="gemini-1.5-pro">Google Gemini 1.5 Pro</option>
                <option value="gpt-4o-mini">OpenAI GPT-4o-mini</option>
                <option value="gpt-4o">OpenAI GPT-4o</option>
                <option value="project2-gateway">Project 2 Model Gateway / OpenAI Compatible</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Vector Embedding Engine
              </label>
              <select
                value={embeddingModel}
                onChange={(e) =>
                  setEmbeddingModel(e.target.value as SupportedEmbeddingModel)
                }
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800/80 px-3.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              >
                <option value="gemini-text-embedding-004">
                  Gemini text-embedding-004 (768d)
                </option>
                <option value="openai-text-embedding-3-small">
                  OpenAI text-embedding-3-small (1536d)
                </option>
                <option value="local-fast-vector">
                  Local Deterministic Vectorizer (384d Offline)
                </option>
              </select>
            </div>
          </div>
        </div>

        {/* Retrieval Parameters */}
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <Sliders className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              RAG Retrieval Parameters
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Top K Chunks
                </label>
                <span className="text-xs font-mono text-indigo-400 font-bold">
                  {topK}
                </span>
              </div>
              <input
                type="range"
                min="1"
                max="8"
                step="1"
                value={topK}
                onChange={(e) => setTopK(Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                Number of relevant snippets provided to LLM.
              </p>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Similarity Threshold
                </label>
                <span className="text-xs font-mono text-indigo-400 font-bold">
                  {similarityThreshold}
                </span>
              </div>
              <input
                type="range"
                min="0.1"
                max="0.8"
                step="0.05"
                value={similarityThreshold}
                onChange={(e) => setSimilarityThreshold(Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                Minimum cosine score required to consider a match.
              </p>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Temperature
                </label>
                <span className="text-xs font-mono text-indigo-400 font-bold">
                  {temperature}
                </span>
              </div>
              <input
                type="range"
                min="0.0"
                max="1.0"
                step="0.1"
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                Lower values ensure deterministic, strictly factual answers.
              </p>
            </div>
          </div>
        </div>

        {/* Access & Visibility Settings */}
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <Shield className="w-4 h-4 text-violet-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Access & Visibility Settings
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setVisibility("private")}
              className={`p-3.5 rounded-xl border text-left transition-all ${
                visibility === "private"
                  ? "border-indigo-500 bg-indigo-500/10 text-indigo-300"
                  : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40"
              }`}
            >
              <div className="flex items-center gap-2 font-medium text-xs text-slate-900 dark:text-slate-200 mb-1">
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                Private
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Only visible to you. Knowledge is isolated locally.
              </div>
            </button>

            <button
              type="button"
              onClick={() => setVisibility("workspace")}
              className={`p-3.5 rounded-xl border text-left transition-all ${
                visibility === "workspace"
                  ? "border-indigo-500 bg-indigo-500/10 text-indigo-300"
                  : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40"
              }`}
            >
              <div className="flex items-center gap-2 font-medium text-xs text-slate-900 dark:text-slate-200 mb-1">
                <Eye className="w-3.5 h-3.5 text-indigo-400" />
                Workspace Internal
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Accessible to verified internal team members.
              </div>
            </button>

            <button
              type="button"
              onClick={() => setVisibility("public")}
              className={`p-3.5 rounded-xl border text-left transition-all ${
                visibility === "public"
                  ? "border-indigo-500 bg-indigo-500/10 text-indigo-300"
                  : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40"
              }`}
            >
              <div className="flex items-center gap-2 font-medium text-xs text-slate-900 dark:text-slate-200 mb-1">
                <Globe className="w-3.5 h-3.5 text-sky-400" />
                Public Share Link
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Can be embedded into public portals or shared via link.
              </div>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
