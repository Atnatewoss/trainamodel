"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ChartLine,
  Cpu,
  Database,
  Package,
  Spinner,
  Tag,
  Train,
  Trash,
} from "@phosphor-icons/react";
import { models as modelApi } from "@/lib/api";
import type { ModelDetail } from "@/lib/types";
import { formatNumber, formatTask, testMetric } from "@/lib/model";
import { formatDate } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { useToast } from "@/components/toast/provider";
import {
  CopyButton,
  EmptyState,
  PageSkeleton,
  PlotImage,
  StatStrip,
  TaskBadge,
} from "@/components/ui";
import { ClientSnippets } from "@/components/client-snippets";

type Tab = "overview" | "integrations";

function splitPercent(value: number | undefined, total: number | undefined) {
  if (!value || !total) return 0;
  return Math.max(0, Math.min(100, (value / total) * 100));
}

export default function ModelDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const router = useRouter();
  const { toast } = useToast();
  const [model, setModel] = useState<ModelDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [tab, setTab] = useState<Tab>("overview");

  useEffect(() => {
    let cancelled = false;
    modelApi
      .get(id)
      .then((data) => {
        if (!cancelled) setModel(data);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message || "Could not load model.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleDelete() {
    if (!model || deleting) return;
    if (!window.confirm(`Delete model "${model.name}"? This cannot be undone.`)) {
      return;
    }
    setDeleting(true);
    try {
      await modelApi.delete(model.id);
      toast("Model deleted", "success");
      router.push("/models");
    } catch (e) {
      toast(errorMessage(e, "Delete failed"), "error");
      setDeleting(false);
    }
  }

  if (loading) return <PageSkeleton />;

  if (error || !model) {
    return (
      <div className="page space-y-6">
        <Link
          href="/models"
          className="inline-flex items-center gap-1.5 text-label-13 text-muted transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Models
        </Link>
        <section className="panel">
          <EmptyState
            icon={<Package className="size-5" />}
            title="Model not found"
            description={error || "This model may have been deleted."}
            action={
              <Link href="/models" className="btn btn-primary">
                Back to models
              </Link>
            }
          />
        </section>
      </div>
    );
  }

  const metric = testMetric(model.test);
  const split = model.split || {};

  return (
    <div className="page space-y-6">
      <header className="space-y-4">
        <Link
          href="/models"
          className="inline-flex items-center gap-1.5 text-label-13 text-muted transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Models
        </Link>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-heading-24 capitalize text-foreground">
                {model.name}
              </h1>
              <TaskBadge task={model.task} />
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="text-label-12-mono text-subtle">{model.id}</span>
              <CopyButton text={model.id} label="" />
            </div>
            <p className="mt-1 text-copy-13 text-muted">
              Trained {formatDate(model.createdAt)} with{" "}
              <span className="text-foreground">{model.modelClass || "a local model"}</span>.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {model.datasetId ? (
              <Link
                href={`/training?dataset=${model.datasetId}`}
                className="btn btn-secondary"
              >
                <Train className="size-4" />
                Train again
              </Link>
            ) : null}
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="btn btn-ghost text-danger hover:bg-danger-soft hover:text-danger"
            >
              {deleting ? (
                <Spinner className="size-4 animate-spin" />
              ) : (
                <Trash className="size-4" />
              )}
              Delete
            </button>
          </div>
        </div>
      </header>

      {error ? (
        <div className="panel border-danger/30 bg-danger-soft px-4 py-3 text-copy-13 text-danger">
          {error}
        </div>
      ) : null}

      <StatStrip
        items={[
          {
            label: metric.label,
            value: metric.value,
            detail: "held-out test set",
          },
          {
            label: "Rows",
            value: formatNumber(split.total),
            detail: `${formatNumber(split.train)} train`,
          },
          {
            label: "Features",
            value: formatNumber(model.numFeatures),
            detail: `${model.numClasses} classes`,
          },
          {
            label: "Size",
            value: model.sizeMb ? `${model.sizeMb.toFixed(1)} MB` : "-",
            detail: "model.pt",
          },
        ]}
      />

      <div className="flex items-center gap-1 border-b border-border">
        {[
          { id: "overview" as const, label: "Overview" },
          { id: "integrations" as const, label: "Integrations" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={
              tab === item.id
                ? "border-b-2 border-accent px-3 py-2 text-label-13 text-foreground"
                : "border-b-2 border-transparent px-3 py-2 text-label-13 text-muted transition-colors hover:text-foreground"
            }
            aria-selected={tab === item.id}
            role="tab"
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "overview" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <section className="panel overflow-hidden">
              <div className="panel-header">
                <div className="flex items-center gap-2">
                  <ChartLine className="size-4 text-muted" />
                  <h2 className="text-heading-16 text-foreground">Training curve</h2>
                </div>
                <span className="text-label-12-mono text-subtle">
                  {model.epochs} epochs
                </span>
              </div>

              {model.hasPlot ? (
                <div className="p-3">
                  <PlotImage
                    src={modelApi.getPlotUrl(model.id)}
                    alt={`Training curve for ${model.name}`}
                    className="max-h-[520px]"
                  />
                </div>
              ) : (
                <EmptyState
                  icon={<ChartLine className="size-5" />}
                  title="No training curve"
                  description="This model does not have a saved training_curves.png artifact."
                />
              )}
            </section>

            <section className="panel overflow-hidden">
              <div className="panel-header">
                <div className="flex items-center gap-2">
                  <Tag className="size-4 text-muted" />
                  <h2 className="text-heading-16 text-foreground">Training details</h2>
                </div>
              </div>
              <dl className="grid grid-cols-1 gap-px bg-border sm:grid-cols-2">
                {[
                  ["Task", formatTask(model.task) || "-"],
                  ["Model class", model.modelClass || "-"],
                  ["Target column", model.targetColumn || "-"],
                  ["Device", model.device || "-"],
                  ["Optimizer", model.optimizer || "-"],
                  ["Learning rate", String(model.lr || "-")],
                  ["Batch size", String(model.batchSize || "-")],
                  ["Epochs", String(model.epochs || "-")],
                  ["Dataset", model.datasetName || "-"],
                  ["Created", formatDate(model.createdAt)],
                ].map(([label, value]) => (
                  <div key={label} className="bg-surface px-4 py-3">
                    <dt className="text-label-12 text-muted">{label}</dt>
                    <dd className="mt-1 truncate text-label-13 text-foreground">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>

            <section className="panel overflow-hidden">
              <div className="panel-header">
                <div className="flex items-center gap-2">
                  <Database className="size-4 text-muted" />
                  <h2 className="text-heading-16 text-foreground">Artifacts</h2>
                </div>
              </div>
              <div className="flex items-center gap-3 px-4 py-3">
                <code className="min-w-0 flex-1 truncate text-label-12-mono text-muted">
                  {model.modelPath}
                </code>
                <CopyButton text={model.modelPath} label="Copy path" />
              </div>
            </section>
          </div>

          <div className="space-y-4">
            <section className="panel p-4">
              <h2 className="text-heading-14 text-foreground">Dataset split</h2>
              <p className="mt-0.5 text-copy-12 text-muted">
                {formatNumber(split.total)} rows total.
              </p>

              <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-surface-raised">
                <div
                  className="bg-accent"
                  style={{ width: `${splitPercent(split.train, split.total)}%` }}
                />
                <div
                  className="bg-warning"
                  style={{ width: `${splitPercent(split.val, split.total)}%` }}
                />
                <div
                  className="bg-subtle"
                  style={{ width: `${splitPercent(split.test, split.total)}%` }}
                />
              </div>

              <dl className="mt-3 space-y-2">
                {[
                  ["Train", split.train, "bg-accent"],
                  ["Validation", split.val, "bg-warning"],
                  ["Test", split.test, "bg-subtle"],
                ].map(([label, value, color]) => (
                  <div key={String(label)} className="flex items-center gap-2">
                    <span className={`size-2 rounded-full ${color}`} />
                    <dt className="flex-1 text-copy-13 text-muted">{label}</dt>
                    <dd className="text-label-12-mono text-foreground">
                      {formatNumber(value as number | undefined)}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>

            <section className="panel p-4">
              <div className="flex items-center gap-2">
                <Cpu className="size-4 text-muted" />
                <h2 className="text-heading-14 text-foreground">Runtime</h2>
              </div>
              <dl className="mt-3 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-copy-13 text-muted">Device</dt>
                  <dd className="text-label-12-mono text-foreground">
                    {model.device || "-"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-copy-13 text-muted">Optimizer</dt>
                  <dd className="text-label-12-mono text-foreground">
                    {model.optimizer || "-"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-copy-13 text-muted">Test loss</dt>
                  <dd className="text-label-12-mono text-foreground">
                    {typeof model.test.loss === "number"
                      ? model.test.loss.toFixed(4)
                      : "-"}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="panel p-4">
              <h2 className="text-heading-14 text-foreground">Label map</h2>
              {model.labelMap && Object.keys(model.labelMap).length > 0 ? (
                <div className="mt-3 space-y-1.5">
                  {Object.entries(model.labelMap).map(([label, index]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between gap-3"
                    >
                      <span className="truncate text-copy-13 capitalize text-muted">
                        {label}
                      </span>
                      <span className="text-label-12-mono text-subtle">
                        {index}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-copy-13 text-muted">
                  No label map for this model.
                </p>
              )}
            </section>

            <Link href="/models" className="btn btn-secondary w-full">
              All models
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      ) : (
        <ClientSnippets
          id={model.id}
          modelPath={model.modelPath}
          target={model.targetColumn}
          hasPlot={model.hasPlot}
        />
      )}
    </div>
  );
}
