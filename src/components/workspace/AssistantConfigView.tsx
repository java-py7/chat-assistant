import React, { useState } from "react";
import {
  Assistant,
  AppSettings,
  SupportedEmbeddingModel,
  AssistantVisibility,
  ModelProvider,
} from "@/types/assistant";
import { saveAssistant } from "@/lib/storage";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Check, Save, Settings, AlertCircle } from "lucide-react";

interface AssistantConfigViewProps {
  assistant: Assistant;
  settings: AppSettings;
  onOpenSettings: () => void;
  onUpdate: (updated: Assistant) => void;
}

export function AssistantConfigView({
  assistant,
  settings,
  onOpenSettings,
  onUpdate,
}: AssistantConfigViewProps) {
  const [name, setName] = useState(assistant.name);
  const [description, setDescription] = useState(assistant.description);
  const [intendedUse, setIntendedUse] = useState(assistant.intendedUse);
  const [systemInstructions, setSystemInstructions] = useState(
    assistant.systemInstructions
  );

  const availableModels = settings.discoveredModels || [];
  const [selectedModel, setSelectedModel] = useState<string>(
    assistant.model || availableModels[0]?.id || "gemini-2.0-flash"
  );
  const [selectedProvider, setSelectedProvider] = useState<ModelProvider>(
    assistant.modelProvider || availableModels[0]?.provider || "gemini"
  );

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

  const handleModelChange = (modelId: string) => {
    setSelectedModel(modelId);
    const matched = availableModels.find((m) => m.id === modelId);
    if (matched) {
      setSelectedProvider(matched.provider);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: Assistant = {
      ...assistant,
      name: name.trim() || assistant.name,
      description: description.trim(),
      intendedUse: intendedUse.trim(),
      systemInstructions: systemInstructions.trim(),
      model: selectedModel,
      modelProvider: selectedProvider,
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
    <form onSubmit={handleSave} className="space-y-6 select-none">
      {/* Identity */}
      <div className="p-4 bg-neutral-100 dark:bg-[#121212] space-y-3 shadow-xs">
        <div className="text-xs font-mono font-medium text-black dark:text-white">
          ASSISTANT IDENTITY
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-mono text-neutral-500 mb-1">
              NAME
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="block text-[11px] font-mono text-neutral-500 mb-1">
              INTENDED USE
            </label>
            <Input
              value={intendedUse}
              onChange={(e) => setIntendedUse(e.target.value)}
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-mono text-neutral-500 mb-1">
            DESCRIPTION
          </label>
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div>
          <label className="block text-[11px] font-mono text-neutral-500 mb-1">
            SYSTEM INSTRUCTIONS
          </label>
          <Textarea
            rows={3}
            value={systemInstructions}
            onChange={(e) => setSystemInstructions(e.target.value)}
          />
        </div>
      </div>

      {/* Model Selection (Genuine Discovered Models) */}
      <div className="p-4 bg-neutral-100 dark:bg-[#121212] space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="text-xs font-mono font-medium text-black dark:text-white">
            VERIFIED AI MODEL & EMBEDDING
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="text-[11px] font-mono text-neutral-500 hover:text-black dark:hover:text-white flex items-center gap-1"
          >
            <Settings className="w-3 h-3" />
            <span>Manage Models & Endpoints</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-mono text-neutral-500 mb-1">
              AVAILABLE MODEL (PROVIDER: {selectedProvider.toUpperCase()})
            </label>
            {availableModels.length > 0 ? (
              <select
                value={selectedModel}
                onChange={(e) => handleModelChange(e.target.value)}
                className="w-full rounded-none border-0 bg-white dark:bg-[#181818] px-3.5 py-2.5 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none"
              >
                {availableModels.map((m) => (
                  <option key={`${m.provider}-${m.id}`} value={m.id}>
                    {m.name} ({m.provider.toUpperCase()})
                  </option>
                ))}
                {settings.localSelectedModel && !availableModels.some((m) => m.id === settings.localSelectedModel) && (
                  <option value={settings.localSelectedModel}>
                    {settings.localSelectedModel} (LOCAL)
                  </option>
                )}
                {settings.localCustomModel && !availableModels.some((m) => m.id === settings.localCustomModel) && (
                  <option value={settings.localCustomModel}>
                    {settings.localCustomModel} (LOCAL CUSTOM)
                  </option>
                )}
                {selectedModel && !availableModels.some((m) => m.id === selectedModel) && selectedModel !== settings.localSelectedModel && selectedModel !== settings.localCustomModel && (
                  <option value={selectedModel}>
                    {selectedModel} ({selectedProvider.toUpperCase()})
                  </option>
                )}
              </select>
            ) : (
              <Input
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                placeholder="Enter model identifier"
                className="text-xs font-mono"
              />
            )}
          </div>

          <div>
            <label className="block text-[11px] font-mono text-neutral-500 mb-1">
              EMBEDDING ENGINE
            </label>
            <select
              value={embeddingModel}
              onChange={(e) =>
                setEmbeddingModel(e.target.value as SupportedEmbeddingModel)
              }
              className="w-full rounded-none border-0 bg-white dark:bg-[#181818] px-3.5 py-2.5 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none"
            >
              <option value="gemini-text-embedding-004">
                Gemini text-embedding-004
              </option>
              <option value="openai-text-embedding-3-small">
                OpenAI text-embedding-3-small
              </option>
              <option value="local-semantic-vector">
                Local Fast Semantic Vectorizer (Offline)
              </option>
            </select>
          </div>
        </div>
      </div>

      {/* Retrieval Controls */}
      <div className="p-4 bg-neutral-100 dark:bg-[#121212] space-y-3 shadow-xs">
        <div className="text-xs font-mono font-medium text-black dark:text-white">
          RAG RETRIEVAL PARAMETERS
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <div className="flex justify-between items-center text-[11px] font-mono text-neutral-500 mb-1">
              <span>TOP-K CHUNKS</span>
              <span>{topK}</span>
            </div>
            <input
              type="range"
              min="1"
              max="8"
              step="1"
              value={topK}
              onChange={(e) => setTopK(Number(e.target.value))}
              className="w-full accent-black dark:accent-white"
            />
          </div>

          <div>
            <div className="flex justify-between items-center text-[11px] font-mono text-neutral-500 mb-1">
              <span>THRESHOLD</span>
              <span>{similarityThreshold}</span>
            </div>
            <input
              type="range"
              min="0.1"
              max="0.8"
              step="0.05"
              value={similarityThreshold}
              onChange={(e) => setSimilarityThreshold(Number(e.target.value))}
              className="w-full accent-black dark:accent-white"
            />
          </div>

          <div>
            <div className="flex justify-between items-center text-[11px] font-mono text-neutral-500 mb-1">
              <span>TEMPERATURE</span>
              <span>{temperature}</span>
            </div>
            <input
              type="range"
              min="0.0"
              max="1.0"
              step="0.1"
              value={temperature}
              onChange={(e) => setTemperature(Number(e.target.value))}
              className="w-full accent-black dark:accent-white"
            />
          </div>
        </div>
      </div>

      {/* Access Settings */}
      <div className="p-4 bg-neutral-100 dark:bg-[#121212] space-y-3 shadow-xs">
        <div className="text-xs font-mono font-medium text-black dark:text-white">
          ACCESS VISIBILITY
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(["private", "workspace", "public"] as AssistantVisibility[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setVisibility(mode)}
              className={`p-2.5 text-xs font-mono uppercase transition-colors rounded-none border-0 ${
                visibility === mode
                  ? "bg-black text-white dark:bg-white dark:text-black font-medium shadow-xs"
                  : "bg-white dark:bg-[#181818] text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white"
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <Button
          type="submit"
          size="sm"
          className="bg-black text-white dark:bg-white dark:text-black font-medium"
        >
          {isSaved ? (
            <>
              <Check className="w-3.5 h-3.5 mr-1" /> Saved!
            </>
          ) : (
            <>
              <Save className="w-3.5 h-3.5 mr-1" /> Save Configuration
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
