import React from "react";
import { ArrowRight, Sun, Moon, Sparkles } from "lucide-react";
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
    <div className="relative w-full h-screen max-h-screen overflow-hidden flex flex-col justify-between bg-black text-white select-none">
      {/* Visible High-Quality Knowledge Background Image */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <img
          src="https://images.unsplash.com/photo-1639762681485-074b7f938ba0?auto=format&fit=crop&w=2400&q=85"
          alt="Connected Knowledge Network"
          className="w-full h-full object-cover opacity-35 dark:opacity-40 transition-opacity filter grayscale contrast-125"
        />
        {/* Soft contrast gradient overlay so text remains readable */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/85 via-black/70 to-black/95 dark:from-black/90 dark:via-black/80 dark:to-black" />
      </div>

      {/* Header */}
      <header className="relative z-10 w-full px-6 py-5 sm:px-12 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-white dark:bg-white text-black flex items-center justify-center font-bold text-sm tracking-tighter shadow-md">
            CA
          </div>
          <div className="text-sm font-semibold tracking-tight text-white">
            ChatAssistant
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button
            onClick={onToggleTheme}
            className="p-2 text-neutral-400 hover:text-white transition-colors"
            title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4 text-neutral-300" />
            ) : (
              <Moon className="w-4 h-4 text-neutral-300" />
            )}
          </button>

          <Button
            onClick={onOpenWorkspace}
            size="sm"
            className="bg-white text-black hover:bg-neutral-200 shadow-md font-medium"
          >
            Open Workspace
          </Button>
        </div>
      </header>

      {/* Hero Content */}
      <main className="relative z-10 max-w-3xl mx-auto px-6 text-center my-auto py-8">
        <h1 className="text-4xl sm:text-6xl md:text-7xl font-medium tracking-tight text-white leading-[1.08] mb-6">
          Company knowledge, answered instantly.
        </h1>

        <p className="text-base sm:text-lg text-neutral-400 max-w-xl mx-auto leading-relaxed mb-10 font-normal">
          Build dedicated AI assistants grounded in company documents and verified web sources. Minimal, private, and verifiable.
        </p>

        <div className="flex items-center justify-center mb-12">
          <Button
            onClick={onOpenWorkspace}
            size="lg"
            className="px-8 py-3.5 text-sm font-medium bg-white text-black hover:bg-neutral-200 shadow-xl"
          >
            Launch Workspace
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </div>

        {/* Minimal 3-step workflow info */}
        <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-10 text-xs text-neutral-400 font-mono">
          <div className="flex items-center gap-2">
            <span className="text-white font-bold">01</span>
            <span>Create Assistant</span>
          </div>
          <span className="text-neutral-600">→</span>
          <div className="flex items-center gap-2">
            <span className="text-white font-bold">02</span>
            <span>Add Knowledge</span>
          </div>
          <span className="text-neutral-600">→</span>
          <div className="flex items-center gap-2">
            <span className="text-white font-bold">03</span>
            <span>Ask & Cite</span>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 w-full px-6 py-5 text-center text-xs text-neutral-500 font-mono">
        ChatAssistant · Local & IndexedDB Persistence · Strict Workspace Isolation
      </footer>
    </div>
  );
}
