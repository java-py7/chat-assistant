"use client";

import React from "react";
import { motion } from "framer-motion";
import { ArrowRight, Sun, Moon, Sparkles, Shield, Cpu, Layers } from "lucide-react";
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
    <div className="relative w-full min-h-screen lg:h-screen lg:max-h-screen overflow-y-auto lg:overflow-hidden flex flex-col justify-between bg-black text-white">
      {/* 1. Fixed Abstract Background Image with Smooth Floating Motion */}
      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
        <motion.img
          src="/assets/landing-bg.png"
          alt="Abstract Black Knowledge Background"
          className="w-full h-full object-cover filter contrast-110 brightness-95"
          animate={{
            scale: [1.02, 1.06, 1.02],
            x: ["0%", "-0.8%", "0%"],
            y: ["0%", "-0.6%", "0%"],
          }}
          transition={{
            duration: 24,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
        {/* Soft Vignette Overlay for Crisp Readability */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/30 to-black/80 dark:from-black/60 dark:via-black/40 dark:to-black/90 pointer-events-none" />
      </div>

      {/* Top Header */}
      <motion.header
        initial={{ opacity: 0, y: -15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="relative z-10 w-full px-4 sm:px-8 lg:px-12 py-4 sm:py-5 flex items-center justify-between shrink-0"
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 flex items-center justify-center p-0.5 shadow-md bg-white/10 dark:bg-white/10 backdrop-blur-xs">
            <img
              src="/assets/logo.png"
              alt="ChatAssistant Logo"
              className="w-full h-full object-contain filter invert-0"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold tracking-tight text-white drop-shadow-sm">
              ChatAssistant
            </span>
            <span className="hidden sm:inline-block text-[10px] font-mono uppercase px-2 py-0.5 bg-white/15 text-neutral-200">
              Enterprise RAG
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-4">
          <button
            onClick={onToggleTheme}
            className="p-2 rounded-none bg-white/10 hover:bg-white/20 text-neutral-300 hover:text-white transition-colors"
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
            className="bg-white text-black hover:bg-neutral-200 shadow-lg font-medium text-xs sm:text-sm px-4"
          >
            Open Workspace
          </Button>
        </div>
      </motion.header>

      {/* Main Hero Container */}
      <main className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 text-center my-auto py-8 sm:py-10 lg:py-4 flex-1 flex flex-col justify-center shrink-0">
        {/* Animated Badge */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="inline-flex items-center gap-2 px-3 py-1 bg-white/10 text-neutral-200 text-xs font-mono mb-5 shadow-xs mx-auto"
        >
          <Sparkles className="w-3.5 h-3.5 text-neutral-300" />
          <span>Grounded Company Intelligence & Assistant Studio</span>
        </motion.div>

        {/* Primary Headline */}
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-medium tracking-tight text-white leading-[1.12] lg:leading-[1.08] mb-4 sm:mb-5 drop-shadow-md"
        >
          Company knowledge,{" "}
          <span className="text-neutral-300 italic font-serif">
            answered with certainty.
          </span>
        </motion.h1>

        {/* Subtitle */}
        <motion.p
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="text-xs sm:text-base md:text-lg text-neutral-300 max-w-2xl mx-auto leading-relaxed mb-6 sm:mb-8 font-normal drop-shadow-sm px-2"
        >
          Build dedicated AI assistants grounded in company documents, PDFs, DOCX files, and approved web sources. Zero hallucinations, verifiable source citations, and local runtime support.
        </motion.p>

        {/* Primary CTA */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, delay: 0.4 }}
          className="flex flex-col items-center justify-center gap-3 mb-8 sm:mb-10"
        >
          <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
            <Button
              onClick={onOpenWorkspace}
              size="lg"
              className="px-9 py-4 text-sm sm:text-base font-medium bg-white text-black hover:bg-neutral-200 shadow-[0_10px_35px_rgba(255,255,255,0.2)]"
            >
              Launch Workspace
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </motion.div>
          <span className="text-[11px] font-mono text-neutral-400 px-4 text-center">
            Local & IndexedDB Persistence · Dynamic API & Ollama Discovery · No External Database
          </span>
        </motion.div>

        {/* Refined 3-Step Workflow Cards */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.5 }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-3xl mx-auto text-left mb-6 lg:mb-0 w-full"
        >
          <div className="p-3.5 bg-black/40 hover:bg-black/60 transition-colors shadow-sm backdrop-blur-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-mono text-white font-bold bg-white/20 px-1.5 py-0.5">
                01
              </span>
              <Cpu className="w-3.5 h-3.5 text-neutral-400" />
            </div>
            <div className="text-xs font-semibold text-white mb-0.5">
              Create Assistant
            </div>
            <div className="text-[11px] text-neutral-400 leading-snug">
              Set role, persona, and dynamically connect Gemini, OpenAI, or local Ollama.
            </div>
          </div>

          <div className="p-3.5 bg-black/40 hover:bg-black/60 transition-colors shadow-sm backdrop-blur-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-mono text-white font-bold bg-white/20 px-1.5 py-0.5">
                02
              </span>
              <Layers className="w-3.5 h-3.5 text-neutral-400" />
            </div>
            <div className="text-xs font-semibold text-white mb-0.5">
              Ingest & Index
            </div>
            <div className="text-[11px] text-neutral-400 leading-snug">
              Extract PDF, DOCX, TXT & verified URLs with automatic vector chunking.
            </div>
          </div>

          <div className="p-3.5 bg-black/40 hover:bg-black/60 transition-colors shadow-sm backdrop-blur-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-mono text-white font-bold bg-white/20 px-1.5 py-0.5">
                03
              </span>
              <Shield className="w-3.5 h-3.5 text-neutral-400" />
            </div>
            <div className="text-xs font-semibold text-white mb-0.5">
              Grounded Chat
            </div>
            <div className="text-[11px] text-neutral-400 leading-snug">
              Verifiable citations with strict missing-context guardrails and audit logs.
            </div>
          </div>
        </motion.div>
      </main>

      {/* Footer Info Strip */}
      <motion.footer
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.6 }}
        className="relative z-10 w-full px-4 sm:px-8 lg:px-12 py-6 lg:py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-400 font-mono drop-shadow-xs shrink-0"
      >
        <span>ChatAssistant Enterprise Knowledge Builder</span>
        <div className="flex items-center gap-4">
          <span>Ollama & Hosted APIs</span>
          <span>•</span>
          <span>Strict Assistant Isolation</span>
        </div>
      </motion.footer>
    </div>
  );
}
