"use client";

import { useState } from "react";
import { Check, Copy } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";
import { formatTask } from "@/lib/model";

export function PageHeader({
  kicker = "Workspace",
  title,
  description,
  actions,
}: {
  kicker?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <p className="text-label-12 text-muted">{kicker}</p>
        <h1 className="mt-1.5 text-heading-24 text-foreground">{title}</h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-copy-13 text-muted">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}

export function StatStrip({
  items,
}: {
  items: Array<{ label: string; value: React.ReactNode; detail?: string }>;
}) {
  return (
    <div className="panel grid grid-cols-2 overflow-hidden sm:grid-cols-4">
      {items.map((item, index) => (
        <div
          key={item.label}
          className={cn(
            "min-w-0 px-4 py-3.5",
            index > 0 && "border-l border-border",
            index === 2 && "max-sm:border-l-0 max-sm:border-t",
            index === 3 && "max-sm:border-t",
          )}
        >
          <p className="text-label-12 text-muted">{item.label}</p>
          <p className="mt-1 truncate font-mono text-heading-20 text-foreground">
            {item.value}
          </p>
          {item.detail ? (
            <p className="mt-0.5 truncate text-label-12-mono text-subtle">
              {item.detail}
            </p>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function TaskBadge({
  task,
  className,
}: {
  task: string | null | undefined;
  className?: string;
}) {
  if (!task) return null;
  return (
    <span className={cn("chip chip-accent", className)}>{formatTask(task)}</span>
  );
}

export function CopyButton({
  text,
  label = "Copy",
  className,
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const showLabel = label !== "";

  function copy() {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <button
      type="button"
      onClick={copy}
      className={cn("btn btn-secondary btn-sm", className)}
      aria-label={label || "Copy"}
    >
      {copied ? (
        <Check weight="bold" className="size-3.5 text-success" />
      ) : (
        <Copy className="size-3.5" />
      )}
      {showLabel ? (copied ? "Copied" : label) : null}
    </button>
  );
}

export function PlotImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="flex min-h-40 items-center justify-center rounded-md border border-border bg-surface-raised px-4 text-center text-copy-13 text-muted">
        Could not load this plot.
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn(
        "w-full rounded-md border border-border bg-background object-contain",
        className,
      )}
    />
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon ? (
        <div className="mb-3 flex size-10 items-center justify-center rounded-lg border border-border bg-surface-raised text-muted">
          {icon}
        </div>
      ) : null}
      <p className="text-label-14 text-foreground">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-copy-13 text-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="page space-y-6">
      <div className="space-y-2">
        <div className="skeleton h-3 w-20" />
        <div className="skeleton h-7 w-48" />
        <div className="skeleton h-4 w-80 max-w-full" />
      </div>
      <div className="skeleton h-[74px] w-full" />
      <div className="skeleton h-80 w-full" />
    </div>
  );
}
