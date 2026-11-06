"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Cube,
  Database,
  Package,
  Plus,
  Train,
} from "@phosphor-icons/react";
import { API_BASE, datasets as datasetApi, health, models as modelApi } from "@/lib/api";
import type { DatasetInfo, ModelSummary } from "@/lib/types";
import { formatNumber, testMetric } from "@/lib/model";
import { formatShortDate } from "@/lib/dates";
import {
  EmptyState,
  PageHeader,
  PageSkeleton,
  StatStrip,
  TaskBadge,
} from "@/components/ui";

type ApiState = "checking" | "online" | "offline";

export default function OverviewPage() {
  const [datasets, setDatasets] = useState<DatasetInfo[]>([]);
  const [models, setModels] = useState<ModelSummary[]>([]);
  const [apiState, setApiState] = useState<ApiState>("checking");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    Promise.allSettled([datasetApi.list(), modelApi.list(), health.check()])
      .then(([datasetResult, modelResult, healthResult]) => {
        if (cancelled) return;
        if (datasetResult.status === "fulfilled") {
          setDatasets(datasetResult.value.datasets);
        }
        if (modelResult.status === "fulfilled") {
          setModels(modelResult.value.models);
        }
        setApiState(healthResult.status === "fulfilled" ? "online" : "offline");

        if (datasetResult.status === "rejected" && modelResult.status === "rejected") {
          setError("The API is not reachable. Start it with `tam server` and refresh.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const totalRows = useMemo(
    () => datasets.reduce((sum, dataset) => sum + (dataset.rows || 0), 0),
    [datasets],
  );

  const recentModels = useMemo(
    () =>
      [...models]
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        )
        .slice(0, 5),
    [models],
  );

  const latestDataset = useMemo(
    () =>
      [...datasets].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )[0],
    [datasets],
  );

  if (loading) return <PageSkeleton />;

  const nextStep = !datasets.length
    ? {
        title: "Add your first dataset",
        description: "Upload a file, import from a URL, or pull a dataset from Kaggle.",
        href: "/datasets",
        label: "Add dataset",
      }
    : !models.length
      ? {
          title: "Train a model",
          description: "Pick a dataset, choose a task, and run a local training job.",
          href: "/training",
          label: "Open training",
        }
      : {
          title: "Inspect the newest model",
          description: "Review metrics, training curves, and generated client snippets.",
          href: `/models/${recentModels[0]?.id || ""}`,
          label: "Open model",
        };

  return (
    <div className="page space-y-6">
      <PageHeader
        title="Overview"
        description="Everything on this machine, at a glance. Datasets, trained models, and the API that connects them."
        actions={
          <>
            <Link href="/datasets" className="btn btn-secondary">
              <Plus className="size-4" />
              Add dataset
            </Link>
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
          {
            label: "Datasets",
            value: formatNumber(datasets.length),
            detail: latestDataset ? `latest: ${latestDataset.name}` : "none yet",
          },
          {
            label: "Models",
            value: formatNumber(models.length),
            detail: models.length ? "ready for inference" : "none yet",
          },
          {
            label: "Rows",
            value: totalRows ? totalRows.toLocaleString() : "0",
            detail: "across all datasets",
          },
          {
            label: "API",
            value: apiState === "online" ? "Online" : apiState === "offline" ? "Offline" : "Checking",
            detail: API_BASE.replace(/^https?:\/\//, ""),
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <section className="panel overflow-hidden">
            <div className="panel-header">
              <div>
                <h2 className="text-heading-16 text-foreground">Recent models</h2>
                <p className="mt-0.5 text-copy-12 text-muted">
                  The latest runs on this machine.
                </p>
              </div>
              <Link
                href="/models"
                className="flex items-center gap-1 text-label-13 text-muted transition-colors hover:text-foreground"
              >
                All models
                <ArrowRight className="size-3.5" />
              </Link>
            </div>

            {recentModels.length === 0 ? (
              <EmptyState
                icon={<Package className="size-5" />}
                title="No trained models"
                description="Finish a training run to see its metrics and generated clients here."
                action={
                  <Link href="/training" className="btn btn-primary">
                    <Train className="size-4" />
                    Start training
                  </Link>
                }
              />
            ) : (
              <div>
                {recentModels.map((model) => {
                  const metric = testMetric(model.test);
                  return (
                    <Link
                      key={model.id}
                      href={`/models/${model.id}`}
                      className="row-link grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_120px_110px_auto]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-label-13 capitalize text-foreground">
                            {model.name}
                          </span>
                          <TaskBadge task={model.task} />
                        </div>
                        <p className="mt-0.5 truncate text-label-12-mono text-subtle">
                          {model.id}
                        </p>
                      </div>
                      <div className="hidden sm:block">
                        <p className="text-label-12 text-muted">{metric.label}</p>
                        <p className="text-label-13-mono text-foreground">
                          {metric.value}
                        </p>
                      </div>
                      <div className="hidden sm:block">
                        <p className="text-label-12 text-muted">Trained</p>
                        <p className="text-label-12-mono text-muted">
                          {formatShortDate(model.createdAt)}
                        </p>
                      </div>
                      <ArrowUpRight className="size-4 text-subtle" />
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          <section className="panel overflow-hidden">
            <div className="panel-header">
              <div>
                <h2 className="text-heading-16 text-foreground">Datasets</h2>
                <p className="mt-0.5 text-copy-12 text-muted">
                  Everything available for training.
                </p>
              </div>
              <Link
                href="/datasets"
                className="flex items-center gap-1 text-label-13 text-muted transition-colors hover:text-foreground"
              >
                Manage
                <ArrowRight className="size-3.5" />
              </Link>
            </div>

            {datasets.length === 0 ? (
              <EmptyState
                icon={<Database className="size-5" />}
                title="No datasets yet"
                description="Upload a CSV, import a URL, or use the Kaggle importer."
                action={
                  <Link href="/datasets" className="btn btn-primary">
                    <Plus className="size-4" />
                    Add dataset
                  </Link>
                }
              />
            ) : (
              <div>
                {datasets.slice(0, 5).map((dataset) => (
                  <Link
                    key={dataset.id}
                    href={`/datasets/${dataset.id}`}
                    className="row-link grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_110px_90px_auto]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-label-13 capitalize text-foreground">
                        {dataset.name}
                      </p>
                      <p className="mt-0.5 truncate text-label-12-mono text-subtle">
                        {dataset.filename || dataset.sourcePath}
                      </p>
                    </div>
                    <div className="hidden sm:block">
                      <p className="text-label-12 text-muted">Rows</p>
                      <p className="text-label-13-mono text-foreground">
                        {formatNumber(dataset.rows)}
                      </p>
                    </div>
                    <div className="hidden sm:block">
                      <p className="text-label-12 text-muted">Size</p>
                      <p className="text-label-12-mono text-muted">{dataset.size}</p>
                    </div>
                    <ArrowUpRight className="size-4 text-subtle" />
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="space-y-4">
          <section className="panel p-4">
            <p className="text-label-12 text-muted">Next step</p>
            <h2 className="mt-1.5 text-heading-16 text-foreground">
              {nextStep.title}
            </h2>
            <p className="mt-1 text-copy-13 text-muted">{nextStep.description}</p>
            <Link href={nextStep.href} className="btn btn-primary mt-4 w-full">
              {nextStep.label}
              <ArrowRight className="size-4" />
            </Link>
          </section>

          <section className="panel p-4">
            <div className="flex items-center justify-between">
              <p className="text-label-12 text-muted">Environment</p>
              <span className="chip">
                <span
                  className={
                    apiState === "online"
                      ? "size-1.5 rounded-full bg-success"
                      : apiState === "offline"
                        ? "size-1.5 rounded-full bg-danger"
                        : "size-1.5 rounded-full bg-warning"
                  }
                />
                {apiState}
              </span>
            </div>
            <dl className="mt-3 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-copy-13 text-muted">API endpoint</dt>
                <dd className="truncate text-label-12-mono text-foreground">
                  {API_BASE.replace(/^https?:\/\//, "")}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-copy-13 text-muted">Datasets</dt>
                <dd className="text-label-12-mono text-foreground">~/.tam/datasets</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-copy-13 text-muted">Models</dt>
                <dd className="text-label-12-mono text-foreground">~/.tam/models</dd>
              </div>
            </dl>
          </section>

          <section className="panel overflow-hidden">
            <div className="panel-header">
              <h2 className="text-heading-14 text-foreground">Shortcuts</h2>
            </div>
            <div className="divide-y divide-border">
              {[
                { href: "/models", label: "Inspect models", icon: Cube },
                { href: "/training", label: "Configure a run", icon: Train },
                { href: "/settings", label: "Connection settings", icon: Package },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-label-13 text-muted transition-colors hover:bg-surface-raised hover:text-foreground"
                  >
                    <Icon className="size-4" />
                    <span className="flex-1">{item.label}</span>
                    <ArrowUpRight className="size-3.5 text-subtle" />
                  </Link>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
