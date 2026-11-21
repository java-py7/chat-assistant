import React, { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Assistant, SupportedModel } from "@/types/assistant";
import { generateId } from "@/lib/utils";

interface CreateAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (assistant: Assistant) => void;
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
}: CreateAssistantModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [intendedUse, setIntendedUse] = useState("HR & Employee Onboarding");
  const [systemInstructions, setSystemInstructions] = useState(
    USE_CASE_PRESETS[0].prompt
  );
  const [model, setModel] = useState<SupportedModel>("gemini-2.0-flash");

  const handlePresetSelect = (preset: (typeof USE_CASE_PRESETS)[0]) => {
    setIntendedUse(preset.label);
    if (!description) setDescription(preset.desc);
    setSystemInstructions(preset.prompt);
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
      model,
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

        <div>
          <label className="block text-xs font-mono text-neutral-500 mb-1">
            MODEL SELECTION
          </label>
          <select
            value={model}
            onChange={(e) => setModel(e.target.value as SupportedModel)}
            className="w-full rounded-none border-0 bg-neutral-100 dark:bg-[#121212] px-3.5 py-2.5 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-400 dark:focus:ring-neutral-600"
          >
            <option value="gemini-2.0-flash">Google Gemini 2.0 Flash</option>
            <option value="gemini-1.5-flash">Google Gemini 1.5 Flash</option>
            <option value="gemini-1.5-pro">Google Gemini 1.5 Pro</option>
            <option value="gpt-4o-mini">OpenAI GPT-4o-mini</option>
            <option value="gpt-4o">OpenAI GPT-4o</option>
            <option value="project2-gateway">Project 2 Model Gateway / Local Runtime</option>
          </select>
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
