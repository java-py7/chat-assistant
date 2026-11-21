"use client";

import React, { useState, useEffect } from "react";
import { LandingHero } from "@/components/landing/LandingHero";
import { WorkspaceLayout } from "@/components/workspace/WorkspaceLayout";
import { getAppSettings, saveAppSettings, setActiveAssistantId } from "@/lib/storage";

export default function Home() {
  const [currentView, setCurrentView] = useState<"landing" | "workspace">("landing");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    const settings = getAppSettings();
    const savedTheme = settings.theme || "dark";
    setTheme(savedTheme);

    if (savedTheme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }

    // Check if URL specifies assistant or launch directly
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
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    saveAppSettings({ theme: nextTheme });

    if (nextTheme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  };

  if (!isMounted) {
    return <div className="h-screen w-screen bg-[#070A10]" />;
  }

  return (
    <main className="min-h-screen w-full">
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
