import React, { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Assistant, SupportedModel } from "@/types/assistant";
import { generateId } from "@/lib/utils";
import { Bot, Sparkles } from "lucide-react";

interface CreateAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (assistant: Assistant) => void;
}

const USE_CASE_PRESETS = [
  {
    label: "HR & Employee Onboarding",
    desc: "Answers policy, benefits, holiday, and onboarding questions",
    prompt:
      "You are a helpful HR and Employee Onboarding Assistant. Use the provided company knowledge sources to give clear, friendly, and accurate answers regarding company policies, perks, and guidelines.",
  },
  {
    label: "Engineering & Technical Docs",
    desc: "Explains architecture, APIs, deployment guides, and troubleshooting",
    prompt:
      "You are a specialized Technical Documentation Assistant. Answer technical queries using strictly verified company documentation, code snippets, and architecture guides.",
  },
  {
    label: "Customer & Client Support",
    desc: "Handles customer inquiries, SLAs, product features, and support workflows",
    prompt:
      "You are an enterprise Customer Support Assistant. Resolve product questions accurately, politely, and cite official documentation.",
  },
  {
    label: "Legal, Security & Compliance",
    desc: "Clarifies ISO/SOC2 compliance, NDAs, security standards, and audits",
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
      title={
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
            <Bot className="w-4 h-4" />
          </div>
          <span>Create New Assistant</span>
        </div>
      }
      description="Configure a dedicated AI assistant tailored to your team's documents and workflows."
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4 pt-2">
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Assistant Name <span className="text-rose-500">*</span>
          </label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. HR Onboarding Guide, DevOps Assistant"
            required
            autoFocus
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Intended Use Case
          </label>
          <div className="grid grid-cols-2 gap-2 mb-2">
            {USE_CASE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => handlePresetSelect(preset)}
                className={`text-left p-2.5 rounded-xl border text-xs transition-all ${
                  intendedUse === preset.label
                    ? "border-indigo-500/60 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 font-medium"
                    : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 text-slate-600 dark:text-slate-400"
                }`}
              >
                <div className="font-medium text-slate-900 dark:text-slate-200">
                  {preset.label}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {preset.desc}
                </div>
              </button>
            ))}
          </div>
          <Input
            value={intendedUse}
            onChange={(e) => setIntendedUse(e.target.value)}
            placeholder="Or specify custom intended use..."
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Description
          </label>
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief description of what this assistant does"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Model Selection
          </label>
          <select
            value={model}
            onChange={(e) => setModel(e.target.value as SupportedModel)}
            className="w-full rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800/80 px-3.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          >
            <option value="gemini-2.0-flash">Google Gemini 2.0 Flash (Fast & Grounded)</option>
            <option value="gemini-1.5-flash">Google Gemini 1.5 Flash</option>
            <option value="gemini-1.5-pro">Google Gemini 1.5 Pro (Deep Reasoning)</option>
            <option value="gpt-4o-mini">OpenAI GPT-4o-mini</option>
            <option value="gpt-4o">OpenAI GPT-4o</option>
            <option value="project2-gateway">Project 2 Model Gateway / Local Runtime</option>
          </select>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200/80 dark:border-slate-800">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={!name.trim()}
            className="bg-indigo-600 hover:bg-indigo-500 text-white"
          >
            <Sparkles className="w-3.5 h-3.5 mr-1.5" />
            Create Assistant
          </Button>
        </div>
      </form>
    </Modal>
  );
}
