"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { CommandPalette } from "./command-palette";
import { StudioAssistant } from "./studio-assistant";
import { ChatCircleDots, X } from "@phosphor-icons/react";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [navOpen, setNavOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = navOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [navOpen]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((current) => !current);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="flex min-h-dvh">
      <Sidebar
        open={navOpen}
        onClose={() => setNavOpen(false)}
        onCommand={() => setCommandOpen(true)}
      />
      <div className={`flex min-w-0 flex-1 flex-col transition-[margin] duration-200 lg:mr-0 ${assistantOpen ? "lg:mr-[460px]" : ""}`}>
        <Topbar onMenu={() => setNavOpen(true)} onCommand={() => setCommandOpen(true)} onAssistant={() => setAssistantOpen(true)} />
        <main className="min-w-0 flex-1">{children}</main>
      </div>
      <CommandPalette
        key={commandOpen ? "open" : "closed"}
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
      />
      <aside className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-[460px] flex-col border-l border-border bg-background shadow-[var(--shadow-overlay)] transition-transform duration-200 lg:z-20 lg:shadow-none ${assistantOpen ? "translate-x-0" : "translate-x-full"}`} aria-label="Studio assistant" aria-hidden={!assistantOpen}>
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4"><div className="flex items-center gap-2 text-label-13"><ChatCircleDots className="size-4 text-accent" />Assistant</div><button type="button" onClick={() => setAssistantOpen(false)} className="icon-btn" aria-label="Close Studio assistant"><X className="size-4" /></button></div>
        <div className="min-h-0 flex-1 p-3"><StudioAssistant variant="panel" /></div>
      </aside>
      {assistantOpen ? <button type="button" className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[1px] lg:hidden" aria-label="Close Studio assistant" onClick={() => setAssistantOpen(false)} /> : null}
    </div>
  );
}
