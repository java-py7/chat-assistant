import React from "react";
import {
  Sparkles,
  ArrowRight,
  Bot,
  FileText,
  MessageSquareText,
  Sun,
  Moon,
  Layers,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";

interface LandingHeroProps {
  onOpenWorkspace: () => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
}

export function LandingHero({
  onOpenWorkspace,
  theme,
  onToggleTheme,
}: LandingHeroProps) {
  return (
    <div className="relative w-full h-screen max-h-screen overflow-hidden flex flex-col justify-between bg-[#070A10] text-slate-100 select-none">
      {/* Visual Connected Knowledge Background */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
        {/* Subtle Gradient Glows */}
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[700px] h-[450px] bg-indigo-600/20 blur-[130px] rounded-full" />
        <div className="absolute bottom-10 -left-20 w-[450px] h-[350px] bg-blue-600/15 blur-[120px] rounded-full" />
        <div className="absolute top-1/3 -right-20 w-[500px] h-[400px] bg-violet-600/15 blur-[140px] rounded-full" />

        {/* Abstract Connected Neural Knowledge Constellation */}
        <svg
          className="absolute inset-0 w-full h-full opacity-[0.22] dark:opacity-[0.25]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="lineGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#818CF8" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.2" />
            </linearGradient>
            <radialGradient id="nodeGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#A5B4FC" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Network Connection Lines */}
          <line x1="15%" y1="20%" x2="35%" y2="40%" stroke="url(#lineGrad)" strokeWidth="1" strokeDasharray="3 3" />
          <line x1="35%" y1="40%" x2="50%" y2="28%" stroke="url(#lineGrad)" strokeWidth="1" />
          <line x1="50%" y1="28%" x2="70%" y2="35%" stroke="url(#lineGrad)" strokeWidth="1" strokeDasharray="4 4" />
          <line x1="70%" y1="35%" x2="85%" y2="18%" stroke="url(#lineGrad)" strokeWidth="1" />
          <line x1="35%" y1="40%" x2="28%" y2="65%" stroke="url(#lineGrad)" strokeWidth="1" strokeDasharray="5 5" />
          <line x1="50%" y1="28%" x2="52%" y2="60%" stroke="url(#lineGrad)" strokeWidth="1.2" />
          <line x1="70%" y1="35%" x2="78%" y2="68%" stroke="url(#lineGrad)" strokeWidth="1" strokeDasharray="3 3" />
          <line x1="52%" y1="60%" x2="78%" y2="68%" stroke="url(#lineGrad)" strokeWidth="1" />
          <line x1="28%" y1="65%" x2="52%" y2="60%" stroke="url(#lineGrad)" strokeWidth="1" />

          {/* Neural Document Nodes */}
          <circle cx="15%" cy="20%" r="5" fill="#818CF8" />
          <circle cx="35%" cy="40%" r="7" fill="#6366F1" />
          <circle cx="50%" cy="28%" r="9" fill="#38BDF8" />
          <circle cx="70%" cy="35%" r="6" fill="#818CF8" />
          <circle cx="85%" cy="18%" r="5" fill="#C084FC" />
          <circle cx="28%" cy="65%" r="6" fill="#38BDF8" />
          <circle cx="52%" cy="60%" r="8" fill="#818CF8" />
          <circle cx="78%" cy="68%" r="6" fill="#6366F1" />
        </svg>

        {/* Minimal Grid Overlay */}
        <div
          className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)]"
        />
      </div>

      {/* Subtle Readability Overlay */}
      <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-[1px] pointer-events-none z-0" />

      {/* Header */}
      <header className="relative z-10 w-full px-6 py-5 sm:px-12 flex items-center justify-between border-b border-white/[0.06]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Bot className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="text-base font-semibold tracking-tight text-white flex items-center gap-2">
              OmniKnow
              <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                PROJ 3
              </span>
            </div>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              Company Knowledge Chatbot Builder
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={onToggleTheme}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
            title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4 text-amber-300" />
            ) : (
              <Moon className="w-4 h-4 text-indigo-300" />
            )}
          </button>

          <Button
            onClick={onOpenWorkspace}
            size="sm"
            className="hidden sm:inline-flex bg-white/10 hover:bg-white/15 text-white border border-white/15"
          >
            Open Workspace
          </Button>
        </div>
      </header>

      {/* Center Hero Content */}
      <main className="relative z-10 max-w-4xl mx-auto px-6 text-center my-auto py-4">
        {/* Top Tag Pill */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-medium mb-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
          <span>Self-Service Knowledge Chatbots for Teams</span>
        </div>

        {/* Title */}
        <h1 className="text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-white leading-[1.15] mb-5">
          Turn Company Documents into{" "}
          <span className="bg-gradient-to-r from-indigo-400 via-sky-300 to-indigo-200 bg-clip-text text-transparent">
            Grounded AI Assistants
          </span>
        </h1>

        {/* Subtitle */}
        <p className="text-sm sm:text-base md:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed mb-8">
          Build dedicated chatbots from PDFs, Word documents, text files, and
          approved website sources without writing code. Get accurate, citation-backed answers strictly verified against your internal documentation.
        </p>

        {/* Primary CTA */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 mb-10">
          <Button
            onClick={onOpenWorkspace}
            size="lg"
            className="w-full sm:w-auto px-8 py-3 text-base font-semibold shadow-xl shadow-indigo-600/25 bg-indigo-600 hover:bg-indigo-500"
          >
            Launch Workspace
            <ArrowRight className="w-4 h-4 ml-1.5" />
          </Button>
        </div>

        {/* Workflow Overview (Create Assistant -> Add Knowledge -> Ask Questions) */}
        <div className="pt-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Core 3-Step Workflow
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto">
            <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.07] text-left">
              <div className="w-7 h-7 rounded-lg bg-indigo-500/20 text-indigo-300 flex items-center justify-center text-xs font-semibold shrink-0">
                1
              </div>
              <div>
                <div className="text-xs font-medium text-white flex items-center gap-1.5">
                  <Bot className="w-3.5 h-3.5 text-indigo-400" />
                  Create Assistant
                </div>
                <div className="text-[11px] text-slate-400">
                  Name & intended use
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.07] text-left">
              <div className="w-7 h-7 rounded-lg bg-sky-500/20 text-sky-300 flex items-center justify-center text-xs font-semibold shrink-0">
                2
              </div>
              <div>
                <div className="text-xs font-medium text-white flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-sky-400" />
                  Add Knowledge
                </div>
                <div className="text-[11px] text-slate-400">
                  PDF, DOCX, TXT or URLs
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.07] text-left">
              <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center text-xs font-semibold shrink-0">
                3
              </div>
              <div>
                <div className="text-xs font-medium text-white flex items-center gap-1.5">
                  <MessageSquareText className="w-3.5 h-3.5 text-emerald-400" />
                  Ask Questions
                </div>
                <div className="text-[11px] text-slate-400">
                  Citations & citations view
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer Info Strip */}
      <footer className="relative z-10 w-full px-6 py-4 border-t border-white/[0.06] text-center text-[11px] text-slate-400 flex flex-wrap items-center justify-center gap-4 sm:gap-8">
        <span className="flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Real RAG Pipeline
        </span>
        <span className="flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-indigo-400" /> Local & IndexedDB Persistence
        </span>
        <span className="flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-sky-400" /> Strict Assistant Data Isolation
        </span>
      </footer>
    </div>
  );
}
