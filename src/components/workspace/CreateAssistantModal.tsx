import React, { useState, useEffect } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Assistant, AppSettings, AvailableModel, ModelProvider } from "@/types/assistant";
import { generateId } from "@/lib/utils";
import { AlertCircle, Settings } from "lucide-react";

interface CreateAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (assistant: Assistant) => void;
  settings: AppSettings;
  onOpenSettings: () => void;
}

const USE_CASE_PRESETS = [
  {
    label: "HR & Employee Onboarding",
    desc: "Company policies, holidays, benefits & guides",
    prompt:
      "You are a helpful HR and Employee Onboarding Assistant. Use the provided company knowledge sources to give clear, friendly, and accurate answers regarding company policies, perks, and guidelines.",
  },
  {
    label: "Engineering & Technical Docs",
    desc: "Architecture, APIs, runbooks & troubleshooting",
    prompt:
      "You are a specialized Technical Documentation Assistant. Answer technical queries using strictly verified company documentation, code snippets, and architecture guides.",
  },
  {
    label: "Customer & Client Support",
    desc: "Customer inquiries, SLAs & product specs",
    prompt:
      "You are an enterprise Customer Support Assistant. Resolve product questions accurately, politely, and cite official documentation.",
  },
  {
    label: "Legal, Security & Compliance",
    desc: "SOC2, ISO, NDAs, security standards & audits",
    prompt:
      "You are a rigorous Compliance and Security Assistant. Cite exact policy guidelines and requirements without extrapolating or speculating.",
  },
];

export function CreateAssistantModal({
  isOpen,
  onClose,
  onCreate,
  settings,
  onOpenSettings,
}: CreateAssistantModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [intendedUse, setIntendedUse] = useState("HR & Employee Onboarding");
  const [systemInstructions, setSystemInstructions] = useState(
    USE_CASE_PRESETS[0].prompt
  );

  const availableModels = settings.discoveredModels || [];
  const defaultModel =
    settings.activeProvider === "local"
      ? settings.localSelectedModel ||
        settings.discoveredModels?.find((m) => m.provider === "local")?.id ||
        settings.localCustomModel ||
        availableModels[0]?.id ||
        "ggml-org/Qwen3.5-0.8B-GGUF"
      : availableModels[0]?.id || "gemini-2.0-flash";
  const defaultProvider =
    settings.activeProvider ||
    availableModels[0]?.provider ||
    "gemini";

  const [selectedModel, setSelectedModel] = useState<string>(defaultModel);
  const [selectedProvider, setSelectedProvider] = useState<ModelProvider>(defaultProvider);

  useEffect(() => {
    if (settings.activeProvider === "local") {
      const targetLocal =
        settings.localSelectedModel ||
        settings.discoveredModels?.find((m) => m.provider === "local")?.id ||
        settings.localCustomModel;
      if (targetLocal) {
        setSelectedModel(targetLocal);
        setSelectedProvider("local");
        return;
      }
    }
    if (availableModels.length > 0) {
      setSelectedModel(availableModels[0].id);
      setSelectedProvider(availableModels[0].provider);
    }
  }, [availableModels.length, settings.activeProvider, settings.localSelectedModel]);

  const handlePresetSelect = (preset: (typeof USE_CASE_PRESETS)[0]) => {
    setIntendedUse(preset.label);
    if (!description) setDescription(preset.desc);
    setSystemInstructions(preset.prompt);
  };

  const handleModelChange = (modelId: string) => {
    setSelectedModel(modelId);
    const matched = availableModels.find((m) => m.id === modelId);
    if (matched) {
      setSelectedProvider(matched.provider);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const newAssistant: Assistant = {
      id: generateId("asst"),
      name: name.trim(),
      description: description.trim() || `Assistant for ${intendedUse}`,
      intendedUse: intendedUse.trim(),
      systemInstructions:
        systemInstructions.trim() ||
        "You are a dedicated company knowledge assistant. Prioritize the company knowledge provided and cite sources accurately.",
      model: selectedModel,
      modelProvider: selectedProvider,
      embeddingModel: "gemini-text-embedding-004",
      retrievalSettings: {
        topK: 4,
        similarityThreshold: 0.25,
        temperature: 0.2,
      },
      visibility: "workspace",
      status: "draft",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    onCreate(newAssistant);
    setName("");
    setDescription("");
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create New Assistant"
      description="Configure a dedicated AI assistant tailored to your company documents."
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4 pt-2">
        <div>
          <label className="block text-xs font-mono text-neutral-500 mb-1">
            ASSISTANT NAME *
          </label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. HR Policy Guide, Tech Docs Assistant"
            required
            autoFocus
          />
        </div>

        <div>
          <label className="block text-xs font-mono text-neutral-500 mb-1">
            INTENDED USE CASE
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2">
            {USE_CASE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => handlePresetSelect(preset)}
                className={`text-left p-3 text-xs transition-colors rounded-none border-0 ${
                  intendedUse === preset.label
                    ? "bg-black text-white dark:bg-white dark:text-black font-medium shadow-sm"
                    : "bg-neutral-100 dark:bg-[#141414] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-[#1f1f1f]"
                }`}
              >
                <div className="font-medium">{preset.label}</div>
                <div className="text-[10px] opacity-75 truncate mt-0.5">
                  {preset.desc}
                </div>
              </button>
            ))}
          </div>
          <Input
            value={intendedUse}
            onChange={(e) => setIntendedUse(e.target.value)}
            placeholder="Or enter custom use case..."
          />
        </div>

        <div>
          <label className="block text-xs font-mono text-neutral-500 mb-1">
            DESCRIPTION
          </label>
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief description of assistant role and domain"
          />
        </div>

        {/* Dynamic Verified Model Selection */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-mono text-neutral-500">
              AVAILABLE AI MODEL *
            </label>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="text-[11px] font-mono text-neutral-400 hover:text-black dark:hover:text-white flex items-center gap-1"
            >
              <Settings className="w-3 h-3" />
              <span>Manage Models</span>
            </button>
          </div>

          {availableModels.length > 0 ? (
            <select
              value={selectedModel}
              onChange={(e) => handleModelChange(e.target.value)}
              className="w-full rounded-none border-0 bg-neutral-100 dark:bg-[#121212] px-3.5 py-2.5 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none"
            >
              {availableModels.map((m) => (
                <option key={`${m.provider}-${m.id}`} value={m.id}>
                  {m.name} ({m.provider.toUpperCase()})
                </option>
              ))}
              {selectedModel && !availableModels.some((m) => m.id === selectedModel) && (
                <option value={selectedModel}>
                  {selectedModel} ({selectedProvider.toUpperCase()})
                </option>
              )}
            </select>
          ) : (
            <div className="p-3 bg-neutral-100 dark:bg-[#141414] text-xs space-y-2">
              <div className="flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                <AlertCircle className="w-4 h-4 shrink-0 text-neutral-500" />
                <span>No models fetched yet. Configure Gemini, OpenAI, or a local OpenAI-compatible runtime (LM Studio, llama.cpp, Ollama, vLLM) in Settings to populate genuine models.</span>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="text-xs font-mono"
              >
                Configure Provider in Settings
              </Button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 pt-4">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={!name.trim()}
            className="bg-black text-white dark:bg-white dark:text-black font-medium"
          >
            Create Assistant
          </Button>
        </div>
      </form>
    </Modal>
  );
}
