"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Package,
  Terminal,
  CheckCircle,
  Spinner,
  Table,
  Tag,
  Clock,
  Hash,
  Gear,
  Copy,
  MagnifyingGlass,
  Play,
  Trash,
} from "@phosphor-icons/react";
import { formatDate } from "@/lib/dates";
import { formatTask } from "@/lib/model";
import { useToast } from "@/components/toast/provider";

interface TrainedModel {
  id: string;
  name: string;
  task: string;
  modelClass: string;
  optimizer: string;
  epochs: number;
  createdAt: string;
  targetColumn: string;
  split: {
    total?: number;
    train?: number;
    val?: number;
    test?: number;
  };
  test: Record<string, number | string | null>;
  numFeatures: number;
  numClasses: number;
  sizeMb: number | null;
  numParams?: number | null;
  hasPlot: boolean;
  hasModel?: boolean;
  datasetId?: string;
  hfModelId?: string | null;
}

function formatParams(value?: number | null) {
  if (!value) return "—";
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toLocaleString();
}

function splitFractions(m: TrainedModel) {
  const train = m.split?.train ?? 0;
  const val = m.split?.val ?? 0;
  const test = m.split?.test ?? 0;
  const total = train + val + test;
  if (!total) return null;
  return {
    train: (train / total) * 100,
    val: (val / total) * 100,
    test: (test / total) * 100,
  };
}

