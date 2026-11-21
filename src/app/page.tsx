"use client";

import React, { useState, useEffect } from "react";
import { LandingHero } from "@/components/landing/LandingHero";
import { WorkspaceLayout } from "@/components/workspace/WorkspaceLayout";
import { setActiveAssistantId } from "@/lib/storage";

export default function Home() {
  const [currentView, setCurrentView] = useState<"landing" | "workspace">("landing");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);

    // Read theme from localStorage or default to dark
    let initialTheme: "dark" | "light" = "dark";
    try {
      const stored = localStorage.getItem("chatassistant_theme");
      if (stored === "light" || stored === "dark") {
        initialTheme = stored;
      }
    } catch {}

    setTheme(initialTheme);
    if (initialTheme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }

    // Check if URL specifies an assistant
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const asstParam = params.get("assistant");
      if (asstParam) {
        setActiveAssistantId(asstParam);
        setCurrentView("workspace");
      }
    }
  }, []);

  const handleToggleTheme = () => {
    const nextTheme: "dark" | "light" = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);

    try {
      localStorage.setItem("chatassistant_theme", nextTheme);
    } catch {}

    if (nextTheme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  };

  if (!isMounted) {
    return <div className="h-screen w-screen bg-black" />;
  }

  return (
    <main className="min-h-screen w-full bg-white dark:bg-black text-black dark:text-white transition-colors duration-150">
      {currentView === "landing" ? (
        <LandingHero
          onOpenWorkspace={() => setCurrentView("workspace")}
          theme={theme}
          onToggleTheme={handleToggleTheme}
        />
      ) : (
        <WorkspaceLayout
          onReturnToLanding={() => setCurrentView("landing")}
          theme={theme}
          onToggleTheme={handleToggleTheme}
        />
      )}
    </main>
  );
}
