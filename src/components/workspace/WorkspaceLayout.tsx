import React, { useState, useEffect, useCallback } from "react";
import {
  Assistant,
  Conversation,
  KnowledgeSource,
  AppSettings,
} from "@/types/assistant";
import {
  getAssistants,
  saveAssistant,
  deleteAssistant,
  getActiveAssistantId,
  setActiveAssistantId,
  getSources,
  getConversations,
  saveConversation,
  deleteConversation,
  getAppSettings,
  saveAppSettings,
} from "@/lib/storage";
import { generateId } from "@/lib/utils";
import { Sidebar } from "./Sidebar";
import { ChatView } from "./ChatView";
import { KnowledgeView } from "./KnowledgeView";
import { AssistantConfigView } from "./AssistantConfigView";
import { TestingPublishingView } from "./TestingPublishingView";
import { CreateAssistantModal } from "./CreateAssistantModal";
import { SettingsModal } from "./SettingsModal";
import {
  Menu,
  MessageSquare,
  Layers,
  Settings as SettingsIcon,
  FlaskConical,
  Plus,
  Sparkles,
  Bot,
} from "lucide-react";
import { Button } from "@/components/ui/Button";

interface WorkspaceLayoutProps {
  onReturnToLanding: () => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
}

export function WorkspaceLayout({
  onReturnToLanding,
  theme,
  onToggleTheme,
}: WorkspaceLayoutProps) {
  const [assistants, setAssistants] = useState<Assistant[]>([]);
  const [activeAssistant, setActiveAssistant] = useState<Assistant | null>(null);
  const [activeTab, setActiveTab] = useState<"chat" | "knowledge" | "config" | "testing">("chat");
  const [sources, setSources] = useState<KnowledgeSource[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [settings, setSettings] = useState<AppSettings>(getAppSettings());

  // Modal States
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Initialize Assistants & State
  const loadWorkspace = useCallback(() => {
    let currentAssistants = getAssistants();

    // If no assistants exist, create an initial clean assistant for instant experience
    if (currentAssistants.length === 0) {
      const initialAsst: Assistant = {
        id: generateId("asst"),
        name: "Acme Knowledge Assistant",
        description: "Primary enterprise assistant for internal policies and workflows",
        intendedUse: "HR & Company Knowledge",
        systemInstructions:
          "You are the official Acme Knowledge Assistant. Use the company knowledge sources provided to formulate accurate, helpful answers. Cite sources with [1], [2], etc.",
        model: "gemini-2.0-flash",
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
      saveAssistant(initialAsst);
      currentAssistants = [initialAsst];
    }

    setAssistants(currentAssistants);

    const savedActiveId = getActiveAssistantId();
    const matched =
      currentAssistants.find((a) => a.id === savedActiveId) || currentAssistants[0];

    setActiveAssistant(matched);
    setActiveAssistantId(matched?.id || null);

    if (matched) {
      setSources(getSources(matched.id));
      const convos = getConversations(matched.id);
      setConversations(convos);
      setActiveConversation(convos[0] || null);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // Refresh sources
  const handleRefreshSources = () => {
    if (activeAssistant) {
      setSources(getSources(activeAssistant.id));
    }
  };

  // Switch Active Assistant
  const handleSelectAssistant = (id: string) => {
    const matched = assistants.find((a) => a.id === id);
    if (matched) {
      setActiveAssistant(matched);
      setActiveAssistantId(matched.id);
      setSources(getSources(matched.id));
      const convos = getConversations(matched.id);
      setConversations(convos);
      setActiveConversation(convos[0] || null);
      setActiveTab("chat");
    }
  };

  // Handle Assistant Created
  const handleAssistantCreated = (newAsst: Assistant) => {
    saveAssistant(newAsst);
    setAssistants((prev) => [newAsst, ...prev]);
    setActiveAssistant(newAsst);
    setActiveAssistantId(newAsst.id);
    setSources([]);
    setConversations([]);
    setActiveConversation(null);
    // Direct user to knowledge upload tab as natural next step!
    setActiveTab("knowledge");
  };

  // Handle Assistant Deleted
  const handleDeleteAssistant = async (id: string) => {
    await deleteAssistant(id);
    const remaining = getAssistants();
    setAssistants(remaining);
    if (remaining.length > 0) {
      handleSelectAssistant(remaining[0].id);
    } else {
      setActiveAssistant(null);
      setSources([]);
      setConversations([]);
      setActiveConversation(null);
    }
  };

  // New Chat Conversation
  const handleNewConversation = () => {
    if (!activeAssistant) return;
    const newConvo: Conversation = {
      id: generateId("convo"),
      assistantId: activeAssistant.id,
      title: "New Conversation",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    saveConversation(newConvo);
    setConversations((prev) => [newConvo, ...prev]);
    setActiveConversation(newConvo);
    setActiveTab("chat");
  };

  // Delete Conversation
  const handleDeleteConversation = (id: string) => {
    deleteConversation(id);
    if (activeAssistant) {
      const remaining = getConversations(activeAssistant.id);
      setConversations(remaining);
      if (activeConversation?.id === id) {
        setActiveConversation(remaining[0] || null);
      }
    }
  };

  // Update Settings
  const handleSaveSettings = (updates: Partial<AppSettings>) => {
    const updated = saveAppSettings(updates);
    setSettings(updated);
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
      {/* Sidebar Navigation */}
      <Sidebar
        assistants={assistants}
        activeAssistant={activeAssistant}
        onSelectAssistant={handleSelectAssistant}
        onOpenCreateModal={() => setIsCreateModalOpen(true)}
        onDeleteAssistant={handleDeleteAssistant}
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          setIsMobileMenuOpen(false);
        }}
        conversations={conversations}
        activeConversation={activeConversation}
        onSelectConversation={(convo) => {
          setActiveConversation(convo);
          setIsMobileMenuOpen(false);
        }}
        onNewConversation={handleNewConversation}
        onDeleteConversation={handleDeleteConversation}
        sources={sources}
        onOpenSettings={() => setIsSettingsModalOpen(true)}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onReturnToLanding={onReturnToLanding}
        isOpenMobile={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden">
        {/* Top Workspace Header */}
        <header className="h-14 border-b border-slate-200/80 dark:border-slate-800/80 px-4 sm:px-6 flex items-center justify-between shrink-0 bg-white/70 dark:bg-[#0B0F17]/70 backdrop-blur-md z-10">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {activeAssistant && (
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {activeAssistant.name}
                </span>
                <span className="hidden sm:inline-block text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 truncate">
                  {activeAssistant.intendedUse}
                </span>
              </div>
            )}
          </div>

          {/* Navigation Pills in Header */}
          {activeAssistant && (
            <div className="flex items-center gap-1.5 bg-slate-100/80 dark:bg-slate-900/80 p-1 rounded-xl border border-slate-200/60 dark:border-slate-800/60">
              <button
                onClick={() => setActiveTab("chat")}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                  activeTab === "chat"
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Chat</span>
              </button>

              <button
                onClick={() => setActiveTab("knowledge")}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                  activeTab === "knowledge"
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Knowledge</span>
                <span className="text-[10px] font-mono px-1 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                  {sources.length}
                </span>
              </button>

              <button
                onClick={() => setActiveTab("config")}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                  activeTab === "config"
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <SettingsIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Settings</span>
              </button>

              <button
                onClick={() => setActiveTab("testing")}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                  activeTab === "testing"
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Testing</span>
              </button>
            </div>
          )}

          {/* Right Header: New Chat Button (when in chat tab) */}
          <div className="flex items-center gap-2">
            {activeTab === "chat" && (
              <Button
                onClick={handleNewConversation}
                size="xs"
                variant="outline"
                className="text-xs"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                <span className="hidden sm:inline">New Thread</span>
              </Button>
            )}
          </div>
        </header>

        {/* Tab View Container */}
        <div className="flex-1 overflow-y-auto">
          {activeAssistant ? (
            <>
              {activeTab === "chat" && (
                <ChatView
                  assistant={activeAssistant}
                  conversation={activeConversation}
                  settings={settings}
                  onNewConversation={() => {
                    if (activeAssistant) {
                      setConversations(getConversations(activeAssistant.id));
                    }
                  }}
                />
              )}

              {activeTab === "knowledge" && (
                <KnowledgeView
                  assistant={activeAssistant}
                  sources={sources}
                  settings={settings}
                  onRefreshSources={handleRefreshSources}
                />
              )}

              {activeTab === "config" && (
                <AssistantConfigView
                  assistant={activeAssistant}
                  onUpdate={(updated) => {
                    setActiveAssistant(updated);
                    setAssistants(getAssistants());
                  }}
                />
              )}

              {activeTab === "testing" && (
                <TestingPublishingView
                  assistant={activeAssistant}
                  sources={sources}
                  settings={settings}
                  onUpdateAssistant={(updated) => {
                    setActiveAssistant(updated);
                    setAssistants(getAssistants());
                  }}
                />
              )}
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center my-auto">
              <Bot className="w-12 h-12 text-slate-400 mb-4 opacity-50" />
              <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-200">
                No Assistants Available
              </h3>
              <p className="text-xs text-slate-500 max-w-sm mt-1 mb-4">
                Create a dedicated assistant to start indexing knowledge and asking questions.
              </p>
              <Button
                onClick={() => setIsCreateModalOpen(true)}
                className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs"
              >
                <Plus className="w-3.5 h-3.5 mr-1.5" />
                Create New Assistant
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Global Modals */}
      <CreateAssistantModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onCreate={handleAssistantCreated}
      />

      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        settings={settings}
        onSave={handleSaveSettings}
      />
    </div>
  );
}
