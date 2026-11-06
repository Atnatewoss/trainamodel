"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CaretRight,
  Download,
  MagnifyingGlass,
  Package,
  Spinner,
  Terminal,
  Train,
  X,
} from "@phosphor-icons/react";
import { models as modelApi } from "@/lib/api";
import type { ModelSummary } from "@/lib/types";
import { formatNumber, formatTask, testMetric } from "@/lib/model";
import { formatShortDate } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { useToast } from "@/components/toast/provider";
import {
  CopyButton,
  EmptyState,
  PageHeader,
  PageSkeleton,
  StatStrip,
  TaskBadge,
} from "@/components/ui";

const hfModels = [
  { id: "distilbert-base-uncased", name: "DistilBERT Uncased", task: "fill-mask", desc: "Fast NLP, embeddings, classification" },
  { id: "bert-base-uncased", name: "BERT Base Uncased", task: "fill-mask", desc: "General NLP, QA, classification" },
  { id: "gpt2", name: "GPT-2", task: "text-generation", desc: "Classic text generation baseline" },
  { id: "google/vit-base-patch16-224", name: "ViT Base", task: "image-classification", desc: "Vision Transformer, 224px" },
  { id: "facebook/bart-large-mnli", name: "BART Large MNLI", task: "zero-shot-classification", desc: "Zero-shot text classification" },
  { id: "sentence-transformers/all-MiniLM-L6-v2", name: "MiniLM L6 v2", task: "sentence-similarity", desc: "Fast sentence embeddings" },
  { id: "cardiffnlp/twitter-roberta-base-sentiment-latest", name: "Twitter RoBERTa Sentiment", task: "text-classification", desc: "Sentiment analysis on tweets" },
  { id: "facebook/bart-large-cnn", name: "BART Large CNN", task: "summarization", desc: "Text summarization model" },
  { id: "t5-small", name: "T5 Small", task: "text2text-generation", desc: "Translation and summarization" },
  { id: "microsoft/DialoGPT-medium", name: "DialoGPT Medium", task: "conversational", desc: "Conversational chat responses" },
  { id: "nlptown/bert-base-multilingual-uncased-sentiment", name: "Multilingual Sentiment", task: "text-classification", desc: "5-star multilingual reviews" },
  { id: "Helsinki-NLP/opus-mt-en-fr", name: "OPUS EN-FR", task: "translation", desc: "English to French translation" },
];

