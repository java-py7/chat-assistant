import React, { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { AppSettings } from "@/types/assistant";
import { Check } from "lucide-react";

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
      title="API Keys & Model Runtime"
      description="Keys are stored exclusively in your browser and used securely server-side."
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4 pt-2">
        <div className="p-3 bg-neutral-100 dark:bg-[#141414] text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed font-mono">
          Security: Keys are never exposed publicly and are executed only through server-side Next.js route handlers.
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-mono text-neutral-500">
              GOOGLE GEMINI API KEY
            </label>
            <span className="text-[11px] text-neutral-400 font-mono">
              {geminiApiKey ? "CONFIGURED" : "OPTIONAL"}
            </span>
          </div>
          <Input
            type="password"
            value={geminiApiKey}
            onChange={(e) => setGeminiApiKey(e.target.value)}
            placeholder="AIzaSy..."
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-mono text-neutral-500">
              OPENAI API KEY
            </label>
            <span className="text-[11px] text-neutral-400 font-mono">
              {openaiApiKey ? "CONFIGURED" : "OPTIONAL"}
            </span>
          </div>
          <Input
            type="password"
            value={openaiApiKey}
            onChange={(e) => setOpenaiApiKey(e.target.value)}
            placeholder="sk-..."
          />
        </div>

        <div className="p-4 bg-neutral-100 dark:bg-[#141414] space-y-3">
          <div className="text-xs font-mono font-medium text-black dark:text-white">
            PROJECT 2 MODEL GATEWAY / LOCAL RUNTIME
          </div>

          <div>
            <label className="block text-[11px] font-mono text-neutral-500 mb-1">
              GATEWAY BASE URL
            </label>
            <Input
              value={project2GatewayUrl}
              onChange={(e) => setProject2GatewayUrl(e.target.value)}
              placeholder="e.g. http://localhost:11434/v1"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-mono text-neutral-500 mb-1">
                MODEL NAME
              </label>
              <Input
                value={project2ModelName}
                onChange={(e) => setProject2ModelName(e.target.value)}
                placeholder="e.g. llama3, mistral"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-neutral-500 mb-1">
                GATEWAY TOKEN (OPTIONAL)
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

        <div className="flex items-center justify-end gap-3 pt-4">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            className="bg-black text-white dark:bg-white dark:text-black font-medium"
          >
            {savedSuccess ? (
              <>
                <Check className="w-3.5 h-3.5 mr-1" /> Saved!
              </>
            ) : (
              "Save Settings"
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
