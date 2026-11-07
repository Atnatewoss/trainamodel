"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Cpu,
  Lightning,
  Play,
  Spinner,
  CheckCircle,
  XCircle,
  Database,
  Gear,
  Table,
  Plus,
} from "@phosphor-icons/react";
import { useToast } from "@/components/toast/provider";
import { CopyButton, PlotImage } from "@/components/ui";

type Device = "auto" | "cpu" | "cuda" | "mps";

interface DatasetInfo {
  id: string;
  name: string;
  source_path?: string;
  num_rows: number | null;
  task_type: string | null;
  size_bytes: number;
  columns: string[];
}

type RunStatus = "running" | "done" | "failed";
interface Run {
  name: string;
  task: string;
  device: string;
  optimizer: string;
  status: RunStatus;
  summary?: {
    split: Record<string, number>;
    test: Record<string, number>;
    model_path: string;
  };
  logs?: string;
  error?: string;
  plotUrl?: string;
}

const taskTypes = [
  { id: "auto", label: "Auto-detect", desc: "Let TAM figure it out" },
  { id: "classification", label: "Classification", desc: "Discrete categories" },
  { id: "regression", label: "Regression", desc: "Continuous values" },
];

const optimizers = ["adam", "adamw", "sgd", "rmsprop", "adagrad", "adamax"];

const MAX_HOLDOUT = 0.9;

function clampFraction(value: number, max = MAX_HOLDOUT) {
  return Math.min(Math.max(value, 0), max);
}

function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

