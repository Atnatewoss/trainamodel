"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChartLine,
  Check,
  CheckCircle,
  Cpu,
  Database,
  Lightning,
  Play,
  Spinner,
  Sparkle,
  Tag,
  Train,
  XCircle,
} from "@phosphor-icons/react";
import { datasets as datasetApi, training as trainingApi } from "@/lib/api";
import type { DatasetInfo, RunResult } from "@/lib/types";
import { formatNumber, formatTask, testMetric } from "@/lib/model";
import { errorMessage } from "@/lib/errors";
import { useToast } from "@/components/toast/provider";
import {
  EmptyState,
  PageHeader,
  PageSkeleton,
  TaskBadge,
} from "@/components/ui";

type Device = "auto" | "cpu" | "cuda" | "mps";
type RunStatus = "running" | "done" | "failed";

interface Run {
  id: string;
  datasetName: string;
  task: string;
  device: string;
  optimizer: string;
  status: RunStatus;
  summary?: RunResult["summary"];
  error?: string;
  modelId?: string;
  startedAt: string;
}

const taskTypes = [
  { id: "auto", label: "Auto-detect", desc: "Infer from the target column", icon: Sparkle },
  { id: "classification", label: "Classification", desc: "Discrete categories", icon: Tag },
  { id: "regression", label: "Regression", desc: "Continuous values", icon: ChartLine },
];

const devices = [
  { id: "auto" as const, label: "Auto", icon: Lightning },
  { id: "cpu" as const, label: "CPU", icon: Cpu },
  { id: "cuda" as const, label: "CUDA", icon: Cpu },
  { id: "mps" as const, label: "MPS", icon: Cpu },
];

const optimizers = ["adam", "adamw", "sgd", "rmsprop", "adagrad", "adamax"];

function splitPercent(value: number, total: number) {
  if (!total) return 0;
  return Math.max(0, Math.min(100, (value / total) * 100));
}

