"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  Command,
  X,
} from "@phosphor-icons/react";
import { cn } from "@/lib/cn";
import { navItems, secondaryNav } from "@/lib/nav";
import { TamMark } from "./tam-mark";

type HealthState = "checking" | "online" | "offline";

export function Sidebar({
  open,
  onClose,
  onCommand,
}: {
  open: boolean;
  onClose: () => void;
  onCommand: () => void;
}) {
  const pathname = usePathname();
  const [health, setHealth] = useState<HealthState>("checking");

  useEffect(() => {
    let cancelled = false;

    async function check() {
      try {
        const { health: healthApi } = await import("@/lib/api");
        await healthApi.check();
        if (!cancelled) setHealth("online");
      } catch {
        if (!cancelled) setHealth("offline");
      }
    }

    check();
    const timer = setInterval(check, 30000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  function isActive(href: string) {
    return href === "/" ? pathname === "/" : pathname.startsWith(href);
  }

  const content = (
    <>
      <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-sidebar-border px-4">
        <div className="flex size-7 items-center justify-center rounded-md bg-foreground text-background">
          <TamMark className="h-4 w-[17px]" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-label-14 text-foreground">tam Studio</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="icon-btn lg:hidden"
          aria-label="Close navigation"
        >
          <X className="size-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-4">
        <p className="px-2 pb-2 text-label-12 text-subtle">Workspace</p>
        <div className="space-y-0.5">
          {navItems.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className={cn(
                  "flex h-8 items-center gap-2.5 rounded-md px-2 text-label-13 transition-colors",
                  active
                    ? "bg-sidebar-active text-foreground"
                    : "text-muted hover:bg-sidebar-hover hover:text-foreground",
                )}
              >
                <Icon
                  weight={active ? "fill" : "regular"}
                  className={cn("size-4", active ? "text-accent" : "text-muted")}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>

        <p className="px-2 pb-2 pt-6 text-label-12 text-subtle">Configure</p>
        <div className="space-y-0.5">
          {secondaryNav.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className={cn(
                  "flex h-8 items-center gap-2.5 rounded-md px-2 text-label-13 transition-colors",
                  active
                    ? "bg-sidebar-active text-foreground"
                    : "text-muted hover:bg-sidebar-hover hover:text-foreground",
                )}
              >
                <Icon
                  weight={active ? "fill" : "regular"}
                  className={cn("size-4", active ? "text-accent" : "text-muted")}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>

        <div className="mt-6 rounded-md border border-sidebar-border bg-sidebar-hover/50 p-2.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onCommand();
            }}
            className="flex w-full items-center gap-2 rounded-sm px-1 py-1 text-left text-label-13 text-muted transition-colors hover:text-foreground"
          >
            <Command className="size-4" />
            <span className="flex-1">Command menu</span>
            <span className="kbd">K</span>
          </button>
        </div>
      </nav>

      <div className="shrink-0 border-t border-sidebar-border p-2.5">
        <Link
          href="/settings"
          onClick={onClose}
          className="flex items-center gap-2 rounded-md px-2 py-2 transition-colors hover:bg-sidebar-hover"
        >
          <span
            className={cn(
              "size-1.5 rounded-full",
              health === "online" && "bg-success",
              health === "offline" && "bg-danger",
              health === "checking" && "bg-warning",
            )}
          />
          <span className="text-label-12-mono text-muted">
            {health === "online"
              ? "API online"
              : health === "offline"
                ? "API offline"
                : "Checking API"}
          </span>
        </Link>
        <a
          href="https://github.com/anomalyco/trainamodel"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 rounded-md px-2 py-2 text-label-13 text-muted transition-colors hover:bg-sidebar-hover hover:text-foreground"
        >
          <ArrowUpRight className="size-4" />
          <span className="flex-1">GitHub</span>
          <span className="text-label-12-mono text-subtle">v0.1.0</span>
        </a>
      </div>
    </>
  );

  return (
    <>
      {open ? (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={onClose}
          className="dialog-overlay fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px] lg:hidden"
        />
      ) : null}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[248px] flex-col border-r border-sidebar-border bg-sidebar transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:h-dvh lg:w-[236px] lg:shrink-0 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        {content}
      </aside>
    </>
  );
}