export default function TrainingPage() {
  const { toast } = useToast();
  const [device, setDevice] = useState<Device>("auto");
  const [task, setTask] = useState("auto");
  const [epochs, setEpochs] = useState(10);
  const [batchSize, setBatchSize] = useState(32);
  const [lr, setLr] = useState(0.001);
  const [optimizer, setOptimizer] = useState("adam");
  const [momentum, setMomentum] = useState(0.9);
  const [weightDecay, setWeightDecay] = useState(0.0);
  const [valSplit, setValSplit] = useState(0.15);
  const [testSplit, setTestSplit] = useState(0.15);

  const [loaded, setLoaded] = useState<DatasetInfo[]>([]);
  const [selected, setSelected] = useState<DatasetInfo | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [training, setTraining] = useState(false);
  const [logs, setLogs] = useState("");
  const [error, setError] = useState<string | null>(null);
  const logRef = useRef<HTMLPreElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    import("@/lib/api")
      .then(({ datasets }) =>
        datasets.list().then((data: unknown) => {
          const result = data as { datasets?: DatasetInfo[] };
          if (cancelled) return;
          setLoaded(result.datasets || []);
          setSelected((prev) => prev ?? result.datasets?.[0] ?? null);
        })
      )
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const element = logRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [logs]);

  const split = useMemo(() => {
    const total = selected?.num_rows ?? 0;
    const nVal = Math.floor(total * valSplit);
    const nTest = Math.floor(total * testSplit);
    const nTrain = Math.max(0, total - nVal - nTest);
    return {
      total,
      nTrain,
      nVal,
      nTest,
      trainShare: total ? nTrain / total : 0,
      valShare: total ? nVal / total : 0,
      testShare: total ? nTest / total : 0,
    };
  }, [selected, testSplit, valSplit]);

  function updateValSplit(value: number) {
    setValSplit(clampFraction(Math.round(value * 100) / 100, MAX_HOLDOUT - testSplit));
  }

  function updateTestSplit(value: number) {
    setTestSplit(clampFraction(Math.round(value * 100) / 100, MAX_HOLDOUT - valSplit));
  }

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
    setTraining(true);
    setError(null);
    setLogs("");

    const run: Run = {
      name: selected.name,
      task,
      device,
      optimizer,
      status: "running",
    };
    setRuns((prev) => [run, ...prev]);

    try {
      const { training } = await import("@/lib/api");
      const data = await training.start({
        dataset_id: selected.id,
        name: selected.name,
        task,
        epochs,
        batch_size: batchSize,
        lr,
        optimizer,
        optimizer_kwargs: optimizerKwargs(),
        val_split: valSplit,
        test_split: testSplit,
        device,
      });

      setLogs(data.logs || "Training finished, but the server returned no log output.");
      const modelId = (data.summary?.model_path || "").split("/").pop() || "";
      setRuns((prev) =>
        prev.map((r) =>
          r.name === run.name && r.status === "running"
            ? {
                ...r,
                status: "done",
                summary: data.summary,
                logs: data.logs,
                plotUrl: modelId ? `/api/models/${modelId}/plot` : undefined,
              }
            : r
        )
      );
      toast(`Training complete: ${selected.name}`, "success");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Training failed";
      setError(msg);
      setLogs("");
      setRuns((prev) =>
        prev.map((r) =>
          r.name === run.name && r.status === "running"
            ? { ...r, status: "failed", error: msg }
            : r
        )
      );
    } finally {
      setTraining(false);
    }
  }

  return (
    <div className="p-4 lg:p-5 max-w-6xl space-y-5">
      <header>
        <h1 className="text-lg font-semibold tracking-tight">Training</h1>
        <p className="text-muted text-sm mt-1">
          Configure and run model training on a loaded dataset.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <section className="rounded-lg border border-border bg-surface p-4 space-y-4">
            <h2 className="text-sm font-medium">Dataset</h2>
            {loaded.length === 0 ? (
              <div className="flex items-center justify-between gap-3 rounded-lg bg-surface-raised p-3">
                <div className="flex items-center gap-2 text-xs text-muted">
                  <Database className="size-3.5" />
                  <span>No datasets loaded yet.</span>
                </div>
                <Link href="/datasets" className="btn btn-secondary btn-sm">
                  <Plus className="size-3.5" />
                  Load dataset
                </Link>
              </div>
            ) : (
              <>
                <select
                  value={selected?.id ?? ""}
                  onChange={(e) => {
                    const dataset = loaded.find((d) => d.id === e.target.value);
                    setSelected(dataset ?? null);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-colors"
                >
                  {loaded.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} — {d.num_rows?.toLocaleString() ?? "?"} rows
                    </option>
                  ))}
                </select>

                {selected && (
                  <div className="space-y-4 rounded-lg bg-surface-raised p-4">
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="flex items-center gap-1.5 text-muted">
                        <Table className="size-3.5" />
                        {split.total.toLocaleString()} rows total
                      </span>
                      {(selected.columns || []).slice(0, 6).map((column) => (
                        <span
                          key={column}
                          className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-muted"
                        >
                          {column}
                        </span>
                      ))}
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-baseline justify-between gap-2">
                        <p className="text-xs text-muted">Train / Val / Test split</p>
                        <p className="font-mono text-[11px] text-muted" aria-live="polite">
                          {percent(split.trainShare)} / {percent(split.valShare)} /{" "}
                          {percent(split.testShare)}
                        </p>
                      </div>
                      <div
                        className="flex h-7 overflow-hidden rounded-lg border border-border text-[11px] font-medium text-white"
                        role="img"
                        aria-label={`Split: ${split.nTrain} train, ${split.nVal} validation, ${split.nTest} test rows`}
                      >
                        <div
                          className="flex items-center justify-center bg-accent transition-[width] duration-200 ease-out"
                          style={{ width: `${split.trainShare * 100}%` }}
                          title={`Train · ${split.nTrain.toLocaleString()} rows`}
                        >
                          {split.trainShare >= 0.12 ? split.nTrain.toLocaleString() : ""}
                        </div>
                        <div
                          className="flex items-center justify-center bg-warning transition-[width] duration-200 ease-out"
                          style={{ width: `${split.valShare * 100}%` }}
                          title={`Validation · ${split.nVal.toLocaleString()} rows`}
                        >
                          {split.valShare >= 0.12 ? split.nVal.toLocaleString() : ""}
                        </div>
                        <div
                          className="flex items-center justify-center bg-muted transition-[width] duration-200 ease-out"
                          style={{ width: `${split.testShare * 100}%` }}
                          title={`Test · ${split.nTest.toLocaleString()} rows`}
                        >
                          {split.testShare >= 0.12 ? split.nTest.toLocaleString() : ""}
                        </div>
                      </div>
                      <div className="mt-1 flex justify-between text-[11px] text-muted">
                        <span>train · {percent(split.trainShare)}</span>
                        <span>val · {percent(split.valShare)}</span>
                        <span>test · {percent(split.testShare)}</span>
                      </div>
                    </div>

                    {split.total === 0 && (
                      <p className="text-xs text-warning">
                        Row count is unavailable for this dataset, so the split preview cannot
                        be computed.
                      </p>
                    )}

                    <div className="space-y-3 border-t border-border pt-3">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
                        Hold-out sets
                      </p>
                      {[
                        {
                          label: "Validation split",
                          value: valSplit,
                          rows: split.nVal,
                          max: Math.max(0, MAX_HOLDOUT - testSplit),
                          onChange: updateValSplit,
                          hint: "Used to monitor each epoch.",
                        },
                        {
                          label: "Test split",
                          value: testSplit,
                          rows: split.nTest,
                          max: Math.max(0, MAX_HOLDOUT - valSplit),
                          onChange: updateTestSplit,
                          hint: "Held back until the final score.",
                        },
                      ].map((field) => (
                        <div key={field.label} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-3 text-xs">
                            <label className="text-muted" htmlFor={`split-${field.label}`}>
                              {field.label}
                            </label>
                            <span className="font-mono text-foreground">
                              {percent(field.value)} · {field.rows.toLocaleString()} rows
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <input
                              id={`split-${field.label}`}
                              type="range"
                              min={0}
                              max={field.max}
                              step={0.01}
                              value={field.value}
                              onChange={(e) => field.onChange(Number(e.target.value))}
                              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-border accent-accent"
                              aria-label={field.label}
                            />
                            <input
                              type="number"
                              min={0}
                              max={field.max}
                              step={0.05}
                              value={field.value}
                              onChange={(e) => field.onChange(Number(e.target.value))}
                              className="w-20 rounded-lg border border-border bg-background px-2 py-1.5 font-mono text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40"
                              aria-label={`${field.label} fraction`}
                            />
                          </div>
                          <p className="text-[11px] text-muted">{field.hint}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>

          <section className="rounded-lg border border-border bg-surface p-4 space-y-4">
            <h2 className="text-sm font-medium">Task Type</h2>
            <p className="text-xs text-muted">
              Labelled image datasets are detected automatically. Audio and text training are
              not available yet.
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {taskTypes.map((type) => (
                <button
                  key={type.id}
                  type="button"
                  onClick={() => setTask(type.id)}
                  aria-pressed={task === type.id}
                  className={`rounded-lg border p-3 text-left transition-colors ${
                    task === type.id
                      ? "border-accent bg-accent/5"
                      : "border-border bg-surface hover:bg-surface-raised"
                  }`}
                >
                  <p
                    className={`text-sm font-medium ${
                      task === type.id ? "text-accent" : "text-foreground"
                    }`}
                  >
                    {type.label}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">{type.desc}</p>
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-lg border border-border bg-surface p-4 space-y-4">
            <h2 className="text-sm font-medium">Compute</h2>
            <div className="flex flex-wrap gap-2">
              {[
                { id: "auto" as const, label: "Auto", icon: Lightning },
                { id: "cpu" as const, label: "CPU", icon: Cpu },
                { id: "cuda" as const, label: "CUDA", icon: Cpu },
                { id: "mps" as const, label: "MPS", icon: Cpu },
              ].map((option) => {
                const Icon = option.icon;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setDevice(option.id)}
                    aria-pressed={device === option.id}
                    className={`btn btn-secondary ${device === option.id ? "btn-selected" : ""}`}
                  >
                    <Icon className="size-4" />
                    {option.label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted">
              Training runs on this machine. Auto selects CUDA or MPS when the local runtime
              exposes one.
            </p>
          </section>

          <section className="rounded-lg border border-border bg-surface p-4 space-y-4">
            <div className="flex items-center gap-2">
              <Gear className="size-4 text-muted" />
              <h2 className="text-sm font-medium">Hyperparameters</h2>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {[
                { label: "Epochs", value: epochs, set: setEpochs, step: 1 },
                { label: "Batch Size", value: batchSize, set: setBatchSize, step: 1 },
                { label: "Learning Rate", value: lr, set: setLr, step: "0.0001" },
              ].map((field) => (
                <div key={field.label} className="space-y-1.5">
                  <label className="text-xs text-muted">{field.label}</label>
                  <input
                    type="number"
                    step={field.step}
                    value={field.value}
                    onChange={(e) => field.set(+e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40"
                  />
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-lg border border-border bg-surface p-4 space-y-4">
            <div className="flex items-center gap-2">
              <Gear className="size-4 text-muted" />
              <h2 className="text-sm font-medium">Optimizer</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {optimizers.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setOptimizer(option)}
                  aria-pressed={optimizer === option}
                  className={`btn btn-secondary font-mono ${
                    optimizer === option ? "btn-selected" : ""
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>

            {(optimizer === "sgd" || optimizer === "rmsprop") && (
              <div className="max-w-48 space-y-1.5">
                <label className="text-xs text-muted">Momentum</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={momentum}
                  onChange={(e) => setMomentum(+e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40"
                />
              </div>
            )}

            {optimizer === "adamw" && (
              <div className="max-w-48 space-y-1.5">
                <label className="text-xs text-muted">Weight Decay</label>
                <input
                  type="number"
                  step="0.001"
                  min={0}
                  value={weightDecay}
                  onChange={(e) => setWeightDecay(+e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40"
                />
              </div>
            )}
          </section>

          <button
            type="button"
            onClick={startTraining}
            disabled={!selected || training}
            className="btn btn-primary btn-lg"
          >
            {training ? (
              <Spinner className="size-4 animate-spin" />
            ) : (
              <Play weight="fill" className="size-4" />
            )}
            {training ? "Training..." : "Start Training"}
          </button>

          {error && (
            <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>
          )}
        </div>

        <div className="space-y-4">
          <section className="rounded-lg border border-border bg-surface p-4 space-y-3">
            <h2 className="text-sm font-medium">Training Runs</h2>
            {runs.length === 0 ? (
              <p className="rounded-lg bg-surface-raised p-3 text-xs text-muted">
                No runs yet. Configure and start a training run.
              </p>
            ) : (
              <div className="space-y-2">
                {runs.map((run, index) => (
                  <div
                    key={`${run.name}-${index}`}
                    className="flex items-start gap-3 rounded-lg bg-surface-raised p-3"
                  >
                    {run.status === "running" && (
                      <Spinner className="mt-0.5 size-4 shrink-0 animate-spin text-accent" />
                    )}
                    {run.status === "done" && (
                      <CheckCircle weight="fill" className="mt-0.5 size-4 shrink-0 text-success" />
                    )}
                    {run.status === "failed" && (
                      <XCircle weight="fill" className="mt-0.5 size-4 shrink-0 text-danger" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-medium">{run.name}</p>
                        <span className="shrink-0 font-mono text-xs text-muted">
                          {run.optimizer}
                        </span>
                      </div>
                      <p className="text-xs text-muted">
                        {run.task} · {run.device}
                      </p>
                      {run.summary && (
                        <div className="mt-2 space-y-0.5 text-xs text-muted">
                          <p className="font-mono">
                            test loss {run.summary.test.loss.toFixed(4)}
                            {run.summary.test.accuracy !== undefined &&
                              ` · acc ${(run.summary.test.accuracy * 100).toFixed(1)}%`}
                          </p>
                          <p className="truncate">{run.summary.model_path}</p>
                          {run.plotUrl && (
                            <PlotImage
                              src={run.plotUrl}
                              alt="Training curves"
                              className="mt-2 w-full"
                            />
                          )}
                        </div>
                      )}
                      {run.error && <p className="mt-2 text-xs text-danger">{run.error}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-lg border border-border bg-surface p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-medium">Logs</h2>
                {training && <Spinner className="size-3.5 animate-spin text-accent" />}
              </div>
              {logs && <CopyButton text={logs} label="Copy logs" className="btn-sm" />}
            </div>
            <pre
              ref={logRef}
              className="h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-surface-raised p-3 font-mono text-xs text-muted"
            >
              {logs || (
                <span className="text-muted/70">
                  {training
                    ? "Training is running. Logs appear when the run finishes."
                    : "Logs from the next run will appear here."}
                </span>
              )}
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
}
