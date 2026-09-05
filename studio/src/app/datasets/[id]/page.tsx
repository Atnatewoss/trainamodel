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

interface DatasetInfo {
  id: string;
  name: string;
  filename: string;
  rows: number | null;
  type: "sample" | "loaded";
  task: string | null;
  size: string;
  columns: string[];
}

export default function DatasetDetailsPage() {
  const params = useParams();
  const id = params.id as string;
  const [dataset, setDataset] = useState<DatasetInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/datasets")
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const all = [...(data.loaded || []), ...(data.samples || [])];
        const found = all.find((d: DatasetInfo) => d.id === id);
        if (found) setDataset(found);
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
      <div className="p-4 lg:p-5 max-w-5xl space-y-5 flex items-center justify-center">
        <Spinner className="w-5 h-5 text-accent animate-spin" />
        <span className="text-sm text-muted">Loading dataset...</span>
      </div>
    );
  }

  if (!dataset) {
    return (
      <div className="p-4 lg:p-5 max-w-5xl space-y-5 text-center">
        <Database className="w-10 h-10 text-muted mx-auto mb-3" />
        <h1 className="text-lg font-medium">Dataset Not Found</h1>
        <p className="text-sm text-muted">
          The dataset &quot;{id}&quot; could not be found.
        </p>
        <Link
          href="/datasets"
          className="inline-flex items-center text-sm text-accent hover:underline mt-4"
        >
          <ArrowLeft className="w-4 h-4 mr-1.5" /> Back to Datasets
        </Link>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-5 max-w-5xl space-y-5">
      <Link
        href="/datasets"
        className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to datasets
      </Link>

      <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight capitalize">
            {dataset.name}
          </h1>
          <p className="text-muted text-sm mt-1 font-mono">{dataset.id}</p>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/training?dataset=${dataset.id}`}
            className="flex items-center gap-2 px-3 py-1.5 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent-hover transition-colors shadow-sm"
          >
            <Train weight="fill" className="w-4 h-4" />
            Train Model
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-4">
          <section className="rounded-lg border border-border bg-surface p-4 space-y-3">
            <h2 className="text-sm font-medium">Dataset Details</h2>
            <div className="space-y-2">
              <div className="flex justify-between items-center text-sm">
                <span className="text-muted">Filename</span>
                <span className="font-mono text-xs">{dataset.filename}</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-muted">Status</span>
                {dataset.type === "loaded" ? (
                  <span className="flex items-center gap-1 text-[11px] text-success bg-success/10 px-2 py-0.5 rounded-sm border border-success/20">
                    <CheckCircle weight="fill" className="w-3 h-3" />
                    Loaded
                  </span>
                ) : (
                  <span className="text-[11px] text-muted bg-surface-raised px-2 py-0.5 rounded-sm border border-border">
                    Sample
                  </span>
                )}
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-muted">Size</span>
                <span className="font-mono text-xs">{dataset.size}</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-muted">Rows</span>
                <span className="font-mono text-xs">
                  {dataset.rows?.toLocaleString() ?? "Unknown"}
                </span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-muted">Columns count</span>
                <span className="font-mono text-xs">{dataset.columns.length}</span>
              </div>
              {dataset.task && (
                <div className="flex justify-between items-center text-sm">
                  <span className="text-muted">Suggested Task</span>
                  <span className="capitalize text-xs flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5 text-accent" />
                    {dataset.task}
                  </span>
                </div>
              )}
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <section className="rounded-lg border border-border bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">Columns</h2>
              <span className="text-xs text-muted">{dataset.columns.length} features</span>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-64 overflow-y-auto pr-2">
              {dataset.columns.map((col) => (
                <span
                  key={col}
                  className="text-[11px] font-mono text-muted bg-surface-raised px-2 py-1 rounded"
                >
                  {col}
                </span>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
