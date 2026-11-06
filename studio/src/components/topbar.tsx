"use client";

import { usePathname } from "next/navigation";
import { ChatCircleDots, List, MagnifyingGlass } from "@phosphor-icons/react";
import { navItems, secondaryNav } from "@/lib/nav";
import { ThemeToggle } from "./theme-toggle";

function currentLabel(pathname: string) {
  const exact = [...navItems, ...secondaryNav].find((item) =>
    item.href === "/" ? pathname === "/" : pathname === item.href,
  );
  if (exact) return exact.label;
  const section = [...navItems, ...secondaryNav].find(
    (item) => item.href !== "/" && pathname.startsWith(item.href),
  );
  if (section) {
    return pathname.split("/").filter(Boolean).length > 1
      ? `${section.label} detail`
      : section.label;
  }
  return "Overview";
}

export function Topbar({
  onMenu,
  onCommand,
  onAssistant,
  assistantOpen,
}: {
  onMenu: () => void;
  onCommand: () => void;
  onAssistant: () => void;
  assistantOpen: boolean;
}) {
  const pathname = usePathname();
  const label = currentLabel(pathname);

  return (
    <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur-md lg:px-5">
      <button
        type="button"
        onClick={onMenu}
        className="icon-btn lg:hidden"
        aria-label="Open navigation"
      >
        <List className="size-4" />
      </button>

      <div className="flex min-w-0 items-center gap-2">
        <span className="hidden text-label-13 text-subtle lg:inline">tam</span>
        <span className="hidden text-subtle lg:inline">/</span>
        <span className="truncate text-label-13 text-muted">{label}</span>
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <span className="hidden items-center gap-1.5 rounded-md border border-border bg-surface px-2 py-1 text-label-12-mono text-muted sm:flex">
          <span className="size-1.5 rounded-full bg-success" />
          local
        </span>

        <button
          type="button"
          onClick={onCommand}
          className="flex h-[30px] items-center gap-2 rounded-md border border-border bg-surface px-2 text-label-13 text-muted transition-colors hover:border-border-strong hover:text-foreground"
          aria-label="Open command menu"
        >
          <MagnifyingGlass className="size-3.5" />
          <span className="hidden sm:inline">Search</span>
          <span className="kbd hidden sm:inline-flex">K</span>
        </button>

        <button type="button" onClick={onAssistant} className="icon-btn" aria-label={assistantOpen ? "Close Studio assistant" : "Open Studio assistant"} aria-pressed={assistantOpen}>
          <ChatCircleDots className="size-4" />
        </button>

        <ThemeToggle />

        <a
          href="https://github.com/anomalyco/trainamodel"
          target="_blank"
          rel="noopener noreferrer"
          className="icon-btn hidden sm:inline-flex"
          aria-label="Open GitHub repository"
        >
          <svg
            viewBox="0 0 24 24"
            fill="currentColor"
            className="size-4"
            aria-hidden="true"
          >
            <path d="M12 .7a11.3 11.3 0 0 0-3.6 22c.6.1.8-.2.8-.5v-2c-3.2.7-3.9-1.4-3.9-1.4-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.1.1 1.7 1.2 1.7 1.2 1 1.7 2.7 1.2 3.3.9.1-.7.4-1.2.7-1.5-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0c2.2-1.5 3.2-1.2 3.2-1.2.6 1.6.2 2.8.1 3.1.8.8 1.2 1.8 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.3c0 .3.2.6.8.5A11.3 11.3 0 0 0 12 .7Z" />
          </svg>
        </a>
      </div>
    </header>
  );
}
