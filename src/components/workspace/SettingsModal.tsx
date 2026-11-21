import React, { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { AppSettings, AvailableModel, ModelProvider } from "@/types/assistant";
import {
  Check,
  Loader2,
  AlertCircle,
  RefreshCw,
  Server,
  Sparkles,
  Cpu,
} from "lucide-react";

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
  const [activeTab, setActiveTab] = useState<ModelProvider>(settings.activeProvider || "gemini");
  const [geminiApiKey, setGeminiApiKey] = useState(settings.geminiApiKey || "");
  const [openaiApiKey, setOpenaiApiKey] = useState(settings.openaiApiKey || "");
  const [localServerUrl, setLocalServerUrl] = useState(
    settings.localServerUrl || "http://localhost:11434"
  );
  const [discoveredModels, setDiscoveredModels] = useState<AvailableModel[]>(
    settings.discoveredModels || []
  );

  // Fetch status
  const [isFetching, setIsFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [fetchSuccessCount, setFetchSuccessCount] = useState<number | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Fetch actual models dynamically from provider API
  const handleFetchModels = async (provider: ModelProvider) => {
    setIsFetching(true);
    setFetchError(null);
    setFetchSuccessCount(null);

    const apiKey =
      provider === "gemini"
        ? geminiApiKey.trim()
        : provider === "openai"
        ? openaiApiKey.trim()
        : undefined;

    const localUrl = provider === "local" ? localServerUrl.trim() : undefined;

    try {
      const res = await fetch("/api/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, apiKey, localUrl }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || `Failed to fetch models for ${provider}`);
      }

      if (data.models && Array.isArray(data.models)) {
        // Merge with existing discovered models, replacing ones from this provider
        const otherProviderModels = discoveredModels.filter((m) => m.provider !== provider);
        const updated = [...otherProviderModels, ...data.models];
        setDiscoveredModels(updated);
        setFetchSuccessCount(data.models.length);

        // Auto save newly discovered models
        onSave({
          discoveredModels: updated,
          activeProvider: provider,
          ...(provider === "gemini" ? { geminiApiKey: apiKey } : {}),
          ...(provider === "openai" ? { openaiApiKey: apiKey } : {}),
          ...(provider === "local" ? { localServerUrl } : {}),
        });
      }
    } catch (err: unknown) {
      console.error("Fetch models error:", err);
      const msg = err instanceof Error ? err.message : "Error connecting to provider";
      setFetchError(msg);
    } finally {
      setIsFetching(false);
    }
  };

  const handleSaveAll = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      geminiApiKey: geminiApiKey.trim(),
      openaiApiKey: openaiApiKey.trim(),
      localServerUrl: localServerUrl.trim(),
      activeProvider: activeTab,
      discoveredModels,
    });
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 800);
  };

  const currentProviderModels = discoveredModels.filter((m) => m.provider === activeTab);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Model Providers & Local Runtime"
      description="Connect real model APIs or your local inference server. Models are fetched dynamically."
      maxWidth="xl"
    >
      <form onSubmit={handleSaveAll} className="space-y-4 pt-2">
        {/* Provider Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-100 dark:bg-[#141414]">
          <button
            type="button"
            onClick={() => {
              setActiveTab("gemini");
              setFetchError(null);
              setFetchSuccessCount(null);
            }}
            className={`py-2 text-xs font-mono transition-colors text-center ${
              activeTab === "gemini"
                ? "bg-white dark:bg-[#202020] text-black dark:text-white font-medium shadow-xs"
                : "text-neutral-500 hover:text-black dark:hover:text-white"
            }`}
          >
            Google Gemini
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("openai");
              setFetchError(null);
              setFetchSuccessCount(null);
            }}
            className={`py-2 text-xs font-mono transition-colors text-center ${
              activeTab === "openai"
                ? "bg-white dark:bg-[#202020] text-black dark:text-white font-medium shadow-xs"
                : "text-neutral-500 hover:text-black dark:hover:text-white"
            }`}
          >
            OpenAI
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("local");
              setFetchError(null);
              setFetchSuccessCount(null);
            }}
            className={`py-2 text-xs font-mono transition-colors text-center ${
              activeTab === "local"
                ? "bg-white dark:bg-[#202020] text-black dark:text-white font-medium shadow-xs"
                : "text-neutral-500 hover:text-black dark:hover:text-white"
            }`}
          >
            Local Runtime (Ollama)
          </button>
        </div>

        {/* Tab 1: Google Gemini */}
        {activeTab === "gemini" && (
          <div className="p-4 bg-neutral-100 dark:bg-[#121212] space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-medium text-black dark:text-white">
                GOOGLE GEMINI API CONFIGURATION
              </span>
              <span className="text-[11px] font-mono text-neutral-500">
                {currentProviderModels.length > 0
                  ? `${currentProviderModels.length} models verified`
                  : "No models fetched"}
              </span>
            </div>

            <div>
              <label className="block text-[11px] font-mono text-neutral-500 mb-1">
                API KEY
              </label>
              <div className="flex gap-2">
                <Input
                  type="password"
                  value={geminiApiKey}
                  onChange={(e) => setGeminiApiKey(e.target.value)}
                  placeholder="AIzaSy..."
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleFetchModels("gemini")}
                  disabled={isFetching || !geminiApiKey.trim()}
                  loading={isFetching}
                  className="shrink-0 text-xs font-mono"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1" />
                  Fetch Models
                </Button>
              </div>
            </div>

            <p className="text-[11px] text-neutral-500">
              Only genuine models returned from the Gemini API for this key will be available.
            </p>
          </div>
        )}

        {/* Tab 2: OpenAI */}
        {activeTab === "openai" && (
          <div className="p-4 bg-neutral-100 dark:bg-[#121212] space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-medium text-black dark:text-white">
                OPENAI API CONFIGURATION
              </span>
              <span className="text-[11px] font-mono text-neutral-500">
                {currentProviderModels.length > 0
                  ? `${currentProviderModels.length} models verified`
                  : "No models fetched"}
              </span>
            </div>

            <div>
              <label className="block text-[11px] font-mono text-neutral-500 mb-1">
                API KEY
              </label>
              <div className="flex gap-2">
                <Input
                  type="password"
                  value={openaiApiKey}
                  onChange={(e) => setOpenaiApiKey(e.target.value)}
                  placeholder="sk-..."
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleFetchModels("openai")}
                  disabled={isFetching || !openaiApiKey.trim()}
                  loading={isFetching}
                  className="shrink-0 text-xs font-mono"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1" />
                  Fetch Models
                </Button>
              </div>
            </div>

            <p className="text-[11px] text-neutral-500">
              Dynamically fetches supported chat models from OpenAI API for your account.
            </p>
          </div>
        )}

        {/* Tab 3: Local Runtime (Ollama / Local Inference) */}
        {activeTab === "local" && (
          <div className="p-4 bg-neutral-100 dark:bg-[#121212] space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-medium text-black dark:text-white flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5" />
                LOCAL INFERENCE SERVER (OLLAMA / LOCALAI)
              </span>
              <span className="text-[11px] font-mono text-neutral-500">
                {currentProviderModels.length > 0
                  ? `${currentProviderModels.length} local models found`
                  : "Not connected"}
              </span>
            </div>

            <div>
              <label className="block text-[11px] font-mono text-neutral-500 mb-1">
                SERVER ENDPOINT URL
              </label>
              <div className="flex gap-2">
                <Input
                  value={localServerUrl}
                  onChange={(e) => setLocalServerUrl(e.target.value)}
                  placeholder="http://localhost:11434"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleFetchModels("local")}
                  disabled={isFetching || !localServerUrl.trim()}
                  loading={isFetching}
                  className="shrink-0 text-xs font-mono"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1" />
                  Connect & Query
                </Button>
              </div>
            </div>

            <p className="text-[11px] text-neutral-500 leading-relaxed">
              Connect to your local Ollama or OpenAI-compatible server. Queries the local endpoint directly. Does not run automated scans or launch background processes.
            </p>
          </div>
        )}

        {/* Status Alerts */}
        {fetchError && (
          <div className="p-3 bg-red-50 dark:bg-red-950/30 text-xs text-red-600 dark:text-red-400 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{fetchError}</span>
          </div>
        )}

        {fetchSuccessCount !== null && (
          <div className="p-3 bg-neutral-200 dark:bg-[#1c1c1c] text-xs text-black dark:text-white flex items-center gap-2 font-mono">
            <Check className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>Successfully fetched {fetchSuccessCount} genuine models from {activeTab}.</span>
          </div>
        )}

        {/* Fetched Models List for Current Provider */}
        <div className="p-3 bg-neutral-100 dark:bg-[#121212] space-y-2">
          <div className="text-[11px] font-mono text-neutral-500 flex items-center justify-between">
            <span>VERIFIED MODELS FOR {activeTab.toUpperCase()} ({currentProviderModels.length})</span>
            {currentProviderModels.length > 0 && (
              <span className="text-emerald-500 font-mono">AVAILABLE FOR ASSISTANTS</span>
            )}
          </div>

          {currentProviderModels.length === 0 ? (
            <div className="py-4 text-center text-xs text-neutral-400 font-mono">
              No models fetched yet for {activeTab}. Enter details above and click Fetch Models.
            </div>
          ) : (
            <div className="max-h-40 overflow-y-auto space-y-1">
              {currentProviderModels.map((m) => (
                <div
                  key={m.id}
                  className="p-2 bg-white dark:bg-[#181818] text-xs font-mono flex items-center justify-between shadow-xs"
                >
                  <span className="font-medium text-black dark:text-white">{m.name}</span>
                  <span className="text-[10px] text-neutral-400 capitalize">{m.provider}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 pt-3">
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
