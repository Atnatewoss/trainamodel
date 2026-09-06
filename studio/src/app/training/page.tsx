"use client";

import { useState, useEffect, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Cpu,
  Cloud,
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

type Device = "auto" | "cpu" | "cuda" | "mps";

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
  { id: "image-classification", label: "Image Classification", desc: "Classify images" },
  { id: "audio-classification", label: "Audio Classification", desc: "Classify audio" },
];

const optimizers = ["adam", "adamw", "sgd", "rmsprop", "adagrad", "adamax"];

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

  const [samples, setSamples] = useState<DatasetInfo[]>([]);
  const [loaded, setLoaded] = useState<DatasetInfo[]>([]);
  const [selected, setSelected] = useState<DatasetInfo | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [training, setTraining] = useState(false);
  const [logs, setLogs] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/datasets")
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        setSamples(data.samples || []);
        setLoaded(data.loaded || []);
        setSelected((prev) =>
          prev ? prev : data.samples?.[0] || data.loaded?.[0] || null
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const allDatasets = useMemo(
    () => [...loaded, ...samples.map((d) => ({ ...d, type: "sample" as const }))],
    [loaded, samples]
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
    setTraining(true);
    setError(null);
    setLogs("");

    const run: Run = {
      name: selected.name,
      task: task,
      device: device,
      optimizer,
      status: "running",
    };
    setRuns((prev) => [run, ...prev]);

    let accumulated = "";
    const setAccumulated = (v: string) => {
      accumulated = v;
      setLogs(v);
    };

    try {
      const res = await fetch("/api/train", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: selected.filename,
          type: selected.type,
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
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Training failed");
      }

      setAccumulated(data.logs || accumulated);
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
            {allDatasets.length === 0 ? (
              <div className="flex items-center justify-between p-3 rounded-lg bg-surface-raised">
                <div className="flex items-center gap-2 text-xs text-muted">
                  <Database className="w-3.5 h-3.5" />
                  <span>No datasets loaded yet.</span>
                </div>
                <Link
                  href="/datasets"
                  className="flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Load dataset
                </Link>
              </div>
            ) : (
              <>
                <select
                  value={selected?.id ?? ""}
                  onChange={(e) => {
                    const ds = allDatasets.find((d) => d.id === e.target.value);
                    setSelected(ds ?? null);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-colors"
                >
                  {allDatasets.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} — {d.rows?.toLocaleString() ?? "?"} rows ·{" "}
                      {d.type === "loaded" ? "loaded" : "sample"}
                    </option>
                  ))}
                </select>

                {selected && (
                  <div className="p-4 rounded-lg bg-surface-raised space-y-3">
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="flex items-center gap-1.5 text-muted">
                        <Table className="w-3.5 h-3.5" />
                        {split.total.toLocaleString()} rows total
                      </span>
                      {(selected.columns || []).slice(0, 6).map((c) => (
                        <span
                          key={c}
                          className="font-mono text-muted bg-surface px-1.5 py-0.5 rounded"
                        >
                          {c}
                        </span>
                      ))}
                    </div>

                    <div>
                      <p className="text-xs text-muted mb-1.5">Train / Val / Test split</p>
                      <div className="flex h-7 rounded-lg overflow-hidden text-[11px] font-medium text-white">
                        <div
                          className="bg-accent flex items-center justify-center"
                          style={{ width: `${split.total ? (split.nTrain / split.total) * 100 : 0}%` }}
                        >
                          {split.nTrain}
                        </div>
                        <div
                          className="bg-warning flex items-center justify-center"
                          style={{ width: `${split.total ? (split.nVal / split.total) * 100 : 0}%` }}
                        >
                          {split.nVal}
                        </div>
                        <div
                          className="bg-muted flex items-center justify-center"
                          style={{ width: `${split.total ? (split.nTest / split.total) * 100 : 0}%` }}
                        >
                          {split.nTest}
                        </div>
                      </div>
                      <div className="flex justify-between text-[11px] text-muted mt-1">
                        <span>train · {(split.total ? split.nTrain / split.total : 0).toLocaleString(undefined, { style: "percent", maximumFractionDigits: 0 })}</span>
                        <span>val · {(split.total ? split.nVal / split.total : 0).toLocaleString(undefined, { style: "percent", maximumFractionDigits: 0 })}</span>
                        <span>test · {(split.total ? split.nTest / split.total : 0).toLocaleString(undefined, { style: "percent", maximumFractionDigits: 0 })}</span>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>

          <section className="rounded-lg border border-border bg-surface p-4 space-y-4">
            <h2 className="text-sm font-medium">Task Type</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {taskTypes.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTask(t.id)}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    task === t.id
                      ? "border-accent bg-accent/5"
                      : "border-border hover:border-border/80"
                  }`}
                >
                  <p
                    className={`text-sm font-medium ${
                      task === t.id ? "text-accent" : "text-foreground"
                    }`}
                  >
                    {t.label}
                  </p>
                  <p className="text-xs text-muted mt-0.5">{t.desc}</p>
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-lg border border-border bg-surface p-4 space-y-4">
            <h2 className="text-sm font-medium">Compute</h2>
            <div className="flex gap-2">
              {([
                { id: "auto" as const, label: "Auto", icon: Lightning },
                { id: "cpu" as const, label: "CPU", icon: Cpu },
                { id: "cuda" as const, label: "CUDA", icon: Cpu },
                { id: "mps" as const, label: "MPS", icon: Cpu },
              ]).map((d) => {
                const Icon = d.icon;
                return (
                  <button
                    key={d.id}
                    onClick={() => setDevice(d.id)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                      device === d.id
                        ? "border-accent bg-accent/5 text-accent"
                        : "border-border text-muted hover:text-foreground"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {d.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2 p-3 rounded-lg bg-surface-raised text-xs text-muted">
              <Cloud className="w-3.5 h-3.5" />
              <span>
                Remote GPU:{" "}
                <code className="font-mono text-foreground">--remote ssh://...</code>
              </span>
            </div>
          </section>

          <section className="rounded-lg border border-border bg-surface p-4 space-y-4">
            <div className="flex items-center gap-2">
              <Gear className="w-4 h-4 text-muted" />
              <h2 className="text-sm font-medium">Hyperparameters</h2>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {[
                { label: "Epochs", value: epochs, set: setEpochs, step: 1 },
                { label: "Batch Size", value: batchSize, set: setBatchSize, step: 1 },
                { label: "Learning Rate", value: lr, set: setLr, step: "0.0001" },
              ].map((f) => (
                <div key={f.label} className="space-y-1.5">
                  <label className="text-xs text-muted">{f.label}</label>
                  <input
                    type="number"
                    step={f.step}
                    value={f.value}
                    onChange={(e) => f.set(+e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm font-mono focus:outline-none focus:ring-2 focus:ring-accent/40"
                  />
                </div>
              ))}
              {[
                { label: "Val Split", value: valSplit, set: setValSplit, step: 0.05 },
                { label: "Test Split", value: testSplit, set: setTestSplit, step: 0.05 },
              ].map((f) => (
                <div key={f.label} className="space-y-1.5">
                  <label className="text-xs text-muted">{f.label}</label>
                  <input
                    type="number"
                    min={0}
                    max={1}
                    step={f.step}
                    value={f.value}
                    onChange={(e) => f.set(+e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm font-mono focus:outline-none focus:ring-2 focus:ring-accent/40"
                  />
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-lg border border-border bg-surface p-4 space-y-4">
            <div className="flex items-center gap-2">
              <Gear className="w-4 h-4 text-muted" />
              <h2 className="text-sm font-medium">Optimizer</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {optimizers.map((o) => (
                <button
                  key={o}
                  onClick={() => setOptimizer(o)}
                  className={`px-4 py-2 rounded-lg border text-sm font-mono font-medium transition-colors ${
                    optimizer === o
                      ? "border-accent bg-accent/5 text-accent"
                      : "border-border text-muted hover:text-foreground"
                  }`}
                >
                  {o}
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
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm font-mono focus:outline-none focus:ring-2 focus:ring-accent/40"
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
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm font-mono focus:outline-none focus:ring-2 focus:ring-accent/40"
                />
              </div>
            )}
          </section>

          <button
            onClick={startTraining}
            disabled={!selected || training}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              !selected || training
                ? "bg-accent/40 text-white cursor-not-allowed"
                : "bg-accent text-white hover:bg-accent-hover"
            }`}
          >
            {training ? (
              <Spinner className="w-4 h-4 animate-spin" />
            ) : (
              <Play weight="fill" className="w-4 h-4" />
            )}
            {training ? "Training..." : "Start Training"}
          </button>

          {error && (
            <p className="text-sm text-danger bg-danger/10 px-3 py-2 rounded-lg">{error}</p>
          )}
        </div>

        <div className="space-y-4">
          <section className="rounded-lg border border-border bg-surface p-4 space-y-3">
            <h2 className="text-sm font-medium">Training Runs</h2>
            {runs.length === 0 ? (
              <p className="text-xs text-muted p-3 bg-surface-raised rounded-lg">
                No runs yet. Configure and start a training run.
              </p>
            ) : (
              <div className="space-y-2">
                {runs.map((run, i) => (
                  <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-surface-raised">
                    {run.status === "running" && (
                      <Spinner className="w-4 h-4 text-accent shrink-0 animate-spin mt-0.5" />
                    )}
                    {run.status === "done" && (
                      <CheckCircle weight="fill" className="w-4 h-4 text-success shrink-0 mt-0.5" />
                    )}
                    {run.status === "failed" && (
                      <XCircle weight="fill" className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium truncate">{run.name}</p>
                        <span className="text-xs font-mono text-muted shrink-0">{run.optimizer}</span>
                      </div>
                      <p className="text-xs text-muted">
                        {run.task} · {run.device}
                      </p>
                      {run.summary && (
                        <div className="mt-2 text-xs text-muted space-y-0.5">
                          <p className="font-mono">
                            test loss {run.summary.test.loss.toFixed(4)}
                            {run.summary.test.accuracy !== undefined &&
                              ` · acc ${(run.summary.test.accuracy * 100).toFixed(1)}%`}
                          </p>
                          <p className="truncate">{run.summary.model_path}</p>
                          {run.plotUrl && (
                            <Image
                              src={run.plotUrl}
                              alt="Training curves"
                              width={880}
                              height={350}
                              unoptimized
                              className="mt-2 w-full h-auto rounded-lg border border-border bg-background"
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
            <h2 className="text-sm font-medium">Logs</h2>
            <div className="font-mono text-xs text-muted bg-surface-raised rounded-lg p-3 h-64 overflow-auto whitespace-pre-wrap">
              {logs ? (
                logs
              ) : (
                <p className="text-muted/60 mt-2">Waiting for training to start...</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}