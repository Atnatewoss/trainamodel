"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  House,
  Database,
  Train,
  Package,
  Gear,
  ArrowUpRight,
  PuzzlePiece,
} from "@phosphor-icons/react";

const nav = [
  { href: "/", label: "Overview", icon: House },
  { href: "/datasets", label: "Datasets", icon: Database },
  { href: "/training", label: "Training", icon: Train },
  { href: "/models", label: "Models", icon: Package },
  { href: "/integrations", label: "Integrations", icon: PuzzlePiece },
  { href: "/settings", label: "Settings", icon: Gear },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:border-r border-border bg-surface h-screen sticky top-0">
      <div className="flex items-center gap-2.5 px-5 h-16 border-b border-border">
        <div className="w-7 h-7 rounded-lg bg-accent flex items-center justify-center">
          <span className="text-white font-semibold text-sm">T</span>
        </div>
        <span className="font-semibold text-foreground tracking-tight">
          TAM Studio
        </span>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1">
        {nav.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                active
                  ? "bg-accent/10 text-accent"
                  : "text-muted hover:text-foreground hover:bg-surface-raised"
              }`}
            >
              <Icon
                weight={active ? "fill" : "regular"}
                className="w-[18px] h-[18px]"
              />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="px-3 pb-4">
        <a
          href="https://github.com/anomalyco/trainamodel"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-muted hover:text-foreground hover:bg-surface-raised transition-colors"
        >
          <ArrowUpRight className="w-3.5 h-3.5" />
          GitHub
        </a>
      </div>
    </aside>
  );
}
