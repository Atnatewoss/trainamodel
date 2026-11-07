"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Database,
  Tag,
  Spinner,
  CheckCircle,
  Train,
} from "@phosphor-icons/react";
import { datasets as datasetsApi } from "@/lib/api";
import type { DatasetInfo } from "@/lib/types";

export default function DatasetDetailsPage() {
  const params = useParams();
  const id = params.id as string;
  const [dataset, setDataset] = useState<DatasetInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    datasetsApi
      .get(id)
      .then((data) => {
        if (!cancelled) setDataset(data);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 p-4 lg:p-5">
        <Spinner className="size-5 animate-spin text-accent" />
        <span className="text-sm text-muted">Loading dataset...</span>
      </div>
    );
  }

  if (!dataset) {
    return (
      <div className="space-y-3 p-4 text-center lg:p-5">
        <Database className="mx-auto mb-3 size-10 text-muted" />
        <h1 className="text-lg font-medium">Dataset Not Found</h1>
        <p className="text-sm text-muted">
          The dataset &quot;{id}&quot; could not be found.
        </p>
        <Link href="/datasets" className="btn btn-secondary btn-sm mt-2">
          <ArrowLeft className="size-4" />
          Back to Datasets
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5 p-4 lg:p-5 max-w-5xl">
      <Link
        href="/datasets"
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to datasets
      </Link>

      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <h1 className="text-xl font-semibold capitalize tracking-tight">{dataset.name}</h1>
          <p className="mt-1 font-mono text-sm text-muted">{dataset.id}</p>
        </div>
        <div className="flex gap-2">
          <Link href={`/training?dataset=${dataset.id}`} className="btn btn-primary btn-lg">
            <Train weight="fill" className="size-4" />
            Train Model
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="space-y-3 rounded-lg border border-border bg-surface p-4">
          <h2 className="text-sm font-medium">Dataset Details</h2>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted">Filename</span>
              <span className="font-mono text-xs">{dataset.filename || "—"}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted">Status</span>
              <span className="chip chip-success">
                <CheckCircle weight="fill" className="size-3" />
                Loaded
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted">Size</span>
              <span className="font-mono text-xs">{dataset.size || "Unknown"}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted">Rows</span>
              <span className="font-mono text-xs">
                {dataset.rows?.toLocaleString() ?? "Unknown"}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted">Columns count</span>
              <span className="font-mono text-xs">{dataset.columns.length}</span>
            </div>
            {dataset.task && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted">Suggested Task</span>
                <span className="flex items-center gap-1 text-xs capitalize">
                  <Tag className="size-3.5 text-accent" />
                  {dataset.task}
                </span>
              </div>
            )}
          </div>
        </section>

        <section className="space-y-3 rounded-lg border border-border bg-surface p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">Columns</h2>
            <span className="text-xs text-muted">{dataset.columns.length} features</span>
          </div>
          <div className="flex max-h-64 flex-wrap gap-1.5 overflow-y-auto pr-2">
            {dataset.columns.map((column) => (
              <span
                key={column}
                className="rounded border border-border bg-surface-raised px-2 py-1 font-mono text-[11px] text-muted"
              >
                {column}
              </span>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
