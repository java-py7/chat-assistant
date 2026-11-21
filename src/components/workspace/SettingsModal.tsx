import React, { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { AppSettings, AvailableModel, ModelProvider } from "@/types/assistant";
import {
  Check,
  AlertCircle,
  RefreshCw,
  Server,
  Zap,
  Globe,
  Plus,
  ShieldCheck,
  Activity,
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
    settings.localServerUrl || "http://localhost:1234/v1"
  );
  const [localApiKey, setLocalApiKey] = useState(settings.localApiKey || "");
  const [localCustomModel, setLocalCustomModel] = useState(settings.localCustomModel || "");
  const [localSelectedModel, setLocalSelectedModel] = useState<string>(() => {
    const firstLocal = settings.discoveredModels?.find((m) => m.provider === "local");
    return firstLocal?.id || settings.localCustomModel || "";
  });

  const [discoveredModels, setDiscoveredModels] = useState<AvailableModel[]>(
    settings.discoveredModels || []
  );

  // Fetch status
  const [isFetching, setIsFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [fetchSuccessCount, setFetchSuccessCount] = useState<number | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Connect & Test state for Local runtime
  const [isTestingLocal, setIsTestingLocal] = useState(false);
  const [localTestStatus, setLocalTestStatus] = useState<"idle" | "success" | "error">("idle");
  const [localTestResult, setLocalTestResult] = useState<{
    latencyMs: number;
    model: string;
    sampleReply: string;
  } | null>(null);
  const [localTestError, setLocalTestError] = useState<string | null>(null);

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
        : localApiKey.trim() || undefined;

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

        if (provider === "local" && data.models.length > 0) {
          setLocalSelectedModel(data.models[0].id);
        }

        // Auto save newly discovered models
        onSave({
          discoveredModels: updated,
          activeProvider: provider,
          ...(provider === "gemini" ? { geminiApiKey: apiKey } : {}),
          ...(provider === "openai" ? { openaiApiKey: apiKey } : {}),
          ...(provider === "local"
            ? {
                localServerUrl,
                localApiKey: localApiKey.trim(),
                localCustomModel: localCustomModel.trim(),
              }
            : {}),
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

  // Real "Connect & Test" for Universal Local / Custom API
  const handleConnectAndTestLocal = async () => {
    setIsTestingLocal(true);
    setLocalTestStatus("idle");
    setLocalTestError(null);
    setLocalTestResult(null);
    setFetchError(null);

    const url = localServerUrl.trim();
    if (!url) {
      setLocalTestStatus("error");
      setLocalTestError("Endpoint URL is required.");
      setIsTestingLocal(false);
      return;
    }

    if (!url.startsWith("http://") && !url.startsWith("https://")) {
      setLocalTestStatus("error");
      setLocalTestError("Endpoint URL must start with http:// or https:// (e.g. http://localhost:1234/v1).");
      setIsTestingLocal(false);
      return;
    }

    const startTime = performance.now();

    try {
      // 1. Validate & discover models from the local server
      let modelsList: AvailableModel[] = [];
      try {
        const fetchRes = await fetch("/api/models", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider: "local",
            localUrl: url,
            apiKey: localApiKey.trim() || undefined,
          }),
        });

        const fetchData = await fetchRes.json();
        if (fetchRes.ok && Array.isArray(fetchData.models) && fetchData.models.length > 0) {
          modelsList = fetchData.models;
          const otherProviderModels = discoveredModels.filter((m) => m.provider !== "local");
          const updated = [...otherProviderModels, ...modelsList];
          setDiscoveredModels(updated);
          setFetchSuccessCount(modelsList.length);
        }
      } catch (discoveryErr) {
        console.warn("Model discovery attempt warning:", discoveryErr);
      }

      // 2. Resolve model for real inference test
      const targetModel =
        localSelectedModel ||
        modelsList[0]?.id ||
        localCustomModel.trim() ||
        "local-model";

      // 3. Send real inference test request to {endpoint}/chat/completions
      const chatRes = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: "Respond with the single word: Connected" }],
          contextChunks: [
            {
              index: 1,
              text: "System connection test check.",
              sourceName: "connection-test",
              sourceType: "file",
            },
          ],
          model: targetModel,
          provider: "local",
          localUrl: url,
          apiKey: localApiKey.trim() || undefined,
        }),
      });

      const chatData = await chatRes.json();
      const endTime = performance.now();
      const latencyMs = Math.round(endTime - startTime);

      if (!chatRes.ok || chatData.error) {
        throw new Error(chatData.error || `Local server returned error HTTP ${chatRes.status}`);
      }

      const reply = chatData.reply || "";
      setLocalTestStatus("success");
      setLocalTestResult({
        latencyMs,
        model: targetModel,
        sampleReply: reply.slice(0, 100),
      });

      // Save verified configuration
      onSave({
        localServerUrl: url,
        localApiKey: localApiKey.trim(),
        localCustomModel: localCustomModel.trim(),
        activeProvider: "local",
        discoveredModels:
          modelsList.length > 0
            ? [...discoveredModels.filter((m) => m.provider !== "local"), ...modelsList]
            : discoveredModels,
      });
    } catch (err: unknown) {
      console.error("Connect & Test error:", err);
      const msg = err instanceof Error ? err.message : "Connection failed";
      setLocalTestStatus("error");

      let enrichedMsg = msg;
      if (
        typeof window !== "undefined" &&
        window.location.protocol === "https:" &&
        url.startsWith("http://localhost")
      ) {
        enrichedMsg +=
          " [Browser Security: Accessing an HTTP localhost endpoint from an HTTPS web application may trigger browser Mixed-Content or CORS restrictions. Enable CORS in your local server settings (e.g. LM Studio → Enable CORS, or llama.cpp '--cors *') or run ChatAssistant locally.]";
      }

      setLocalTestError(enrichedMsg);
    } finally {
      setIsTestingLocal(false);
    }
  };

  const handleAddCustomModel = () => {
    const custom = localCustomModel.trim();
    if (!custom) return;

    const exists = discoveredModels.some((m) => m.provider === "local" && m.id === custom);
    if (!exists) {
      const newModel: AvailableModel = {
        id: custom,
        name: custom,
        description: "Custom local OpenAI-compatible model",
        provider: "local",
      };
      const updated = [...discoveredModels, newModel];
      setDiscoveredModels(updated);
      setLocalSelectedModel(custom);
      onSave({
        discoveredModels: updated,
        localCustomModel: custom,
      });
    } else {
      setLocalSelectedModel(custom);
    }
  };

  const handleSaveAll = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      geminiApiKey: geminiApiKey.trim(),
      openaiApiKey: openaiApiKey.trim(),
      localServerUrl: localServerUrl.trim(),
      localApiKey: localApiKey.trim(),
      localCustomModel: localCustomModel.trim(),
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
      description="Connect cloud AI APIs or any local OpenAI-compatible inference server (LM Studio, llama.cpp, Ollama, vLLM)."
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
            Local / Custom API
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

        {/* Tab 3: Universal Local / Custom API (Runtime-Agnostic) */}
        {activeTab === "local" && (
          <div className="p-4 bg-neutral-100 dark:bg-[#121212] space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-medium text-black dark:text-white flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-neutral-700 dark:text-neutral-300" />
                LOCAL / CUSTOM API CONFIGURATION (OPENAI-COMPATIBLE)
              </span>
              <span className="text-[11px] font-mono text-neutral-500">
                {localTestStatus === "success" ? (
                  <span className="text-emerald-500 font-medium flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Connected
                  </span>
                ) : currentProviderModels.length > 0 ? (
                  `${currentProviderModels.length} models configured`
                ) : (
                  "Not connected"
                )}
              </span>
            </div>

            {/* Endpoint URL Field */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-mono text-neutral-500">
                  ENDPOINT URL (REQUIRED)
                </label>
                <span className="text-[10px] font-mono text-neutral-400">
                  e.g. http://localhost:1234/v1
                </span>
              </div>
              <Input
                value={localServerUrl}
                onChange={(e) => {
                  setLocalServerUrl(e.target.value);
                  setLocalTestStatus("idle");
                }}
                placeholder="http://localhost:1234/v1"
                className="font-mono text-xs"
              />
              <p className="text-[10px] text-neutral-400 mt-1">
                Connects to any local inference server exposing an OpenAI-compatible API (LM Studio, llama.cpp server, Ollama, vLLM, LocalAI, Jan, etc.).
              </p>
            </div>

            {/* Optional API Key Field */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-mono text-neutral-500">
                  API KEY / BEARER TOKEN (OPTIONAL)
                </label>
                <span className="text-[10px] font-mono text-neutral-400">
                  Optional auth token
                </span>
              </div>
              <Input
                type="password"
                value={localApiKey}
                onChange={(e) => setLocalApiKey(e.target.value)}
                placeholder="Leave blank if authentication is not required"
                className="font-mono text-xs"
              />
            </div>

            {/* Model Selection & Custom Model Input */}
            <div className="space-y-2 pt-1 border-t border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] font-mono text-neutral-500">
                  MODEL SELECTION
                </label>
                {currentProviderModels.length > 0 && (
                  <span className="text-[10px] font-mono text-emerald-500">
                    {currentProviderModels.length} models available
                  </span>
                )}
              </div>

              {currentProviderModels.length > 0 ? (
                <div>
                  <select
                    value={localSelectedModel}
                    onChange={(e) => setLocalSelectedModel(e.target.value)}
                    className="w-full rounded-none border-0 bg-white dark:bg-[#181818] px-3.5 py-2 text-xs font-mono text-neutral-900 dark:text-neutral-100 focus:outline-none"
                  >
                    {currentProviderModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.id})
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              {/* Manual Model ID Fallback */}
              <div>
                <label className="block text-[10px] font-mono text-neutral-400 mb-1">
                  Or enter model ID manually (if discovery is unavailable):
                </label>
                <div className="flex gap-2">
                  <Input
                    value={localCustomModel}
                    onChange={(e) => setLocalCustomModel(e.target.value)}
                    placeholder="e.g. qwen2.5-7b, llama-3.2, mistral..."
                    className="font-mono text-xs"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleAddCustomModel}
                    disabled={!localCustomModel.trim()}
                    className="shrink-0 text-xs font-mono"
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" />
                    Use Model
                  </Button>
                </div>
              </div>
            </div>

            {/* Actions: Fetch Models and Connect & Test */}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => handleFetchModels("local")}
                disabled={isFetching || isTestingLocal || !localServerUrl.trim()}
                loading={isFetching}
                className="text-xs font-mono"
              >
                <RefreshCw className="w-3.5 h-3.5 mr-1" />
                Fetch Models
              </Button>

              <Button
                type="button"
                size="sm"
                onClick={handleConnectAndTestLocal}
                disabled={isTestingLocal || isFetching || !localServerUrl.trim()}
                loading={isTestingLocal}
                className="bg-black text-white dark:bg-white dark:text-black text-xs font-mono font-medium"
              >
                <Zap className="w-3.5 h-3.5 mr-1 text-emerald-400" />
                Connect & Test
              </Button>
            </div>

            {/* Live Connection Test Results */}
            {localTestStatus === "success" && localTestResult && (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 text-xs font-mono border-l-2 border-emerald-500 space-y-1.5">
                <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-500" />
                    CONNECTED (TEST VERIFIED)
                  </span>
                  <span className="flex items-center gap-1 text-[11px]">
                    <Activity className="w-3 h-3" />
                    {localTestResult.latencyMs}ms latency
                  </span>
                </div>
                <div className="text-neutral-700 dark:text-neutral-300 text-[11px]">
                  Verified Model: <span className="font-bold">{localTestResult.model}</span>
                </div>
                <div className="text-[10px] text-neutral-500 truncate">
                  Response test snippet: &ldquo;{localTestResult.sampleReply}&rdquo;
                </div>
              </div>
            )}

            {localTestStatus === "error" && localTestError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/30 text-xs text-red-600 dark:text-red-400 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold font-mono">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>CONNECTION FAILED</span>
                </div>
                <p className="text-[11px] leading-relaxed font-mono">{localTestError}</p>
              </div>
            )}

            {/* Deployment & Networking Guidance */}
            <div className="p-2.5 bg-neutral-200/50 dark:bg-[#181818]/50 text-[11px] text-neutral-500 space-y-1">
              <div className="flex items-center gap-1 font-mono text-neutral-600 dark:text-neutral-400">
                <Globe className="w-3.5 h-3.5" />
                <span>Runtime Independence & Networking</span>
              </div>
              <p className="leading-relaxed">
                ChatAssistant connects directly to the URL specified without managing, launching, or locking into any specific runtime. When deployed online over HTTPS, ensure your local server permits CORS requests from your browser.
              </p>
            </div>
          </div>
        )}

        {/* Status Alerts for Cloud Fetch */}
        {fetchError && activeTab !== "local" && (
          <div className="p-3 bg-red-50 dark:bg-red-950/30 text-xs text-red-600 dark:text-red-400 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{fetchError}</span>
          </div>
        )}

        {fetchSuccessCount !== null && (
          <div className="p-3 bg-neutral-200 dark:bg-[#1c1c1c] text-xs text-black dark:text-white flex items-center gap-2 font-mono">
            <Check className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>Successfully fetched {fetchSuccessCount} genuine models from {activeTab === "local" ? "Local Server" : activeTab}.</span>
          </div>
        )}

        {/* Fetched Models List for Current Provider */}
        <div className="p-3 bg-neutral-100 dark:bg-[#121212] space-y-2">
          <div className="text-[11px] font-mono text-neutral-500 flex items-center justify-between">
            <span>VERIFIED MODELS FOR {activeTab === "local" ? "LOCAL RUNTIME" : activeTab.toUpperCase()} ({currentProviderModels.length})</span>
            {currentProviderModels.length > 0 && (
              <span className="text-emerald-500 font-mono">READY FOR ASSISTANTS</span>
            )}
          </div>

          {currentProviderModels.length === 0 ? (
            <div className="py-3 text-center text-xs text-neutral-400 font-mono">
              No models fetched yet for {activeTab === "local" ? "local server" : activeTab}. Enter endpoint and click Fetch Models.
            </div>
          ) : (
            <div className="max-h-36 overflow-y-auto space-y-1">
              {currentProviderModels.map((m) => (
                <div
                  key={`${m.provider}-${m.id}`}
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