export default function ModelsPage() {
  const { toast } = useToast();
  const [models, setModels] = useState<ModelSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [taskFilter, setTaskFilter] = useState("all");
  const [optimizerFilter, setOptimizerFilter] = useState("all");
  const [sortFilter, setSortFilter] = useState("newest");

  const [pullOpen, setPullOpen] = useState(false);
  const [hfModelId, setHfModelId] = useState("");
  const [hfPulling, setHfPulling] = useState(false);
  const [hfError, setHfError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    modelApi
      .list()
      .then((data) => {
        if (!cancelled) setModels(data.models);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message || "Could not load models.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const tasks = useMemo(
    () => Array.from(new Set(models.map((model) => model.task).filter(Boolean))).sort(),
    [models],
  );
  const optimizers = useMemo(
    () => Array.from(new Set(models.map((model) => model.optimizer).filter(Boolean))).sort(),
    [models],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const result = models.filter((model) => {
      if (taskFilter !== "all" && model.task !== taskFilter) return false;
      if (optimizerFilter !== "all" && model.optimizer !== optimizerFilter) return false;
      if (!q) return true;
      return [model.name, model.id, model.targetColumn, model.optimizer, model.task]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(q));
    });
    result.sort((a, b) => {
      const aTime = new Date(a.createdAt).getTime();
      const bTime = new Date(b.createdAt).getTime();
      return sortFilter === "newest" ? bTime - aTime : aTime - bTime;
    });
    return result;
  }, [models, search, taskFilter, optimizerFilter, sortFilter]);

  const classificationCount = models.filter((model) => model.task.includes("classification")).length;
  const regressionCount = models.filter((model) => model.task === "regression").length;
  const latest = [...models].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  )[0];
  const canReset = search || taskFilter !== "all" || optimizerFilter !== "all" || sortFilter !== "newest";

  async function pullModel(modelId: string) {
    const target = modelId.trim();
    if (!target || !target.includes("/")) return;
    setHfPulling(true);
    setHfError(null);
    try {
      await modelApi.importHuggingFace(target);
      const refreshed = await modelApi.list();
      setModels(refreshed.models);
      toast(`Pulled "${target}" from Hugging Face`, "success");
      setHfModelId("");
      setPullOpen(false);
    } catch (e) {
      setHfError(errorMessage(e, "Pull failed"));
    } finally {
      setHfPulling(false);
    }
  }

  if (loading) return <PageSkeleton />;

  return (
    <div className="page space-y-6">
      <PageHeader
        title="Models"
        description="Trained models on this machine, plus anything pulled from Hugging Face."
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setPullOpen(true)}>
              <Download className="size-4" />
              Pull from HF
            </button>
            <Link href="/training" className="btn btn-primary">
              <Train className="size-4" />
              Train model
            </Link>
          </>
        }
      />

      {error ? (
        <div className="panel border-danger/30 bg-danger-soft px-4 py-3 text-copy-13 text-danger">
          {error}
        </div>
      ) : null}

      <StatStrip
        items={[
          { label: "Models", value: formatNumber(models.length), detail: "available locally" },
          { label: "Classification", value: formatNumber(classificationCount), detail: "accuracy tracked" },
          { label: "Regression", value: formatNumber(regressionCount), detail: "MSE tracked" },
          { label: "Latest", value: latest ? formatShortDate(latest.createdAt) : "-", detail: latest?.name || "no runs yet" },
        ]}
      />

      <section className="panel overflow-hidden">
        <div className="panel-header flex-col items-stretch gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-heading-16 text-foreground">Model registry</h2>
            <p className="mt-0.5 text-copy-12 text-muted">
              {filtered.length} of {models.length} model{models.length === 1 ? "" : "s"}
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-60">
              <MagnifyingGlass className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search models..."
                className="field pl-8"
              />
            </div>

            <select
              value={sortFilter}
              onChange={(event) => setSortFilter(event.target.value)}
              className="field w-full sm:w-[120px]"
              aria-label="Sort models"
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
            </select>

            <select
              value={taskFilter}
              onChange={(event) => setTaskFilter(event.target.value)}
              className="field w-full sm:w-[145px]"
              aria-label="Filter by task"
            >
              <option value="all">All tasks</option>
              {tasks.map((task) => (
                <option key={task} value={task}>
                  {formatTask(task)}
                </option>
              ))}
            </select>

            <select
              value={optimizerFilter}
              onChange={(event) => setOptimizerFilter(event.target.value)}
              className="field w-full sm:w-[145px]"
              aria-label="Filter by optimizer"
            >
              <option value="all">All optimizers</option>
              {optimizers.map((optimizer) => (
                <option key={optimizer} value={optimizer}>
                  {optimizer}
                </option>
              ))}
            </select>

            {canReset ? (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setTaskFilter("all");
                  setOptimizerFilter("all");
                  setSortFilter("newest");
                }}
                className="btn btn-ghost btn-sm"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Package className="size-5" />}
            title={models.length === 0 ? "No models yet" : "No matches"}
            description={
              models.length === 0
                ? "Train a model on one of your datasets to populate the registry."
                : "Try a different search or reset the filters."
            }
            action={
              models.length === 0 ? (
                <Link href="/training" className="btn btn-primary">
                  <Train className="size-4" />
                  Start training
                </Link>
              ) : null
            }
          />
        ) : (
          <div>
            <div className="hidden grid-cols-[minmax(0,1fr)_100px_90px_92px_76px_96px_106px_16px] gap-3 border-b border-border px-4 py-2 text-label-12 text-subtle sm:grid">
              <span>Name</span>
              <span>Task</span>
              <span>Target</span>
              <span>Test metric</span>
              <span>Rows</span>
              <span>Optimizer</span>
              <span>Trained</span>
              <span />
            </div>

            {filtered.map((model) => {
              const metric = testMetric(model.test);
              return (
                <Link
                  key={model.id}
                  href={`/models/${model.id}`}
                  className="row-link grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_100px_90px_92px_76px_96px_106px_16px]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-label-13 capitalize text-foreground">
                      {model.name}
                    </p>
                    <p className="mt-0.5 truncate text-label-12-mono text-subtle">
                      {model.id}
                    </p>
                  </div>

                  <div className="hidden sm:block">
                    <TaskBadge task={model.task} />
                  </div>

                  <span className="hidden truncate text-label-12-mono text-muted sm:block">
                    {model.targetColumn || "-"}
                  </span>

                  <div className="hidden sm:block">
                    <p className="text-label-13-mono text-foreground">{metric.value}</p>
                    <p className="text-label-12 text-subtle">{metric.label}</p>
                  </div>

                  <span className="hidden text-label-12-mono text-muted sm:block">
                    {formatNumber(model.split.total)}
                  </span>

                  <span className="hidden text-label-12-mono text-muted sm:block">
                    {model.optimizer || "-"}
                  </span>

                  <span className="hidden text-label-12-mono text-subtle sm:block">
                    {formatShortDate(model.createdAt)}
                  </span>

                  <div className="flex items-center justify-end gap-2">
                    <span className="flex items-center gap-1 text-label-12-mono text-subtle sm:hidden">
                      <TaskBadge task={model.task} />
                    </span>
                    <ArrowRight className="size-3.5 text-subtle" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section className="panel overflow-hidden">
        <div className="panel-header">
          <div className="flex items-center gap-2">
            <Terminal className="size-4 text-muted" />
            <h2 className="text-heading-14 text-foreground">CLI reference</h2>
          </div>
          <span className="text-label-12-mono text-subtle">tam</span>
        </div>
        <div className="divide-y divide-border">
          {[
            { command: "tam train --data <dataset-id>", description: "Train a model" },
            { command: "tam models list", description: "List local models" },
            { command: "tam client --model <model-id>", description: "Generate a client" },
            { command: "tam studio", description: "Launch this dashboard" },
          ].map((item) => (
            <div key={item.command} className="flex items-center gap-3 px-4 py-2.5">
              <code className="min-w-0 flex-1 truncate text-label-12-mono text-foreground">
                {item.command}
              </code>
              <span className="hidden text-label-12 text-muted sm:block">
                {item.description}
              </span>
              <CopyButton text={item.command} label="" />
            </div>
          ))}
        </div>
      </section>

      {pullOpen ? (
        <div
          className="dialog-overlay fixed inset-0 z-[70] flex items-end justify-center bg-black/55 p-3 backdrop-blur-[2px] sm:items-center sm:p-6"
          onMouseDown={() => {
            setPullOpen(false);
            setHfError(null);
          }}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pull-model-title"
            className="dialog-content flex max-h-[82dvh] w-full max-w-xl flex-col overflow-hidden rounded-lg border border-border bg-surface-overlay shadow-[var(--shadow-overlay)]"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-border px-4 py-3.5">
              <div>
                <h2 id="pull-model-title" className="text-heading-16 text-foreground">
                  Pull from Hugging Face
                </h2>
                <p className="mt-0.5 text-copy-12 text-muted">
                  Download a public model into ~/.tam/models.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPullOpen(false);
                  setHfError(null);
                }}
                className="icon-btn"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-3 border-b border-border p-4">
              <label className="field-label" htmlFor="hf-model">
                Hugging Face model ID
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="hf-model"
                  type="text"
                  value={hfModelId}
                  onChange={(event) => {
                    setHfModelId(event.target.value);
                    setHfError(null);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") pullModel(hfModelId);
                  }}
                  placeholder="e.g. google/vit-base-patch16-224"
                  disabled={hfPulling}
                  autoFocus
                  className="field flex-1 font-mono"
                />
                <button
                  type="button"
                  onClick={() => pullModel(hfModelId)}
                  disabled={hfPulling || !hfModelId.trim() || !hfModelId.includes("/")}
                  className="btn btn-primary"
                >
                  {hfPulling ? (
                    <Spinner className="size-3.5 animate-spin" />
                  ) : (
                    <Download className="size-3.5" />
                  )}
                  Pull model
                </button>
              </div>
              {hfError ? <p className="text-copy-13 text-danger">{hfError}</p> : null}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              <div className="flex items-center justify-between px-1 pb-2">
                <p className="text-label-12 text-muted">Popular models</p>
                <a
                  href="https://huggingface.co/models?sort=downloads"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-label-12 text-accent hover:underline"
                >
                  Browse all
                  <ArrowUpRight className="size-3" />
                </a>
              </div>

              <div className="overflow-hidden rounded-md border border-border">
                {hfModels.map((model) => (
                  <button
                    key={model.id}
                    type="button"
                    disabled={hfPulling}
                    onClick={() => {
                      setHfModelId(model.id);
                      setHfError(null);
                    }}
                    className={
                      hfModelId === model.id
                        ? "flex w-full items-center gap-3 border-b border-border bg-accent-soft px-3 py-2.5 text-left last:border-b-0"
                        : "flex w-full items-center gap-3 border-b border-border px-3 py-2.5 text-left transition-colors last:border-b-0 hover:bg-surface-raised"
                    }
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-label-13 text-foreground">{model.name}</p>
                      <p className="mt-0.5 truncate text-label-12-mono text-subtle">
                        {model.id}
                      </p>
                    </div>
                    <TaskBadge task={model.task} />
                    <CaretRight className="size-3.5 shrink-0 text-subtle" />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-border bg-surface px-4 py-2.5">
              <p className="text-label-12-mono text-subtle">
                Public models only. No token required.
              </p>
              <button
                type="button"
                onClick={() => pullModel(hfModelId)}
                disabled={hfPulling || !hfModelId.trim() || !hfModelId.includes("/")}
                className="btn btn-primary btn-sm"
              >
                {hfPulling ? <Spinner className="size-3.5 animate-spin" /> : null}
                Pull
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
