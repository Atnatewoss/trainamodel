"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Database,
  Train,
  Package,
  ArrowUpRight,
  CheckCircle,
  Spinner,
  Play,
  Table,
  Hash,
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

export default function OverviewPage() {
  const [samples, setSamples] = useState<DatasetInfo[]>([]);
  const [loaded, setLoaded] = useState<DatasetInfo[]>([]);
  const [loadingDataset, setLoadingDataset] = useState<string | null>(null);

  useEffect(() => {
    import("@/lib/api").then(({ datasets }) =>
      datasets.list().then((data: any) => {
        setSamples(data.datasets || []);
        setLoaded(data.datasets || []);
      })
    ).catch(() => {});
  }, []);

  const totalDatasets = samples.length + loaded.length;

  function handleLoadDataset(dataset: DatasetInfo) {
    setLoadingDataset(dataset.id);
    setTimeout(() => {
      setLoaded((prev) => [...prev, { ...dataset, type: "loaded" as const }]);
      setSamples((prev) => prev.filter((s) => s.id !== dataset.id));
      setLoadingDataset(null);
    }, 1000);
  }

  return (
    <div className="p-4 lg:p-5 max-w-6xl space-y-5">
      <header>
        <h1 className="text-lg font-semibold tracking-tight">Overview</h1>
        <p className="text-muted text-sm mt-1">
          Your ML training dashboard.
        </p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-lg border border-border bg-surface p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted">Datasets</span>
            <div className="w-8 h-8 rounded-lg bg-accent/10 flex items-center justify-center">
              <Database weight="fill" className="w-4 h-4 text-accent" />
            </div>
          </div>
          <p className="text-3xl font-semibold mt-3 tracking-tight">
            {totalDatasets}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted">Models</span>
            <div className="w-8 h-8 rounded-lg bg-warning/10 flex items-center justify-center">
              <Package weight="fill" className="w-4 h-4 text-warning" />
            </div>
          </div>
          <p className="text-3xl font-semibold mt-3 tracking-tight">
            <Link href="/models" className="hover:text-accent transition-colors">
              View all
            </Link>
          </p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted">Quick Actions</span>
            <div className="w-8 h-8 rounded-lg bg-success/10 flex items-center justify-center">
              <Train weight="fill" className="w-4 h-4 text-success" />
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <Link
              href="/training"
              className="text-xs font-medium text-accent hover:underline"
            >
              Train model
            </Link>
            <span className="text-muted">·</span>
            <Link
              href="/datasets"
              className="text-xs font-medium text-accent hover:underline"
            >
              Add data
            </Link>
          </div>
        </div>
      </div>

      {samples.length > 0 && (
        <section className="rounded-lg border border-border bg-surface">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <div>
              <h2 className="text-sm font-medium">Try a Sample Dataset</h2>
              <p className="text-xs text-muted mt-0.5">
                Click to load instantly. No setup required.
              </p>
            </div>
            <Link
              href="/datasets"
              className="text-xs text-muted hover:text-foreground transition-colors"
            >
              View all datasets
            </Link>
          </div>
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {samples.slice(0, 6).map((ds) => (
              <button
                key={ds.id}
                onClick={() => handleLoadDataset(ds)}
                disabled={loadingDataset === ds.id}
                className={`text-left p-4 rounded-lg border transition-all ${
                  loadingDataset === ds.id
                    ? "border-accent bg-accent/5 cursor-wait"
                    : "border-border hover:border-accent/40 hover:bg-accent/5"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-medium capitalize truncate">
                      {ds.name}
                    </h3>
                    <p className="text-xs text-muted mt-1 font-mono truncate">
                      {ds.filename}
                    </p>
                  </div>
                  {loadingDataset === ds.id ? (
                    <Spinner className="w-4 h-4 text-accent animate-spin shrink-0" />
                  ) : (
                    <Play weight="fill" className="w-4 h-4 text-accent opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                  )}
                </div>
                <div className="flex items-center gap-3 mt-3 text-xs text-muted">
                  <span className="flex items-center gap-1">
                    <Table className="w-3 h-3" />
                    {ds.rows?.toLocaleString() ?? "?"} rows
                  </span>
                  {ds.task && (
                    <span className="flex items-center gap-1">
                      <Hash className="w-3 h-3" />
                      {ds.task}
                    </span>
                  )}
                  <span>{ds.size}</span>
                </div>
              </button>
            ))}
          </div>
          {samples.length > 6 && (
            <div className="px-4 pb-4">
              <Link
                href="/datasets"
                className="text-xs text-accent hover:underline"
              >
                +{samples.length - 6} more sample datasets
              </Link>
            </div>
          )}
        </section>
      )}

      {loaded.length > 0 && (
        <section className="rounded-lg border border-border bg-surface">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <h2 className="text-sm font-medium">Loaded Datasets</h2>
            <Link
              href="/datasets"
              className="text-xs text-muted hover:text-foreground transition-colors"
            >
              Manage
            </Link>
          </div>
          <div className="divide-y divide-border">
            {loaded.slice(0, 5).map((ds) => (
              <Link
                key={ds.id}
                href={`/datasets/${ds.id}`}
                className="flex items-center gap-3 px-5 py-3 hover:bg-surface-raised transition-colors"
              >
                <CheckCircle weight="fill" className="w-4 h-4 text-success shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium capitalize truncate">{ds.name}</p>
                  <p className="text-xs text-muted font-mono truncate">{ds.filename}</p>
                </div>
                <span className="text-xs text-muted shrink-0">
                  {ds.rows?.toLocaleString() ?? "?"} rows
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-lg border border-border bg-surface p-5">
        <h2 className="text-sm font-medium mb-4">Quick Start</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Link
            href="/datasets"
            className="group flex items-center gap-3 p-4 rounded-lg border border-border hover:border-accent/40 hover:bg-accent/5 transition-colors"
          >
            <Database className="w-5 h-5 text-accent" />
            <div className="flex-1">
              <p className="text-sm font-medium">Add Dataset</p>
              <p className="text-xs text-muted mt-0.5">
                Upload, URL, or Kaggle
              </p>
            </div>
            <ArrowUpRight className="w-4 h-4 text-muted opacity-0 group-hover:opacity-100 transition-opacity" />
          </Link>
          <Link
            href="/training"
            className="group flex items-center gap-3 p-4 rounded-lg border border-border hover:border-accent/40 hover:bg-accent/5 transition-colors"
          >
            <Train className="w-5 h-5 text-success" />
            <div className="flex-1">
              <p className="text-sm font-medium">Train Model</p>
              <p className="text-xs text-muted mt-0.5">
                Auto-detect task type
              </p>
            </div>
            <ArrowUpRight className="w-4 h-4 text-muted opacity-0 group-hover:opacity-100 transition-opacity" />
          </Link>
          <Link
            href="/models"
            className="group flex items-center gap-3 p-4 rounded-lg border border-border hover:border-accent/40 hover:bg-accent/5 transition-colors"
          >
            <Package className="w-5 h-5 text-warning" />
            <div className="flex-1">
              <p className="text-sm font-medium">Get Client</p>
              <p className="text-xs text-muted mt-0.5">
                Python + TypeScript
              </p>
            </div>
            <ArrowUpRight className="w-4 h-4 text-muted opacity-0 group-hover:opacity-100 transition-opacity" />
          </Link>
        </div>
      </section>
    </div>
  );
}
