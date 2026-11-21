import React, { useState } from "react";
import {
  Assistant,
  Conversation,
  KnowledgeSource,
} from "@/types/assistant";
import {
  Plus,
  Trash2,
  Settings,
  Layers,
  FlaskConical,
  Sun,
  Moon,
  Home,
  Key,
  X,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  assistants: Assistant[];
  activeAssistant: Assistant | null;
  onSelectAssistant: (id: string) => void;
  onOpenCreateModal: () => void;
  onDeleteAssistant: (id: string) => void;
  conversations: Conversation[];
  activeConversation: Conversation | null;
  onSelectConversation: (convo: Conversation) => void;
  onNewConversation: () => void;
  onDeleteConversation: (id: string) => void;
  sources: KnowledgeSource[];
  onOpenKnowledgeModal: () => void;
  onOpenConfigModal: () => void;
  onOpenTestingModal: () => void;
  onOpenSettings: () => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onReturnToLanding: () => void;
}

export function Sidebar({
  isOpen,
  onClose,
  assistants,
  activeAssistant,
  onSelectAssistant,
  onOpenCreateModal,
  onDeleteAssistant,
  conversations,
  activeConversation,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  sources,
  onOpenKnowledgeModal,
  onOpenConfigModal,
  onOpenTestingModal,
  onOpenSettings,
  theme,
  onToggleTheme,
  onReturnToLanding,
}: SidebarProps) {
  // Confirmation Dialog States
  const [isDeleteAssistantConfirmOpen, setIsDeleteAssistantConfirmOpen] = useState(false);
  const [convoToDelete, setConvoToDelete] = useState<Conversation | null>(null);

  if (!isOpen) return null;

  return (
    <>
      {/* Mobile/Desktop Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Slide-out Mobile/Desktop Drawer (Square, Borderless, Soft Deep Shadow) */}
      <aside className="fixed inset-y-0 left-0 z-50 w-[85vw] max-w-xs sm:w-80 flex flex-col justify-between bg-[#e8eaee] dark:bg-[#090909] text-neutral-900 dark:text-neutral-100 shadow-[10px_0_40px_rgba(0,0,0,0.18)] dark:shadow-[10px_0_40px_rgba(0,0,0,0.85)] animate-in slide-in-from-left duration-200 select-none overflow-hidden">
        {/* Top Header */}
        <div className="p-4 space-y-3 bg-[#dfe2e7] dark:bg-[#060606]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {/* 2. Provided Chatbot Logo Asset */}
              <div className="w-6 h-6 flex items-center justify-center">
                <img
                  src="/assets/logo.png"
                  alt="ChatAssistant Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <span className="text-xs font-semibold tracking-tight">
                ChatAssistant
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={onReturnToLanding}
                className="p-1.5 text-neutral-500 hover:text-black dark:hover:text-white transition-colors"
                title="Landing Page"
                aria-label="Home"
              >
                <Home className="w-4 h-4" />
              </button>
              <button
                onClick={onClose}
                className="p-1.5 text-neutral-500 hover:text-black dark:hover:text-white transition-colors"
                title="Close Sidebar"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* New Chat Button */}
          <Button
            onClick={() => {
              onNewConversation();
              onClose();
            }}
            size="sm"
            className="w-full justify-start text-xs font-medium bg-black text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 shadow-sm"
          >
            <Plus className="w-4 h-4 mr-2" />
            New Chat
          </Button>

          {/* Assistant Switcher */}
          <div className="space-y-1 pt-1">
            <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
              <span>ACTIVE ASSISTANT</span>
              <button
                onClick={() => {
                  onOpenCreateModal();
                  onClose();
                }}
                className="hover:text-black dark:hover:text-white transition-colors flex items-center gap-0.5"
              >
                <Plus className="w-3 h-3" />
                <span>New</span>
              </button>
            </div>

            <div className="relative">
              <select
                value={activeAssistant?.id || ""}
                onChange={(e) => onSelectAssistant(e.target.value)}
                className="w-full appearance-none rounded-none border-0 bg-neutral-200/80 dark:bg-[#141414] px-3 py-2 pr-7 text-xs font-medium text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-400 dark:focus:ring-neutral-600 truncate"
              >
                {assistants.map((asst) => (
                  <option key={asst.id} value={asst.id}>
                    {asst.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-neutral-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Assistant Tools & Conversation Threads */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Assistant Actions */}
          <div className="space-y-1">
            <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 mb-1">
              ASSISTANT TOOLS
            </div>

            <button
              onClick={() => {
                onOpenKnowledgeModal();
                onClose();
              }}
              className="w-full flex items-center justify-between px-3 py-2 text-xs text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#141414] transition-colors text-left"
            >
              <div className="flex items-center gap-2.5">
                <Layers className="w-3.5 h-3.5 text-neutral-500" />
                <span>Knowledge Sources</span>
              </div>
              <span className="text-[11px] font-mono px-1.5 py-0.2 bg-neutral-200 dark:bg-[#1c1c1c] text-neutral-700 dark:text-neutral-300">
                {sources.length}
              </span>
            </button>

            <button
              onClick={() => {
                onOpenConfigModal();
                onClose();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#141414] transition-colors text-left"
            >
              <Settings className="w-3.5 h-3.5 text-neutral-500" />
              <span>Assistant Configuration</span>
            </button>

            <button
              onClick={() => {
                onOpenTestingModal();
                onClose();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#141414] transition-colors text-left"
            >
              <FlaskConical className="w-3.5 h-3.5 text-neutral-500" />
              <span>Testing & Publishing</span>
            </button>
          </div>

          {/* Conversations History */}
          <div className="space-y-1 pt-2">
            <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 mb-1">
              CONVERSATIONS
            </div>

            {conversations.length === 0 ? (
              <div className="text-xs text-neutral-400 italic px-3 py-2">
                No past conversations
              </div>
            ) : (
              conversations.map((convo) => (
                <div
                  key={convo.id}
                  onClick={() => {
                    onSelectConversation(convo);
                    onClose();
                  }}
                  className={`group flex items-center justify-between px-3 py-2 text-xs cursor-pointer transition-colors ${
                    activeConversation?.id === convo.id
                      ? "bg-neutral-200 dark:bg-[#181818] text-black dark:text-white font-medium"
                      : "text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-[#141414] hover:text-black dark:hover:text-white"
                  }`}
                >
                  <span className="truncate pr-2">{convo.title}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setConvoToDelete(convo);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 text-neutral-400 hover:text-red-500 transition-opacity"
                    title="Delete conversation"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Bottom Utility Controls */}
        <div className="p-4 bg-[#dfe2e7] dark:bg-[#060606] space-y-1">
          <button
            onClick={() => {
              onOpenSettings();
              onClose();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-[#141414] hover:text-black dark:hover:text-white transition-colors"
          >
            <Key className="w-3.5 h-3.5" />
            <span>API Keys & Runtime</span>
          </button>

          <div className="flex items-center justify-between px-3 py-2">
            <span className="text-xs text-neutral-500">Theme</span>
            <button
              onClick={onToggleTheme}
              className="p-1.5 text-neutral-500 hover:text-black dark:hover:text-white transition-colors"
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              aria-label="Toggle theme"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-neutral-300" />
              ) : (
                <Moon className="w-4 h-4 text-neutral-600" />
              )}
            </button>
          </div>

          {activeAssistant && (
            <button
              onClick={() => setIsDeleteAssistantConfirmOpen(true)}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              <span>Delete Assistant</span>
            </button>
          )}
        </div>
      </aside>

      {/* 4. shadcn/ui Confirm Dialog for Deleting Assistant (Replacing browser confirm) */}
      {activeAssistant && (
        <ConfirmDialog
          isOpen={isDeleteAssistantConfirmOpen}
          onClose={() => setIsDeleteAssistantConfirmOpen(false)}
          onConfirm={() => {
            onDeleteAssistant(activeAssistant.id);
            onClose();
          }}
          title="Delete Assistant"
          description={`Are you sure you want to permanently delete assistant "${activeAssistant.name}" and all its uploaded documents and vector embeddings? This action cannot be undone.`}
          confirmText="Delete Assistant"
          variant="danger"
        />
      )}

      {/* 4. shadcn/ui Confirm Dialog for Deleting Conversation (Replacing browser confirm) */}
      {convoToDelete && (
        <ConfirmDialog
          isOpen={Boolean(convoToDelete)}
          onClose={() => setConvoToDelete(null)}
          onConfirm={() => {
            if (convoToDelete) {
              onDeleteConversation(convoToDelete.id);
            }
            setConvoToDelete(null);
          }}
          title="Delete Conversation"
          description={`Are you sure you want to delete conversation "${convoToDelete.title}"?`}
          confirmText="Delete Conversation"
          variant="danger"
        />
      )}
    </>
  );
}
