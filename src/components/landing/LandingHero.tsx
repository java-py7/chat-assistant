import React from "react";
import { ArrowRight, Sun, Moon } from "lucide-react";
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
      {/* 1. Landing Page Background: Provided Black Abstract Image with Slow Subtle Float Animation */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <img
          src="/assets/landing-bg.png"
          alt="Abstract Black Knowledge Background"
          className="w-full h-full object-cover animate-subtle-float transform origin-center transition-transform"
        />
        {/* Subtle overlay so the new background is clearly visible while text remains sharp */}
        <div className="absolute inset-0 bg-black/30 dark:bg-black/35 backdrop-blur-[0.5px]" />
      </div>

      {/* Header */}
      <header className="relative z-10 w-full px-5 py-4 sm:px-12 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {/* 2. Provided Chatbot Logo Asset */}
          <div className="w-8 h-8 flex items-center justify-center p-0.5 shadow-md">
            <img
              src="/assets/logo.png"
              alt="ChatAssistant Logo"
              className="w-full h-full object-contain filter invert-0"
            />
          </div>
          <div className="text-sm font-semibold tracking-tight text-white drop-shadow-sm">
            ChatAssistant
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-4">
          {/* 3. Working Dark/Light Toggle */}
          <button
            onClick={onToggleTheme}
            className="p-2 rounded-none bg-black/40 hover:bg-black/70 text-neutral-300 hover:text-white transition-colors"
            title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            aria-label="Toggle theme"
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4 text-neutral-200" />
            ) : (
              <Moon className="w-4 h-4 text-neutral-200" />
            )}
          </button>

          <Button
            onClick={onOpenWorkspace}
            size="sm"
            className="bg-white text-black hover:bg-neutral-200 shadow-md font-medium text-xs sm:text-sm"
          >
            Open Workspace
          </Button>
        </div>
      </header>

      {/* Hero Content */}
      <main className="relative z-10 max-w-3xl mx-auto px-6 text-center my-auto py-6">
        <h1 className="text-3xl sm:text-5xl md:text-6xl font-medium tracking-tight text-white leading-[1.12] mb-5 drop-shadow-md">
          Company knowledge, answered instantly.
        </h1>

        <p className="text-sm sm:text-base md:text-lg text-neutral-300 max-w-xl mx-auto leading-relaxed mb-8 sm:mb-10 font-normal drop-shadow-sm">
          Build dedicated AI assistants grounded in company documents and verified web sources. Minimal, private, and verifiable.
        </p>

        <div className="flex items-center justify-center mb-10">
          <Button
            onClick={onOpenWorkspace}
            size="lg"
            className="px-8 py-3.5 text-sm sm:text-base font-medium bg-white text-black hover:bg-neutral-200 shadow-xl"
          >
            Launch Workspace
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </div>

        {/* Minimal 3-step workflow info */}
        <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-8 text-xs text-neutral-300 font-mono drop-shadow-sm">
          <div className="flex items-center gap-2">
            <span className="text-white font-bold bg-white/20 px-1.5 py-0.5">01</span>
            <span>Create Assistant</span>
          </div>
          <span className="text-neutral-400">→</span>
          <div className="flex items-center gap-2">
            <span className="text-white font-bold bg-white/20 px-1.5 py-0.5">02</span>
            <span>Add Knowledge</span>
          </div>
          <span className="text-neutral-400">→</span>
          <div className="flex items-center gap-2">
            <span className="text-white font-bold bg-white/20 px-1.5 py-0.5">03</span>
            <span>Ask & Cite</span>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 w-full px-6 py-4 text-center text-xs text-neutral-400 font-mono drop-shadow-xs">
        ChatAssistant · Local & IndexedDB Persistence · Strict Workspace Isolation
      </footer>
    </div>
  );
}
