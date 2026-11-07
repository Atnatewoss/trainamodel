"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { CommandPalette } from "./command-palette";
import { StudioAssistant } from "./studio-assistant";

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
    function onOpenAssistant() {
      setAssistantOpen(true);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("tam:open-assistant", onOpenAssistant);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("tam:open-assistant", onOpenAssistant);
    };
  }, []);

  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar
        open={navOpen}
        onClose={() => setNavOpen(false)}
        onCommand={() => setCommandOpen(true)}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Topbar
          onMenu={() => setNavOpen(true)}
          onCommand={() => setCommandOpen(true)}
          onAssistant={() => setAssistantOpen((open) => !open)}
          assistantOpen={assistantOpen}
        />
        <div className="flex min-h-0 flex-1">
          <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">{children}</main>
          {assistantOpen ? (
            <aside className="hidden min-h-0 w-[460px] min-w-[460px] max-w-[460px] shrink-0 overflow-hidden border-l border-border bg-background lg:flex lg:flex-col" aria-label="Studio assistant">
              <div className="flex min-h-0 flex-1 p-3"><StudioAssistant variant="panel" /></div>
            </aside>
          ) : null}
        </div>
      </div>
      <CommandPalette
        key={commandOpen ? "open" : "closed"}
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
      />
      {assistantOpen ? (
        <aside className="fixed inset-x-0 bottom-0 top-12 z-50 flex flex-col border-t border-border bg-background shadow-[var(--shadow-overlay)] lg:hidden" aria-label="Studio assistant">
          <div className="flex min-h-0 flex-1 p-3"><StudioAssistant variant="panel" /></div>
        </aside>
      ) : null}
      {assistantOpen ? <button type="button" className="fixed inset-x-0 bottom-0 top-12 z-40 bg-black/20 backdrop-blur-[1px] lg:hidden" aria-label="Close Studio assistant" onClick={() => setAssistantOpen(false)} /> : null}
    </div>
  );
}
