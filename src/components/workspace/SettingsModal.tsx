import React, { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { AppSettings } from "@/types/assistant";
import { Key, Shield, Check, Server, Sparkles } from "lucide-react";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSave: (settings: Partial<AppSettings>) => void;
}

export function SettingsModal({
  isOpen,
  onClose,
  settings,
  onSave,
}: SettingsModalProps) {
  const [geminiApiKey, setGeminiApiKey] = useState(settings.geminiApiKey || "");
  const [openaiApiKey, setOpenaiApiKey] = useState(settings.openaiApiKey || "");
  const [project2GatewayUrl, setProject2GatewayUrl] = useState(
    settings.project2GatewayUrl || "http://localhost:11434/v1"
  );
  const [project2ApiKey, setProject2ApiKey] = useState(settings.project2ApiKey || "");
  const [project2ModelName, setProject2ModelName] = useState(
    settings.project2ModelName || "llama3"
  );
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      geminiApiKey: geminiApiKey.trim(),
      openaiApiKey: openaiApiKey.trim(),
      project2GatewayUrl: project2GatewayUrl.trim(),
      project2ApiKey: project2ApiKey.trim(),
      project2ModelName: project2ModelName.trim(),
    });
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 800);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
            <Key className="w-4 h-4" />
          </div>
          <span>Model & Gateway Settings</span>
        </div>
      }
      description="Configure API keys and local/gateway runtimes for assistant generation and embeddings."
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4 pt-2">
        {/* Security Notice */}
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-700 dark:text-indigo-300 text-xs leading-relaxed">
          <Shield className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
          <div>
            <strong>Client Security Guard:</strong> API keys are kept in your
            browser session and executed exclusively through secure server-side
            Next.js route handlers. Keys are never exposed publicly.
          </div>
        </div>

        {/* Gemini API Key */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Google Gemini API Key
            </label>
            <span className="text-[11px] text-slate-400">
              {geminiApiKey ? "Configured" : "Optional / Uses fallback"}
            </span>
          </div>
          <Input
            type="password"
            value={geminiApiKey}
            onChange={(e) => setGeminiApiKey(e.target.value)}
            placeholder="AIzaSy..."
          />
          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
            Powers Gemini 2.0 Flash, 1.5 Pro, and text-embedding-004.
          </p>
        </div>

        {/* OpenAI API Key */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
              OpenAI API Key
            </label>
            <span className="text-[11px] text-slate-400">
              {openaiApiKey ? "Configured" : "Optional"}
            </span>
          </div>
          <Input
            type="password"
            value={openaiApiKey}
            onChange={(e) => setOpenaiApiKey(e.target.value)}
            placeholder="sk-..."
          />
          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
            Powers GPT-4o, GPT-4o-mini, and text-embedding-3-small.
          </p>
        </div>

        {/* Project 2 Gateway / Local Runtime */}
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-3">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-900 dark:text-slate-200">
            <Server className="w-3.5 h-3.5 text-indigo-400" />
            Project 2 Model Gateway / OpenAI-Compatible Runtime
          </div>

          <div>
            <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
              Gateway Base URL
            </label>
            <Input
              value={project2GatewayUrl}
              onChange={(e) => setProject2GatewayUrl(e.target.value)}
              placeholder="e.g. http://localhost:11434/v1 or https://gateway.internal/v1"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Model Name
              </label>
              <Input
                value={project2ModelName}
                onChange={(e) => setProject2ModelName(e.target.value)}
                placeholder="e.g. llama3, mistral"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Gateway Token (Optional)
              </label>
              <Input
                type="password"
                value={project2ApiKey}
                onChange={(e) => setProject2ApiKey(e.target.value)}
                placeholder="Bearer token"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200/80 dark:border-slate-800">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" className="bg-indigo-600 hover:bg-indigo-500 text-white">
            {savedSuccess ? (
              <>
                <Check className="w-3.5 h-3.5 mr-1 text-emerald-300" />
                Saved!
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5 mr-1" />
                Save Settings
              </>
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
