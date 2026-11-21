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
import { Modal } from "@/components/ui/Modal";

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
  const [sources, setSources] = useState<KnowledgeSource[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [settings, setSettings] = useState<AppSettings>(getAppSettings());

  // Sidebar Closed by Default (ChatGPT Style)
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // Modal Views for Assistant Tools
  const [isKnowledgeModalOpen, setIsKnowledgeModalOpen] = useState(false);
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const [isTestingModalOpen, setIsTestingModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);

  // Initialize Assistants & State
  const loadWorkspace = useCallback(() => {
    let currentAssistants = getAssistants();

    if (currentAssistants.length === 0) {
      const initialAsst: Assistant = {
        id: generateId("asst"),
        name: "General Knowledge Assistant",
        description: "Primary enterprise assistant for internal policies and workflows",
        intendedUse: "General Company Knowledge",
        systemInstructions:
          "You are the official Company Knowledge Assistant. Use the company knowledge sources provided to formulate accurate, helpful answers. Cite sources with [1], [2], etc.",
        model: "gemini-2.0-flash",
        modelProvider: "gemini",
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

  const handleRefreshSources = () => {
    if (activeAssistant) {
      setSources(getSources(activeAssistant.id));
    }
  };

  const handleSelectAssistant = (id: string) => {
    const matched = assistants.find((a) => a.id === id);
    if (matched) {
      setActiveAssistant(matched);
      setActiveAssistantId(matched.id);
      setSources(getSources(matched.id));
      const convos = getConversations(matched.id);
      setConversations(convos);
      setActiveConversation(convos[0] || null);
    }
  };

  const handleAssistantCreated = (newAsst: Assistant) => {
    saveAssistant(newAsst);
    setAssistants((prev) => [newAsst, ...prev]);
    setActiveAssistant(newAsst);
    setActiveAssistantId(newAsst.id);
    setSources([]);
    setConversations([]);
    setActiveConversation(null);
    setIsKnowledgeModalOpen(true);
  };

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
  };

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

  const handleSaveSettings = (updates: Partial<AppSettings>) => {
    const updated = saveAppSettings(updates);
    setSettings(updated);
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-white dark:bg-black text-neutral-900 dark:text-neutral-100 relative">
      {/* Collapsible Sidebar (Closed by Default) */}
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        assistants={assistants}
        activeAssistant={activeAssistant}
        onSelectAssistant={handleSelectAssistant}
        onOpenCreateModal={() => setIsCreateModalOpen(true)}
        onDeleteAssistant={handleDeleteAssistant}
        conversations={conversations}
        activeConversation={activeConversation}
        onSelectConversation={(convo) => setActiveConversation(convo)}
        onNewConversation={handleNewConversation}
        onDeleteConversation={handleDeleteConversation}
        sources={sources}
        onOpenKnowledgeModal={() => setIsKnowledgeModalOpen(true)}
        onOpenConfigModal={() => setIsConfigModalOpen(true)}
        onOpenTestingModal={() => setIsTestingModalOpen(true)}
        onOpenSettings={() => setIsSettingsModalOpen(true)}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onReturnToLanding={onReturnToLanding}
      />

      {/* Main Spacious Chat Screen — No Top Navigation Bar */}
      <main className="flex-1 flex flex-col h-full min-w-0 overflow-hidden relative">
        {activeAssistant ? (
          <ChatView
            assistant={activeAssistant}
            conversation={activeConversation}
            settings={settings}
            onNewConversation={() => {
              if (activeAssistant) {
                setConversations(getConversations(activeAssistant.id));
              }
            }}
            onOpenSidebar={() => setIsSidebarOpen(true)}
          />
        ) : (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center my-auto">
            <h3 className="text-xl font-medium text-black dark:text-white mb-2">
              No Assistant Selected
            </h3>
            <p className="text-xs text-neutral-500 max-w-sm mb-6">
              Create a dedicated assistant to start querying your knowledge base.
            </p>
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="px-4 py-2 bg-black text-white dark:bg-white dark:text-black text-xs font-medium"
            >
              Create New Assistant
            </button>
          </div>
        )}
      </main>

      {/* Knowledge Base Modal */}
      {activeAssistant && (
        <Modal
          isOpen={isKnowledgeModalOpen}
          onClose={() => setIsKnowledgeModalOpen(false)}
          title="Knowledge Sources"
          description={`Manage documents and approved website URLs for ${activeAssistant.name}.`}
          maxWidth="2xl"
        >
          <div className="max-h-[78vh] overflow-y-auto pr-0 sm:pr-1">
            <KnowledgeView
              assistant={activeAssistant}
              sources={sources}
              settings={settings}
              onRefreshSources={handleRefreshSources}
            />
          </div>
        </Modal>
      )}

      {/* Assistant Configuration Modal */}
      {activeAssistant && (
        <Modal
          isOpen={isConfigModalOpen}
          onClose={() => setIsConfigModalOpen(false)}
          title="Assistant Configuration"
          description={`Update model, persona prompt, and retrieval settings for ${activeAssistant.name}.`}
          maxWidth="2xl"
        >
          <div className="max-h-[78vh] overflow-y-auto pr-0 sm:pr-1">
            <AssistantConfigView
              assistant={activeAssistant}
              settings={settings}
              onOpenSettings={() => setIsSettingsModalOpen(true)}
              onUpdate={(updated) => {
                setActiveAssistant(updated);
                setAssistants(getAssistants());
              }}
            />
          </div>
        </Modal>
      )}

      {/* Testing & Publishing Modal */}
      {activeAssistant && (
        <Modal
          isOpen={isTestingModalOpen}
          onClose={() => setIsTestingModalOpen(false)}
          title="Testing & Publishing"
          description="Inspect vector similarity matching, share links, and review unanswered queries."
          maxWidth="2xl"
        >
          <div className="max-h-[78vh] overflow-y-auto pr-0 sm:pr-1">
            <TestingPublishingView
              assistant={activeAssistant}
              sources={sources}
              settings={settings}
              onUpdateAssistant={(updated) => {
                setActiveAssistant(updated);
                setAssistants(getAssistants());
              }}
            />
          </div>
        </Modal>
      )}

      {/* Create Assistant Modal */}
      <CreateAssistantModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onCreate={handleAssistantCreated}
        settings={settings}
        onOpenSettings={() => setIsSettingsModalOpen(true)}
      />

      {/* API Settings Modal */}
      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        settings={settings}
        onSave={handleSaveSettings}
      />
    </div>
  );
}