export default function TrainingPage() {
  const { toast } = useToast();
  const [datasets, setDatasets] = useState<DatasetInfo[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [device, setDevice] = useState<Device>("auto");
  const [task, setTask] = useState("auto");
  const [epochs, setEpochs] = useState(10);
  const [batchSize, setBatchSize] = useState(32);
  const [lr, setLr] = useState(0.001);
  const [optimizer, setOptimizer] = useState("adam");
  const [momentum, setMomentum] = useState(0.9);
  const [weightDecay, setWeightDecay] = useState(0);
  const [valSplit, setValSplit] = useState(0.15);
  const [testSplit, setTestSplit] = useState(0.15);

  const [training, setTraining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);

  useEffect(() => {
    let cancelled = false;
    datasetApi
      .list()
      .then((data) => {
        if (cancelled) return;
        setDatasets(data.datasets);
        const requested =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("dataset")
            : null;
        const next =
          data.datasets.find((dataset) => dataset.id === requested)?.id ||
          data.datasets[0]?.id ||
          "";
        setSelectedId(next);
      })
      .catch((e: Error) => {
        if (!cancelled) setLoadError(e.message || "Could not load datasets.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selected = useMemo(
    () => datasets.find((dataset) => dataset.id === selectedId) || null,
    [datasets, selectedId],
  );

  const split = useMemo(() => {
    const total = selected?.rows ?? 0;
    const nTest = Math.round(total * testSplit);
    const nVal = Math.round(total * valSplit);
    const nTrain = Math.max(0, total - nTest - nVal);
    return { total, nTrain, nVal, nTest };
  }, [selected, testSplit, valSplit]);

  function optimizerKwargs() {
    if (optimizer === "sgd" || optimizer === "rmsprop") {
      return { momentum };
    }
    if (optimizer === "adamw" || optimizer === "adam" || optimizer === "adamax") {
      return weightDecay > 0 ? { weight_decay: weightDecay } : {};
    }
    return {};
  }

  async function startTraining() {
    if (!selected || training) return;

    const runId = `${Date.now()}`;
    const nextRun: Run = {
      id: runId,
      datasetName: selected.name,
      task: task === "auto" ? selected.task || "auto" : task,
      device,
      optimizer,
      status: "running",
      startedAt: new Date().toISOString(),
    };

    setTraining(true);
    setError(null);
    setRuns((current) => [nextRun, ...current]);

    try {
      const data: RunResult = await trainingApi.start({
        dataset_id: selected.id,
        task: task === "auto" ? undefined : task,
        epochs,
        batch_size: batchSize,
        lr,
        optimizer,
        optimizer_kwargs: optimizerKwargs(),
        val_split: valSplit,
        test_split: testSplit,
        device,
      });

      const modelId = (data.summary?.model_path || data.model_dir || "")
        .split(/[\\/]/)
        .pop();

      setRuns((current) =>
        current.map((run) =>
          run.id === runId
            ? {
                ...run,
                status: "done",
                summary: data.summary,
                modelId: modelId || undefined,
              }
            : run,
        ),
      );
      toast(`Training complete: ${selected.name}`, "success");
    } catch (e) {
      const message = errorMessage(e, "Training failed");
      setError(message);
      setRuns((current) =>
        current.map((run) =>
          run.id === runId ? { ...run, status: "failed", error: message } : run,
        ),
      );
      toast(message, "error");
    } finally {
      setTraining(false);
    }
  }

  if (loading) return <PageSkeleton />;

  return (
    <div className="page space-y-6">
      <PageHeader
        title="Training"
        description="Configure a local run and produce a model you can inspect and deploy."
        actions={
          <Link href="/models" className="btn btn-secondary">
            View models
            <ArrowRight className="size-4" />
          </Link>
        }
      />

      {loadError ? (
        <div className="panel border-danger/30 bg-danger-soft px-4 py-3 text-copy-13 text-danger">
          {loadError}
        </div>
      ) : null}

      {datasets.length === 0 ? (
        <section className="panel">
          <EmptyState
            icon={<Database className="size-5" />}
            title="No datasets available"
            description="Add a dataset first, then come back here to configure a training run."
            action={
              <Link href="/datasets" className="btn btn-primary">
                Add dataset
              </Link>
            }
          />
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div className="space-y-4 xl:col-span-2">
            <section className="panel p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-heading-16 text-foreground">Dataset</h2>
                  <p className="mt-0.5 text-copy-12 text-muted">
                    Choose the table or file to train against.
                  </p>
                </div>
                <Link href="/datasets" className="btn btn-ghost btn-sm">
                  Manage
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
                <select
                  value={selectedId}
                  onChange={(event) => setSelectedId(event.target.value)}
                  className="field"
                  aria-label="Training dataset"
                >
                  {datasets.map((dataset) => (
                    <option key={dataset.id} value={dataset.id}>
                      {dataset.name} - {formatNumber(dataset.rows)} rows
                    </option>
                  ))}
                </select>

                {selected ? (
                  <div className="flex items-center gap-2 rounded-md border border-border bg-surface-raised px-3 py-2">
                    <TaskBadge task={selected.task} />
                    <span className="text-label-12-mono text-muted">
                      {selected.columns.length} cols
                    </span>
                    <span className="ml-auto text-label-12-mono text-subtle">
                      {selected.size}
                    </span>
                  </div>
                ) : null}
              </div>
            </section>

            <section className="panel p-4">
              <h2 className="text-heading-16 text-foreground">Task type</h2>
              <p className="mt-0.5 text-copy-12 text-muted">
                Auto-detect reads the target column. Override it when the data is ambiguous.
              </p>

              <div className="mt-3 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Task type">
                {taskTypes.map((item) => {
                  const Icon = item.icon;
                  const active = task === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setTask(item.id)}
                      className={
                        active
                          ? "relative rounded-md border border-accent bg-accent-soft p-3 text-left"
                          : "relative rounded-md border border-border p-3 text-left transition-colors hover:border-border-strong hover:bg-surface-raised"
                      }
                    >
                      <Icon
                        className={
                          active ? "size-4 text-accent" : "size-4 text-muted"
                        }
                      />
                      <p className="mt-2 text-label-13 text-foreground">{item.label}</p>
                      <p className="mt-0.5 text-copy-12 text-muted">{item.desc}</p>
                      {active ? (
                        <Check className="absolute right-3 top-3 size-3.5 text-accent" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="grid gap-4 md:grid-cols-2">
              <section className="panel p-4">
                <h2 className="text-heading-16 text-foreground">Compute</h2>
                <p className="mt-0.5 text-copy-12 text-muted">
                  Pick a device or let TAM choose.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {devices.map((item) => {
                    const Icon = item.icon;
                    const active = device === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setDevice(item.id)}
                        className={
                          active
                            ? "flex items-center gap-2 rounded-md border border-accent bg-accent-soft px-3 py-2 text-label-13 text-accent"
                            : "flex items-center gap-2 rounded-md border border-border px-3 py-2 text-label-13 text-muted transition-colors hover:border-border-strong hover:text-foreground"
                        }
                      >
                        <Icon className="size-4" />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 text-copy-12 text-muted">
                  Training runs synchronously on the API.
                </p>
              </section>

              <section className="panel p-4">
                <h2 className="text-heading-16 text-foreground">Optimization</h2>
                <p className="mt-0.5 text-copy-12 text-muted">
                  Defaults are a reasonable starting point.
                </p>
                <div className="mt-3 space-y-3">
                  <div>
                    <label className="field-label" htmlFor="optimizer">
                      Optimizer
                    </label>
                    <select
                      id="optimizer"
                      value={optimizer}
                      onChange={(event) => setOptimizer(event.target.value)}
                      className="field"
                    >
                      {optimizers.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </div>

                  {optimizer === "sgd" || optimizer === "rmsprop" ? (
                    <div>
                      <label className="field-label" htmlFor="momentum">
                        Momentum
                      </label>
                      <input
                        id="momentum"
                        type="number"
                        step="0.1"
                        min={0}
                        value={momentum}
                        onChange={(event) => setMomentum(Number(event.target.value))}
                        className="field font-mono"
                      />
                    </div>
                  ) : null}

                  {optimizer === "adamw" ? (
                    <div>
                      <label className="field-label" htmlFor="weight-decay">
                        Weight decay
                      </label>
                      <input
                        id="weight-decay"
                        type="number"
                        step="0.001"
                        min={0}
                        value={weightDecay}
                        onChange={(event) => setWeightDecay(Number(event.target.value))}
                        className="field font-mono"
                      />
                    </div>
                  ) : null}
                </div>
              </section>
            </div>

            <section className="panel p-4">
              <h2 className="text-heading-16 text-foreground">Hyperparameters</h2>
              <p className="mt-0.5 text-copy-12 text-muted">
                The split is computed before the run starts.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-5">
                <div>
                  <label className="field-label" htmlFor="epochs">
                    Epochs
                  </label>
                  <input
                    id="epochs"
                    type="number"
                    min={1}
                    step={1}
                    value={epochs}
                    onChange={(event) => setEpochs(Number(event.target.value))}
                    className="field font-mono"
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="batch-size">
                    Batch size
                  </label>
                  <input
                    id="batch-size"
                    type="number"
                    min={1}
                    step={1}
                    value={batchSize}
                    onChange={(event) => setBatchSize(Number(event.target.value))}
                    className="field font-mono"
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="learning-rate">
                    Learning rate
                  </label>
                  <input
                    id="learning-rate"
                    type="number"
                    step="0.0001"
                    min={0}
                    value={lr}
                    onChange={(event) => setLr(Number(event.target.value))}
                    className="field font-mono"
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="val-split">
                    Val split
                  </label>
                  <input
                    id="val-split"
                    type="number"
                    min={0}
                    max={1}
                    step={0.05}
                    value={valSplit}
                    onChange={(event) => setValSplit(Number(event.target.value))}
                    className="field font-mono"
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="test-split">
                    Test split
                  </label>
                  <input
                    id="test-split"
                    type="number"
                    min={0}
                    max={1}
                    step={0.05}
                    value={testSplit}
                    onChange={(event) => setTestSplit(Number(event.target.value))}
                    className="field font-mono"
                  />
                </div>
              </div>
            </section>
          </div>

          <div className="space-y-4">
            <section className="panel sticky top-16 p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-heading-16 text-foreground">Run</h2>
                <span className="chip">
                  <span className="size-1.5 rounded-full bg-success" />
                  ready
                </span>
              </div>

              <div className="mt-4 space-y-3">
                <div className="rounded-md border border-border bg-surface-raised p-3">
                  <p className="text-label-12 text-muted">Dataset</p>
                  <p className="mt-0.5 truncate text-label-13 capitalize text-foreground">
                    {selected?.name || "-"}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-label-12-mono text-muted">
                    <span>{formatNumber(split.total)} rows</span>
                    <span>{selected?.columns.length || 0} columns</span>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-label-12-mono">
                    <span className="text-muted">Train / Val / Test</span>
                    <span className="text-subtle">
                      {formatTask(task === "auto" ? selected?.task : task)}
                    </span>
                  </div>
                  <div className="flex h-2 overflow-hidden rounded-full bg-surface-raised">
                    <div
                      className="bg-accent"
                      style={{ width: `${splitPercent(split.nTrain, split.total)}%` }}
                    />
                    <div
                      className="bg-warning"
                      style={{ width: `${splitPercent(split.nVal, split.total)}%` }}
                    />
                    <div
                      className="bg-subtle"
                      style={{ width: `${splitPercent(split.nTest, split.total)}%` }}
                    />
                  </div>
                  <div className="mt-2 flex justify-between text-label-12-mono text-muted">
                    <span>{formatNumber(split.nTrain)} train</span>
                    <span>{formatNumber(split.nVal)} val</span>
                    <span>{formatNumber(split.nTest)} test</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={startTraining}
                  disabled={!selected || training || valSplit + testSplit >= 1}
                  className="btn btn-primary h-9 w-full"
                >
                  {training ? (
                    <Spinner className="size-4 animate-spin" />
                  ) : (
                    <Play weight="fill" className="size-4" />
                  )}
                  {training ? "Training..." : "Start training"}
                </button>

                {valSplit + testSplit >= 1 ? (
                  <p className="text-copy-12 text-danger">
                    Val and test splits must sum to less than 1.
                  </p>
                ) : null}

                {error ? <p className="text-copy-13 text-danger">{error}</p> : null}

                <p className="text-copy-12 text-muted">
                  A completed run writes its model to{" "}
                  <code className="text-label-12-mono text-foreground">
                    ~/.tam/models
                  </code>
                  .
                </p>
              </div>
            </section>

            <section className="panel overflow-hidden">
              <div className="panel-header">
                <h2 className="text-heading-14 text-foreground">This session</h2>
                <span className="text-label-12-mono text-subtle">
                  {runs.length} run{runs.length === 1 ? "" : "s"}
                </span>
              </div>

              {runs.length === 0 ? (
                <div className="px-4 py-6 text-copy-13 text-muted">
                  Runs started from this tab will appear here.
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {runs.map((run) => {
                    const metric = testMetric(run.summary?.test);
                    return (
                      <div key={run.id} className="flex items-start gap-2.5 px-4 py-3">
                        {run.status === "running" ? (
                          <Spinner className="mt-0.5 size-4 shrink-0 animate-spin text-accent" />
                        ) : run.status === "done" ? (
                          <CheckCircle weight="fill" className="mt-0.5 size-4 shrink-0 text-success" />
                        ) : (
                          <XCircle weight="fill" className="mt-0.5 size-4 shrink-0 text-danger" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-label-13 capitalize text-foreground">
                            {run.datasetName}
                          </p>
                          <p className="mt-0.5 text-label-12-mono text-muted">
                            {run.optimizer} · {run.device} · {formatTask(run.task)}
                          </p>

                          {run.status === "done" ? (
                            <div className="mt-2 flex items-center justify-between gap-2">
                              <span className="text-label-12-mono text-muted">
                                {metric.label} {metric.value}
                              </span>
                              {run.modelId ? (
                                <Link
                                  href={`/models/${run.modelId}`}
                                  className="flex items-center gap-1 text-label-12 text-accent hover:underline"
                                >
                                  Open
                                  <ArrowRight className="size-3" />
                                </Link>
                              ) : null}
                            </div>
                          ) : null}

                          {run.status === "failed" && run.error ? (
                            <p className="mt-1 text-copy-12 text-danger">{run.error}</p>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {runs[0]?.status === "done" && runs[0].modelId ? (
              <section className="panel p-4">
                <p className="text-label-12 text-muted">Run output</p>
                <p className="mt-1 text-copy-13 text-muted">
                  Training finished and the model was saved.
                </p>
                <Link
                  href={`/models/${runs[0].modelId}`}
                  className="btn btn-secondary mt-3 w-full"
                >
                  <Train className="size-4" />
                  Inspect model
                </Link>
              </section>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