function ModelCard({
  model,
  index,
  onDelete,
}: {
  model: TrainedModel;
  index: number;
  onDelete: (model: TrainedModel) => void;
}) {
  const router = useRouter();
  const fracs = splitFractions(model);
  const hasAcc = "accuracy" in model.test;
  const testMetric = hasAcc
    ? `${((model.test.accuracy as number) * 100).toFixed(1)}% acc`
    : "mse" in model.test
      ? model.test.mse !== null && model.test.mse !== undefined
        ? `${(model.test.mse as number).toFixed(2)} mse`
        : "—"
      : "—";
  const testLoss =
    typeof model.test.loss === "number" ? model.test.loss.toFixed(4) : "—";

  const [copied, setCopied] = useState(false);

  function copyPath(e: React.MouseEvent) {
    e.stopPropagation();
    navigator.clipboard?.writeText(model.id).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div 
      onClick={() => router.push(`/models/${model.id}`)}
      className="group h-full cursor-pointer overflow-hidden rounded-lg border border-border bg-surface transition-all hover:border-accent/50 hover:shadow-sm"
    >
      <div className="space-y-3 p-3.5">
        <div className="flex items-start justify-between">
          <div className="flex items-start gap-3">
            <span className="text-[11px] font-mono text-muted mt-0.5 w-4 shrink-0">{index + 1}.</span>
            <div>
              <h3 className="font-medium capitalize">{model.name}</h3>
              <p className="text-xs text-muted mt-0.5 font-mono">{model.id}</p>
            </div>
          </div>
          <span className="text-[11px] text-muted bg-surface-raised px-2 py-0.5 rounded-sm border border-border font-mono">
            {model.optimizer}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <span className="flex items-center gap-1 text-[11px] text-accent bg-accent/10 px-2 py-0.5 rounded-full">
            <Tag className="w-3 h-3" />
            {formatTask(model.task)}
          </span>
          <span className="flex items-center gap-1 text-[11px] text-muted bg-surface-raised px-2 py-0.5 rounded-full">
            <Table className="w-3 h-3" />
            {model.split?.total?.toLocaleString() ?? "?"} rows
          </span>
          {model.targetColumn && (
            <span className="flex items-center gap-1 text-[11px] text-muted bg-surface-raised px-2 py-0.5 rounded-full">
              <Hash className="w-3 h-3" />
              target: {model.targetColumn}
            </span>
          )}
          {model.hfModelId && (
            <span className="chip chip-accent">Hub snapshot</span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-2 rounded-lg bg-surface-raised">
            <p className="text-muted">Test loss</p>
            <p className="font-mono text-sm text-foreground mt-0.5">{testLoss}</p>
          </div>
          <div className="p-2 rounded-lg bg-surface-raised">
            <p className="text-muted">Test metric</p>
            <p className="font-mono text-sm text-foreground mt-0.5">{testMetric}</p>
          </div>
          <div className="p-2 rounded-lg bg-surface-raised">
            <p className="text-muted">Epochs</p>
            <p className="font-mono text-sm text-foreground mt-0.5">
              {model.epochs}
            </p>
          </div>
          <div className="p-2 rounded-lg bg-surface-raised">
            <p className="text-muted">Size</p>
            <p className="font-mono text-sm text-foreground mt-0.5">
              {model.sizeMb
                ? model.sizeMb < 0.1
                  ? `${Math.max(1, Math.round(model.sizeMb * 1024))} KB`
                  : `${model.sizeMb.toFixed(1)} MB`
                : "—"}
            </p>
          </div>
          <div className="p-2 rounded-lg bg-surface-raised">
            <p className="text-muted">Parameters</p>
            <p className="font-mono text-sm text-foreground mt-0.5">
              {formatParams(model.numParams)}
            </p>
          </div>
          <div className="p-2 rounded-lg bg-surface-raised">
            <p className="text-muted">Target</p>
            <p className="font-mono text-sm text-foreground mt-0.5 truncate">
              {model.targetColumn || "—"}
            </p>
          </div>
        </div>

        {fracs && (
          <div>
            <p className="text-[11px] text-muted mb-1">Train / Val / Test</p>
            <div className="flex h-2 rounded-full overflow-hidden">
              <div className="bg-accent" style={{ width: `${fracs.train}%` }} />
              <div className="bg-warning" style={{ width: `${fracs.val}%` }} />
              <div className="bg-muted" style={{ width: `${fracs.test}%` }} />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="flex items-center gap-1.5 text-[11px] text-muted">
            <Clock className="w-3 h-3" />
            {formatDate(model.createdAt)}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={copyPath}
              className="btn btn-secondary btn-sm"
            >
              {copied ? (
                <CheckCircle weight="fill" className="size-3.5 text-success" />
              ) : (
                <Copy className="size-3.5" />
              )}
              {copied ? "Copied" : "Copy ID"}
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onDelete(model);
              }}
              className="btn btn-secondary btn-sm hover:border-danger/40 hover:text-danger"
              title={`Delete ${model.name}`}
            >
              <Trash className="size-3.5" />
              Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ModelsPage() {
  const { toast } = useToast();
  const [models, setModels] = useState<TrainedModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [taskFilter, setTaskFilter] = useState("all");
  const [optimizerFilter, setOptimizerFilter] = useState("all");
  const [sortFilter, setSortFilter] = useState("newest");
  const [showAllRuns, setShowAllRuns] = useState(false);

  useEffect(() => {
    let cancelled = false;
    import("@/lib/api").then(({ models }) =>
      models.list().then((data: unknown) => {
        const result = data as { models?: TrainedModel[] };
        if (!cancelled) setModels(result.models || []);
      })
    ).catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const usable = useMemo(
    () => models.filter((m) => m.hasModel !== false || Boolean(m.hfModelId)),
    [models]
  );

  const tasks = useMemo(
    () => Array.from(new Set(usable.map((m) => m.task).filter(Boolean))).sort(),
    [usable]
  );
  const optimizers = useMemo(
    () => Array.from(new Set(usable.map((m) => m.optimizer).filter(Boolean))).sort(),
    [usable]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const result = usable.filter((m) => {
      if (taskFilter !== "all" && m.task !== taskFilter) return false;
      if (optimizerFilter !== "all" && m.optimizer !== optimizerFilter)
        return false;
      if (!q) return true;
      return [m.name, m.id, m.targetColumn, m.optimizer, m.task]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(q));
    });
    result.sort((a, b) => {
      const tA = new Date(a.createdAt).getTime();
      const tB = new Date(b.createdAt).getTime();
      return sortFilter === "newest" ? tB - tA : tA - tB;
    });
    return result;
  }, [usable, search, taskFilter, optimizerFilter, sortFilter]);

  const visible = useMemo(() => {
    if (showAllRuns) return filtered;
    const seen = new Set<string>();
    return filtered.filter((model) => {
      const key = (model.name || model.datasetId || model.id).toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [filtered, showAllRuns]);

  async function handleDelete(model: TrainedModel) {
    if (!window.confirm(`Delete "${model.name}" (${model.id})? This removes its saved files.`)) {
      return;
    }
    try {
      const { models: modelsApi } = await import("@/lib/api");
      await modelsApi.delete(model.id);
      setModels((prev) => prev.filter((m) => m.id !== model.id));
      toast(`Deleted ${model.name}`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not delete this model", "error");
    }
  }

  const canReset = search || taskFilter !== "all" || optimizerFilter !== "all" || sortFilter !== "newest";

  return (
    <div className="p-4 lg:p-5 max-w-6xl space-y-5">
      <header>
        <h1 className="text-lg font-semibold tracking-tight">Models</h1>
        <p className="text-muted text-sm mt-1">
          Models trained by tam. Import Hugging Face checkpoints from the training wizard.
        </p>
      </header>

      <section className="rounded-lg border border-border bg-surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-medium">Trained Models</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted">
              {showAllRuns
                ? `${filtered.length} of ${usable.length} runs`
                : `${visible.length} datasets · ${filtered.length} runs`}
            </span>
            <button
              type="button"
              onClick={() => setShowAllRuns((value) => !value)}
              aria-pressed={showAllRuns}
              className={`btn btn-secondary btn-sm ${showAllRuns ? "btn-selected" : ""}`}
            >
              {showAllRuns ? "Latest per dataset" : "Show all runs"}
            </button>
          </div>
        </div>

        <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="relative w-full sm:w-72 shrink-0">
            <MagnifyingGlass className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, id, target, optimizer..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-border bg-background text-foreground text-sm placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-colors"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sortFilter}
              onChange={(e) => setSortFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 transition-colors"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
            <select
              value={taskFilter}
              onChange={(e) => setTaskFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 transition-colors"
            >
              <option value="all">All tasks</option>
              {tasks.map((t) => (
                <option key={t} value={t}>
                  {formatTask(t)}
                </option>
              ))}
            </select>
            <select
              value={optimizerFilter}
              onChange={(e) => setOptimizerFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-border bg-background text-foreground text-sm font-mono focus:outline-none focus:ring-2 focus:ring-accent/40 transition-colors"
            >
              <option value="all">All optimizers</option>
              {optimizers.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
            {canReset && (
              <button
                onClick={() => {
                  setSearch("");
                  setTaskFilter("all");
                  setOptimizerFilter("all");
                  setSortFilter("newest");
                }}
                className="btn btn-secondary btn-sm"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="p-12 flex items-center justify-center gap-2 text-sm text-muted">
            <Spinner className="w-4 h-4 text-accent animate-spin" />
            Loading models...
          </div>
        ) : visible.length === 0 ? (
          <div className="p-8 text-center">
            <Package className="mx-auto mb-3 size-10 text-muted" />
            <p className="text-sm text-muted">
              {usable.length === 0 ? "No trained models yet." : "No models match your filters."}
            </p>
            {usable.length === 0 && (
              <Link href="/training" className="btn btn-secondary btn-sm mt-3">
                <Play weight="fill" className="size-3.5" />
                Start training
              </Link>
            )}
          </div>
        ) : (
          <div className="grid gap-3 p-4 md:grid-cols-2">
            {visible.map((model, index) => (
              <ModelCard
                key={model.id}
                model={model}
                index={index}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </section>

      <section className="rounded-lg border border-border bg-surface p-5">
        <div className="flex items-center gap-2 mb-3">
          <Gear className="w-4 h-4 text-muted" />
          <h2 className="text-sm font-medium">CLI Reference</h2>
        </div>
        <div className="space-y-2">
          {[
            { cmd: "tam train", desc: "Train a model" },
            { cmd: "tam client", desc: "Generate a client library" },
            { cmd: "tam studio", desc: "Launch this dashboard" },
          ].map((item) => (
            <div
              key={item.cmd}
              className="flex items-center gap-3 p-3 rounded-lg bg-surface-raised"
            >
              <Terminal className="w-4 h-4 text-accent shrink-0" />
              <code className="font-mono text-sm text-foreground">
                {item.cmd}
              </code>
              <span className="text-xs text-muted ml-auto">{item.desc}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
