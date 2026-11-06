"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  Cube,
  MagnifyingGlass,
  Sun,
} from "@phosphor-icons/react";
import { navItems, secondaryNav } from "@/lib/nav";
import { cn } from "@/lib/cn";

interface CommandItem {
  id: string;
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  href?: string;
}

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);

  const commands: CommandItem[] = [
    ...navItems.map((item) => ({
      id: item.href,
      label: `Go to ${item.label}`,
      hint: item.href,
      icon: item.icon,
      href: item.href,
    })),
    ...secondaryNav.map((item) => ({
      id: item.href,
      label: `Go to ${item.label}`,
      hint: item.href,
      icon: item.icon,
      href: item.href,
    })),
    {
      id: "add-dataset",
      label: "Add a dataset",
      hint: "Upload, URL, Kaggle",
      icon: Cube,
      href: "/datasets",
    },
    {
      id: "train",
      label: "Start a training run",
      hint: "Configure and train",
      icon: Cube,
      href: "/training",
    },
    {
      id: "github",
      label: "Open GitHub repository",
      hint: "anomalyco/trainamodel",
      icon: ArrowUpRight,
    },
  ];

  const filtered = commands.filter((command) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return `${command.label} ${command.hint || ""}`.toLowerCase().includes(q);
  });

  if (!open) return null;

  function run(command: CommandItem) {
    if (command.id === "github") {
      window.open(
        "https://github.com/anomalyco/trainamodel",
        "_blank",
        "noopener,noreferrer",
      );
    } else if (command.href) {
      router.push(command.href);
    }
    onClose();
  }

  function toggleTheme() {
    const current = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("tam-theme", next);
    window.dispatchEvent(new Event("tam-theme-change"));
    onClose();
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      onClose();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setIndex((current) => (filtered.length ? (current + 1) % filtered.length : 0));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setIndex((current) =>
        filtered.length ? (current - 1 + filtered.length) % filtered.length : 0,
      );
      return;
    }
    if (event.key === "Enter" && filtered[index]) {
      event.preventDefault();
      run(filtered[index]);
    }
  }

  return (
    <div
      className="dialog-overlay fixed inset-0 z-[80] flex items-start justify-center bg-black/55 px-4 pt-[14vh] backdrop-blur-[2px]"
      onMouseDown={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command menu"
        className="dialog-content w-full max-w-lg overflow-hidden rounded-lg border border-border bg-surface-overlay shadow-[var(--shadow-overlay)]"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-border px-3.5">
          <MagnifyingGlass className="size-4 shrink-0 text-muted" />
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setIndex(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search commands and pages..."
            autoFocus
            className="h-11 min-w-0 flex-1 bg-transparent text-label-14 text-foreground outline-none placeholder:text-subtle"
          />
          <button type="button" onClick={onClose} className="kbd" aria-label="Close command menu">
            Esc
          </button>
        </div>

        <div className="max-h-[320px] overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-copy-13 text-muted">
              No commands found.
            </p>
          ) : (
            filtered.map((command, commandIndex) => {
              const Icon = command.icon;
              return (
                <button
                  key={command.id}
                  type="button"
                  onMouseEnter={() => setIndex(commandIndex)}
                  onClick={() => run(command)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors",
                    commandIndex === index
                      ? "bg-surface-raised text-foreground"
                      : "text-muted hover:text-foreground",
                  )}
                >
                  <Icon className="size-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate text-label-13">
                    {command.label}
                  </span>
                  {command.hint ? (
                    <span className="shrink-0 text-label-12-mono text-subtle">
                      {command.hint}
                    </span>
                  ) : null}
                  <ArrowRight className="size-3.5 shrink-0 text-subtle" />
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center gap-3 border-t border-border px-3.5 py-2 text-label-12 text-subtle">
          <span className="flex items-center gap-1.5">
            <span className="kbd">Up</span>
            <span className="kbd">Down</span>
            navigate
          </span>
          <span className="flex items-center gap-1.5">
            <span className="kbd">Enter</span>
            open
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            className="ml-auto flex items-center gap-1.5 text-muted transition-colors hover:text-foreground"
          >
            <Sun className="size-3.5" />
            Toggle theme
          </button>
        </div>
      </div>
    </div>
  );
}
