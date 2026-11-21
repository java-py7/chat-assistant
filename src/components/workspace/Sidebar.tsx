import React from "react";
import {
  Assistant,
  Conversation,
  KnowledgeSource,
} from "@/types/assistant";
import {
  Bot,
  Plus,
  MessageSquare,
  Layers,
  Settings,
  FlaskConical,
  Sun,
  Moon,
  ChevronDown,
  Trash2,
  SlidersHorizontal,
  Home,
  FileText,
  Key,
} from "lucide-react";
import { Button } from "@/components/ui/Button";

interface SidebarProps {
  assistants: Assistant[];
  activeAssistant: Assistant | null;
  onSelectAssistant: (id: string) => void;
  onOpenCreateModal: () => void;
  onDeleteAssistant: (id: string) => void;
  activeTab: "chat" | "knowledge" | "config" | "testing";
  onChangeTab: (tab: "chat" | "knowledge" | "config" | "testing") => void;
  conversations: Conversation[];
  activeConversation: Conversation | null;
  onSelectConversation: (convo: Conversation) => void;
  onNewConversation: () => void;
  onDeleteConversation: (id: string) => void;
  sources: KnowledgeSource[];
  onOpenSettings: () => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onReturnToLanding: () => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  assistants,
  activeAssistant,
  onSelectAssistant,
  onOpenCreateModal,
  onDeleteAssistant,
  activeTab,
  onChangeTab,
  conversations,
  activeConversation,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  sources,
  onOpenSettings,
  theme,
  onToggleTheme,
  onReturnToLanding,
  isOpenMobile,
  onCloseMobile,
}: SidebarProps) {
  return (
    <>
      {/* Mobile Backdrop */}
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      {/* Sidebar Panel */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-72 flex flex-col justify-between bg-slate-50 dark:bg-[#070A10] border-r border-slate-200/80 dark:border-slate-800/80 transition-transform duration-200 ease-in-out ${
          isOpenMobile ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        {/* Top Header & Assistant Switcher */}
        <div className="p-4 space-y-4 border-b border-slate-200/80 dark:border-slate-800/80">
          {/* Brand & Landing Link */}
          <div className="flex items-center justify-between">
            <button
              onClick={onReturnToLanding}
              className="flex items-center gap-2.5 text-left group"
              title="Return to Landing Page"
            >
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white shadow-sm">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100 group-hover:text-indigo-400 transition-colors">
                  OmniKnow
                </div>
                <div className="text-[10px] text-slate-400">Knowledge Builder</div>
              </div>
            </button>

            <button
              onClick={onReturnToLanding}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
              title="Home / Landing"
            >
              <Home className="w-4 h-4" />
            </button>
          </div>

          {/* Assistant Selector & New Button */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-1">
              <span>Assistant</span>
              <button
                onClick={onOpenCreateModal}
                className="hover:text-indigo-400 flex items-center gap-1 transition-colors"
              >
                <Plus className="w-3 h-3" />
                <span>New</span>
              </button>
            </div>

            {assistants.length > 0 ? (
              <div className="relative">
                <select
                  value={activeAssistant?.id || ""}
                  onChange={(e) => onSelectAssistant(e.target.value)}
                  className="w-full appearance-none rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-2 pr-8 text-xs font-medium text-slate-900 dark:text-slate-100 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30 truncate"
                >
                  {assistants.map((asst) => (
                    <option key={asst.id} value={asst.id}>
                      {asst.name} ({asst.intendedUse})
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            ) : (
              <Button
                onClick={onOpenCreateModal}
                size="sm"
                className="w-full text-xs bg-indigo-600 hover:bg-indigo-500 text-white"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                Create Assistant
              </Button>
            )}
          </div>
        </div>

        {/* Middle Navigation Tabs & Threads */}
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {/* Main Workspace Navigation */}
          {activeAssistant && (
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-2 py-1">
                Workspace
              </div>

              <button
                onClick={() => onChangeTab("chat")}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                  activeTab === "chat"
                    ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/50"
                }`}
              >
                <MessageSquare className="w-4 h-4 text-indigo-500" />
                <span>Chat Area</span>
              </button>

              <button
                onClick={() => onChangeTab("knowledge")}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                  activeTab === "knowledge"
                    ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/50"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Layers className="w-4 h-4 text-sky-500" />
                  <span>Knowledge Base</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-mono">
                  {sources.length}
                </span>
              </button>

              <button
                onClick={() => onChangeTab("config")}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                  activeTab === "config"
                    ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/50"
                }`}
              >
                <Settings className="w-4 h-4 text-emerald-500" />
                <span>Configuration</span>
              </button>

              <button
                onClick={() => onChangeTab("testing")}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                  activeTab === "testing"
                    ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/50"
                }`}
              >
                <FlaskConical className="w-4 h-4 text-violet-500" />
                <span>Testing & Publish</span>
              </button>
            </div>
          )}

          {/* Conversations Section (when in chat view) */}
          {activeAssistant && activeTab === "chat" && (
            <div className="space-y-1 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
              <div className="flex items-center justify-between px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <span>Conversations</span>
                <button
                  onClick={onNewConversation}
                  className="hover:text-indigo-400 flex items-center gap-1 transition-colors"
                  title="Start new conversation"
                >
                  <Plus className="w-3 h-3" />
                  <span>New</span>
                </button>
              </div>

              {conversations.length === 0 ? (
                <div className="px-3 py-2 text-[11px] text-slate-400 italic">
                  No previous conversations
                </div>
              ) : (
                conversations.map((convo) => (
                  <div
                    key={convo.id}
                    className={`group flex items-center justify-between px-3 py-2 rounded-xl text-xs cursor-pointer transition-colors ${
                      activeConversation?.id === convo.id
                        ? "bg-slate-200/70 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 font-medium"
                        : "text-slate-500 dark:text-slate-400 hover:bg-slate-200/40 dark:hover:bg-slate-800/40 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                    onClick={() => onSelectConversation(convo)}
                  >
                    <span className="truncate pr-2">{convo.title}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteConversation(convo.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-500 transition-opacity"
                      title="Delete thread"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Bottom Actions: Settings, Theme, Assistant Deletion */}
        <div className="p-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-1">
          <button
            onClick={onOpenSettings}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
          >
            <Key className="w-3.5 h-3.5 text-indigo-400" />
            <span>API Keys & Runtime</span>
          </button>

          <div className="flex items-center justify-between px-3 py-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">Theme</span>
            <button
              onClick={onToggleTheme}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-400" />
              )}
            </button>
          </div>

          {activeAssistant && (
            <button
              onClick={() => {
                if (
                  confirm(
                    `Are you sure you want to permanently delete assistant "${activeAssistant.name}" and all its knowledge chunks?`
                  )
                ) {
                  onDeleteAssistant(activeAssistant.id);
                }
              }}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-[11px] text-rose-500 hover:bg-rose-500/10 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              <span>Delete Assistant</span>
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
