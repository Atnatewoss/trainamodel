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
  Download,
  X,
  ArrowUpRight,
  Play,
  Trash,
} from "@phosphor-icons/react";
import { formatDate } from "@/lib/dates";
import { formatBytes, formatTask } from "@/lib/model";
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
  const [hfModalOpen, setHfModalOpen] = useState(false);
  const [hfModelId, setHfModelId] = useState("");
  const [hfPulling, setHfPulling] = useState(false);
  const [hfProgress, setHfProgress] = useState<{
    percent: number;
    downloaded: number;
    total: number;
  } | null>(null);
  const [hfError, setHfError] = useState<string | null>(null);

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

  async function handleHfPull() {
    const modelId = hfModelId.trim();
    if (!modelId || !modelId.includes("/")) return;
    setHfPulling(true);
    setHfError(null);
    setHfProgress({ percent: 0, downloaded: 0, total: 0 });
    try {
      const { models: modelsApi } = await import("@/lib/api");
      const started = (await modelsApi.importHuggingFace(modelId)) as {
        job_id?: string;
      };
      if (!started.job_id) throw new Error("Download did not start");

      let status: {
        status?: string;
        percent?: number;
        downloaded_bytes?: number;
        total_bytes?: number;
        error?: string;
      } = {};
      let attempts = 0;

      do {
        await new Promise((resolve) => setTimeout(resolve, 500));
        status = (await modelsApi.huggingFaceJob(started.job_id)) as typeof status;
        setHfProgress({
          percent: status.percent ?? 0,
          downloaded: status.downloaded_bytes ?? 0,
          total: status.total_bytes ?? 0,
        });
        attempts += 1;
      } while (status.status === "running" && attempts < 1200);

      if (status.status !== "done") {
        throw new Error(status.error || "Hugging Face download failed");
      }

      const refreshed = await modelsApi.list();
      setModels(refreshed.models);
      setHfModelId("");
      setHfModalOpen(false);
      toast(`Downloaded "${modelId}" from Hugging Face`, "success");
    } catch (error: unknown) {
      setHfError(error instanceof Error ? error.message : "Pull failed");
    } finally {
      setHfPulling(false);
      setHfProgress(null);
    }
  }

  return (
    <div className="p-4 lg:p-5 max-w-6xl space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Models</h1>
          <p className="text-muted text-sm mt-1">
            Models trained by tam. Hub downloads are saved separately and are not yet runnable by tam.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setHfModalOpen(true)}
          className="btn btn-primary"
        >
          <Download className="size-4" />
          Download from Hugging Face
        </button>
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

      {hfModalOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm"
          onClick={() => setHfModalOpen(false)}
        >
          <div 
            className="bg-surface border border-border rounded-lg shadow-xl w-full max-w-xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h2 className="text-sm font-medium">Download from Hugging Face</h2>
              <button
                type="button"
                onClick={() => setHfModalOpen(false)}
                className="icon-btn"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>
            
            <div className="p-4 space-y-4 bg-background max-h-[70vh] overflow-y-auto">
              <div className="space-y-3">
                <label className="text-sm font-medium">Hugging Face Model ID</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={hfModelId}
                    onChange={(e) => { setHfModelId(e.target.value); setHfError(null); }}
                    placeholder="e.g. meta-llama/Llama-2-7b"
                    disabled={hfPulling}
                    className="flex-1 px-3 py-1.5 rounded-lg border border-border bg-background text-foreground text-sm placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-colors disabled:opacity-50"
                  />
                  <button
                    onClick={handleHfPull}
                    disabled={hfPulling || !hfModelId.trim() || !hfModelId.trim().includes("/")}
                    className="btn btn-primary shrink-0"
                  >
                    {hfPulling ? (
                      <>
                        <Spinner className="w-3.5 h-3.5 animate-spin" />
                        {hfProgress && hfProgress.total > 0
                          ? `${hfProgress.percent}%`
                          : "Starting..."}
                      </>
                    ) : (
                      "Download snapshot"
                    )}
                  </button>
                </div>
                {hfPulling && hfProgress && (
                  <div className="space-y-1">
                    <div
                      className="h-1.5 overflow-hidden rounded-full bg-surface-raised"
                      role="progressbar"
                      aria-valuenow={hfProgress.percent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="h-full bg-accent transition-[width] duration-200"
                        style={{ width: `${hfProgress.percent}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-muted font-mono">
                      <span>{hfProgress.percent}%</span>
                      <span>
                        {formatBytes(hfProgress.downloaded)} / {formatBytes(hfProgress.total)}
                      </span>
                    </div>
                  </div>
                )}
                {hfError && (
                  <p className="text-xs text-danger">{hfError}</p>
                )}
                <p className="text-xs text-muted">
                  Downloads a public snapshot to ~/.tam/models/. tam cannot train or serve arbitrary Hub models yet.
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-muted">Free Models (no API key)</p>
                  <a
                    href="https://huggingface.co/models?sort=downloads"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-[11px] text-accent hover:underline"
                  >
                    Browse Hugging Face
                    <ArrowUpRight className="w-3 h-3" />
                  </a>
                </div>
                <div className="grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto pr-1">
                  {[
                    { id: "microsoft/DialoGPT-medium", name: "DialoGPT Medium", task: "conversational", desc: "Conversational AI, chat responses" },
                    { id: "distilbert-base-uncased", name: "DistilBERT Uncased", task: "fill-mask", desc: "Fast NLP, embeddings, classification" },
                    { id: "bert-base-uncased", name: "BERT Base Uncased", task: "fill-mask", desc: "General NLP, QA, classification" },
                    { id: "gpt2", name: "GPT-2", task: "text-generation", desc: "Classic text generation baseline" },
                    { id: "facebook/bart-large-mnli", name: "BART Large MNLI", task: "zero-shot-classification", desc: "Zero-shot text classification" },
                    { id: "sentence-transformers/all-MiniLM-L6-v2", name: "MiniLM L6 v2", task: "sentence-similarity", desc: "Fast sentence embeddings" },
                    { id: "google/vit-base-patch16-224", name: "ViT Base (ImageNet)", task: "image-classification", desc: "Vision Transformer, 224px" },
                    { id: "xlm-roberta-base", name: "XLM-RoBERTa Base", task: "fill-mask", desc: "Multilingual NLP (100+ languages)" },
                    { id: "t5-small", name: "T5 Small", task: "text2text-generation", desc: "Text-to-text, translation, summarization" },
                    { id: "rinna/japanese-gpt2-medium", name: "GPT-2 Medium (JP)", task: "text-generation", desc: "Japanese text generation" },
                  ].map((m) => (
                    <button
                      key={m.id}
                      onClick={() => { setHfModelId(m.id); setHfError(null); }}
                      className={`flex items-center justify-between p-2 rounded-lg border text-left transition-colors ${
                        hfModelId === m.id
                          ? "border-accent bg-accent/5"
                          : "border-border hover:border-accent/30 hover:bg-surface-raised"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{m.name}</p>
                        <p className="text-[10px] text-muted truncate">{m.desc}</p>
                      </div>
                      <span className="shrink-0 text-[10px] text-muted bg-surface-raised px-1.5 py-0.5 rounded border border-border ml-2 font-mono">
                        {m.task}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-muted">Synthetic / Training-Ready</p>
                  <a
                    href="https://huggingface.co/models?pipeline_tag=text-classification&sort=downloads"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-[11px] text-accent hover:underline"
                  >
                    Browse more
                    <ArrowUpRight className="w-3 h-3" />
                  </a>
                </div>
                <div className="grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto pr-1">
                  {[
                    { id: "cardiffnlp/twitter-roberta-base-sentiment-latest", name: "Twitter RoBERTa Sentiment", task: "text-classification", desc: "Sentiment analysis on tweets" },
                    { id: "nlptown/bert-base-multilingual-uncased-sentiment", name: "Multilingual Sentiment", task: "text-classification", desc: "5-star multilingual review sentiment" },
                    { id: "finiteautomata/bertweet-base-sentiment-analysis", name: "BERTweet Sentiment", task: "text-classification", desc: "Tweet sentiment analysis" },
                    { id: "j-hartmann/sentiment-roberta-large-english", name: "RoBERTa Large Sentiment", task: "text-classification", desc: "3-class sentiment (pos/neu/neg)" },
                    { id: "MLOps-Platform/distilbert-base-uncased-finetuned-sst-2-english", name: "DistilBERT SST-2", task: "text-classification", desc: "SST-2 fine-tuned sentiment" },
                    { id: "textattack/roberta-base-ag-news", name: "RoBERTa AG News", task: "text-classification", desc: "4-class news topic classification" },
                    { id: "MoritzLaurer/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7", name: "mDeBERTa NLI", task: "zero-shot-classification", desc: "Multilingual NLI zero-shot" },
                    { id: "Maite89/finbert-tone-financial-sentiment", name: "FinBERT Tone", task: "text-classification", desc: "Financial news sentiment" },
                    { id: "lakshyakh93/deberta_finetuned_polarity", name: "DeBERTa Polarity", task: "text-classification", desc: "Review polarity detection" },
                    { id: "hadalay/text-classification-model", name: "Custom Text Classifier", task: "text-classification", desc: "General text classification" },
                    { id: "facebook/bart-large-cnn", name: "BART Large CNN", task: "summarization", desc: "Text summarization model" },
                    { id: "google/pegasus-xsum", name: "Pegasus XSum", task: "summarization", desc: "Extreme summarization" },
                    { id: "t5-base", name: "T5 Base", task: "text2text-generation", desc: "Text-to-text, translation, QA" },
                    { id: "Helsinki-NLP/opus-mt-en-fr", name: "OPUS EN-FR", task: "translation", desc: "English to French translation" },
                    { id: "Helsinki-NLP/opus-mt-fr-en", name: "OPUS FR-EN", task: "translation", desc: "French to English translation" },
                    { id: "Helsinki-NLP/opus-mt-en-de", name: "OPUS EN-DE", task: "translation", desc: "English to German translation" },
                    { id: "Helsinki-NLP/opus-mt-de-en", name: "OPUS DE-EN", task: "translation", desc: "German to English translation" },
                    { id: "Helsinki-NLP/opus-mt-en-es", name: "OPUS EN-ES", task: "translation", desc: "English to Spanish translation" },
                    { id: "Helsinki-NLP/opus-mt-es-en", name: "OPUS ES-EN", task: "translation", desc: "Spanish to English translation" },
                    { id: "Helsinki-NLP/opus-mt-en-ja", name: "OPUS EN-JA", task: "translation", desc: "English to Japanese translation" },
                    { id: "Helsinki-NLP/opus-mt-ja-en", name: "OPUS JA-EN", task: "translation", desc: "Japanese to English translation" },
                    { id: "Helsinki-NLP/opus-mt-en-zh", name: "OPUS EN-ZH", task: "translation", desc: "English to Chinese translation" },
                    { id: "Helsinki-NLP/opus-mt-zh-en", name: "OPUS ZH-EN", task: "translation", desc: "Chinese to English translation" },
                    { id: "Helsinki-NLP/opus-mt-en-ko", name: "OPUS EN-KO", task: "translation", desc: "English to Korean translation" },
                    { id: "Helsinki-NLP/opus-mt-ko-en", name: "OPUS KO-EN", task: "translation", desc: "Korean to English translation" },
                    { id: "Helsinki-NLP/opus-mt-en-pt", name: "OPUS EN-PT", task: "translation", desc: "English to Portuguese translation" },
                    { id: "Helsinki-NLP/opus-mt-pt-en", name: "OPUS PT-EN", task: "translation", desc: "Portuguese to English translation" },
                    { id: "Helsinki-NLP/opus-mt-en-ar", name: "OPUS EN-AR", task: "translation", desc: "English to Arabic translation" },
                    { id: "Helsinki-NLP/opus-mt-ar-en", name: "OPUS AR-EN", task: "translation", desc: "Arabic to English translation" },
                    { id: "Helsinki-NLP/opus-mt-en-ru", name: "OPUS EN-RU", task: "translation", desc: "English to Russian translation" },
                    { id: "Helsinki-NLP/opus-mt-ru-en", name: "OPUS RU-EN", task: "translation", desc: "Russian to English translation" },
                    { id: "Helsinki-NLP/opus-mt-en-tr", name: "OPUS EN-TR", task: "translation", desc: "English to Turkish translation" },
                    { id: "Helsinki-NLP/opus-mt-tr-en", name: "OPUS TR-EN", task: "translation", desc: "Turkish to English translation" },
                    { id: "Helsinki-NLP/opus-mt-en-hi", name: "OPUS EN-HI", task: "translation", desc: "English to Hindi translation" },
                    { id: "Helsinki-NLP/opus-mt-hi-en", name: "OPUS HI-EN", task: "translation", desc: "Hindi to English translation" },
                    { id: "Helsinki-NLP/opus-mt-en-it", name: "OPUS EN-IT", task: "translation", desc: "English to Italian translation" },
                    { id: "Helsinki-NLP/opus-mt-it-en", name: "OPUS IT-EN", task: "translation", desc: "Italian to English translation" },
                    { id: "Helsinki-NLP/opus-mt-en-nl", name: "OPUS EN-NL", task: "translation", desc: "English to Dutch translation" },
                    { id: "Helsinki-NLP/opus-mt-nl-en", name: "OPUS NL-EN", task: "translation", desc: "Dutch to English translation" },
                    { id: "Helsinki-NLP/opus-mt-en-pl", name: "OPUS EN-PL", task: "translation", desc: "English to Polish translation" },
                    { id: "Helsinki-NLP/opus-mt-pl-en", name: "OPUS PL-EN", task: "translation", desc: "Polish to English translation" },
                    { id: "Helsinki-NLP/opus-mt-en-sv", name: "OPUS EN-SV", task: "translation", desc: "English to Swedish translation" },
                    { id: "Helsinki-NLP/opus-mt-sv-en", name: "OPUS SV-EN", task: "translation", desc: "Swedish to English translation" },
                    { id: "Helsinki-NLP/opus-mt-en-vi", name: "OPUS EN-VI", task: "translation", desc: "English to Vietnamese translation" },
                    { id: "Helsinki-NLP/opus-mt-vi-en", name: "OPUS VI-EN", task: "translation", desc: "Vietnamese to English translation" },
                    { id: "Helsinki-NLP/opus-mt-en-th", name: "OPUS EN-TH", task: "translation", desc: "English to Thai translation" },
                    { id: "Helsinki-NLP/opus-mt-th-en", name: "OPUS TH-EN", task: "translation", desc: "Thai to English translation" },
                    { id: "Helsinki-NLP/opus-mt-en-id", name: "OPUS EN-ID", task: "translation", desc: "English to Indonesian translation" },
                    { id: "Helsinki-NLP/opus-mt-id-en", name: "OPUS ID-EN", task: "translation", desc: "Indonesian to English translation" },
                  ].map((m) => (
                    <button
                      key={m.id}
                      onClick={() => { setHfModelId(m.id); setHfError(null); }}
                      className={`flex items-center justify-between p-2 rounded-lg border text-left transition-colors ${
                        hfModelId === m.id
                          ? "border-accent bg-accent/5"
                          : "border-border hover:border-accent/30 hover:bg-surface-raised"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{m.name}</p>
                        <p className="text-[10px] text-muted truncate">{m.desc}</p>
                      </div>
                      <span className="shrink-0 text-[10px] text-muted bg-surface-raised px-1.5 py-0.5 rounded border border-border ml-2 font-mono">
                        {m.task}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
