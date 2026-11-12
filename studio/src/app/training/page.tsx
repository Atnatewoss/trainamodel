"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle,
  CloudArrowUp,
  Cpu,
  Database,
  Gear,
  GitBranch,
  Lightning,
  Play,
  Plus,
  Snowflake,
  Sparkle,
  Spinner,
  Table,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react";
import { useToast } from "@/components/toast/provider";
import { CopyButton, PageHeader, PlotImage } from "@/components/ui";
import { SearchSelect } from "@/components/search-select";
import { HuggingFaceModelImport } from "@/components/huggingface-model-import";
import type {
  DatasetInfo,
  ModelSummary,
  RemoteHardware,
  RemoteJob,
  RemoteJobStatus,
  RemoteLimits,
  RemoteProvider,
} from "@/lib/types";

type Device = "auto" | "cpu" | "cuda" | "mps";
type InitMode = "scratch" | "finetune";
type ComputeTarget = "local" | "remote";
type StepId = "data" | "approach" | "configure" | "review";
type RunStatus = "running" | "done" | "failed";

const REMOTE_TERMINAL: RemoteJobStatus[] = ["completed", "failed", "cancelled", "timed_out"];

const PROVIDER_LABELS: Record<string, string> = { huggingface: "Hugging Face" };

const CREDENTIAL_SOURCES: Record<string, string> = {
  env: "environment variable",
  settings: "Studio Settings",
  "huggingface-cli": "hf auth login",
};

interface Run {
  id: string;
  name: string;
  task: string;
  device: string;
  optimizer: string;
  initMode: InitMode;
  baseModelId?: string | null;
  target?: ComputeTarget;
  provider?: string;
  hardware?: string;
  remoteStatus?: string;
  status: RunStatus;
  summary?: {
    split: Record<string, number>;
    test: Record<string, number | null>;
    model_path: string;
  };
  duration?: number;
  logs?: string;
  error?: string;
  plotUrl?: string;
}

interface TrainingResponse {
  duration?: number;
  logs?: string;
  summary?: {
    split?: Record<string, number>;
    test?: Record<string, number | null>;
    model_path?: string;
  };
}

const steps: Array<{ id: StepId; label: string; hint: string }> = [
  { id: "data", label: "Data", hint: "Dataset and splits" },
  { id: "approach", label: "Approach", hint: "Scratch or fine-tune" },
  { id: "configure", label: "Configure", hint: "Task and hyperparameters" },
  { id: "review", label: "Review", hint: "Check and run" },
];

const taskTypes = [
  { id: "auto", label: "Auto-detect", desc: "Let TAM infer the target" },
  { id: "classification", label: "Classification", desc: "Discrete categories" },
  { id: "regression", label: "Regression", desc: "Continuous values" },
];

const optimizers = ["adam", "adamw", "sgd", "rmsprop", "adagrad", "adamax"];

const MODE_PRESETS: Record<
  InitMode,
  { epochs: number; lr: number; optimizer: string; weightDecay: number }
> = {
  scratch: { epochs: 10, lr: 0.001, optimizer: "adam", weightDecay: 0 },
  finetune: { epochs: 4, lr: 0.0001, optimizer: "adamw", weightDecay: 0.01 },
};

const trainingModes: Array<{
  id: InitMode;
  label: string;
  desc: string;
  icon: typeof Sparkle;
}> = [
  {
    id: "scratch",
    label: "From scratch",
    desc: "Random weights. Learn everything from this dataset.",
    icon: Sparkle,
  },
  {
    id: "finetune",
    label: "Fine-tune",
    desc: "Warm-start from a checkpoint and adapt it to this data.",
    icon: GitBranch,
  },
];

const MAX_HOLDOUT = 0.9;

function clampFraction(value: number, max = MAX_HOLDOUT) {
  return Math.min(Math.max(value, 0), max);
}

function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function SplitField({
  label,
  value,
  rows,
  color,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  rows: number;
  color: string;
  disabled?: boolean;
  onChange?: (value: number) => void;
}) {
  return (
    <div className="min-w-0 rounded-md border border-border bg-surface-raised px-2.5 py-2">
      <p className="text-label-12 text-muted">{label}</p>
      <div className="mt-1 flex items-baseline gap-0.5">
        {onChange && !disabled ? (
          <input
            type="number"
            min={0}
            max={100}
            step={1}
            value={Math.round(value * 100)}
            onChange={(event) => onChange(Number(event.target.value) / 100)}
            aria-label={`${label} split percentage`}
            className="min-w-0 w-full bg-transparent font-mono text-heading-20 text-foreground outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          />
        ) : (
          <span className="font-mono text-heading-20 text-foreground">
            {Math.round(value * 100)}
          </span>
        )}
        <span className="text-label-13-mono text-muted">%</span>
      </div>
      <p className="mt-0.5 flex items-center gap-1.5 text-label-12-mono text-subtle">
        <span className={`size-1.5 rounded-full ${color}`} aria-hidden="true" />
        {rows.toLocaleString()} rows
      </p>
    </div>
  );
}

function ReviewRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border py-2 last:border-0">
      <dt className="text-label-13 text-muted">{label}</dt>
      <dd className="min-w-0 truncate text-right text-label-13 text-foreground">{value}</dd>
    </div>
  );
}

export default function TrainingPage() {
  const { toast } = useToast();

  const [step, setStep] = useState<StepId>("data");
  const [maxStep, setMaxStep] = useState(0);

  const [device, setDevice] = useState<Device>("auto");
  const [compute, setCompute] = useState<ComputeTarget>("local");
  const [providers, setProviders] = useState<RemoteProvider[]>([]);
  const [remoteLimits, setRemoteLimits] = useState<RemoteLimits | null>(null);
  const [providerName, setProviderName] = useState("");
  const [hardwareOptions, setHardwareOptions] = useState<RemoteHardware[]>([]);
  const [hardware, setHardware] = useState("");
  const [hardwareError, setHardwareError] = useState<string | null>(null);
  const [timeoutMinutes, setTimeoutMinutes] = useState(60);
  const [task, setTask] = useState("auto");
  const [epochs, setEpochs] = useState(10);
  const [batchSize, setBatchSize] = useState(32);
  const [lr, setLr] = useState(0.001);
  const [optimizer, setOptimizer] = useState("adam");
  const [momentum, setMomentum] = useState(0.9);
  const [weightDecay, setWeightDecay] = useState(0);
  const [valSplit, setValSplit] = useState(0.15);
  const [testSplit, setTestSplit] = useState(0.15);
  const [initMode, setInitMode] = useState<InitMode>("scratch");
  const [baseModelId, setBaseModelId] = useState("");
  const [freezeBackbone, setFreezeBackbone] = useState(false);

  const [loaded, setLoaded] = useState<DatasetInfo[]>([]);
  const [selected, setSelected] = useState<DatasetInfo | null>(null);
  const [baseModels, setBaseModels] = useState<ModelSummary[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [training, setTraining] = useState(false);
  const [logs, setLogs] = useState("");
  const [error, setError] = useState<string | null>(null);
  const logRef = useRef<HTMLPreElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    import("@/lib/api")
      .then(({ datasets }) =>
        datasets.list().then((data) => {
          if (cancelled) return;
          const list = data.datasets || [];
          setLoaded(list);
          setSelected((previous) => previous ?? list[0] ?? null);
        })
      )
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const loadBaseModels = useCallback(async () => {
    const { models } = await import("@/lib/api");
    const data = await models.list();
    const list = data.models || [];
    setBaseModels(list);
    return list;
  }, []);

  useEffect(() => {
    loadBaseModels().catch(() => {});
  }, [loadBaseModels]);

  useEffect(() => {
    let cancelled = false;
    import("@/lib/api")
      .then(({ remote }) => remote.providers())
      .then((data) => {
        if (cancelled) return;
        setProviders(data.providers);
        setRemoteLimits(data.limits);
        setProviderName((current) => current || data.providers[0]?.name || "");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!providerName) return;
    let cancelled = false;
    import("@/lib/api")
      .then(({ remote }) => remote.hardware(providerName))
      .then((data) => {
        if (cancelled) return;
        setHardwareOptions(data.hardware);
        setHardwareError(null);
        setHardware((current) =>
          data.hardware.some((option) => option.name === current) ? current : ""
        );
      })
      .catch((cause) => {
        if (cancelled) return;
        setHardwareOptions([]);
        setHardware("");
        setHardwareError(cause instanceof Error ? cause.message : "Could not load hardware");
      });
    return () => {
      cancelled = true;
    };
  }, [providerName]);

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
    if (!Number.isFinite(value)) return;
    setValSplit(clampFraction(Math.round(value * 100) / 100, MAX_HOLDOUT - testSplit));
  }

  function updateTestSplit(value: number) {
    if (!Number.isFinite(value)) return;
    setTestSplit(clampFraction(Math.round(value * 100) / 100, MAX_HOLDOUT - valSplit));
  }

  const datasetOptions = loaded.map((dataset) => ({
    value: dataset.id,
    label: dataset.name,
    description:
      [dataset.task, dataset.columns?.length ? `${dataset.columns.length} columns` : null]
        .filter(Boolean)
        .join(" · ") || undefined,
    meta: dataset.num_rows != null ? `${dataset.num_rows.toLocaleString()} rows` : undefined,
  }));

  const baseOptions = baseModels
    .filter((model) => model.hasModel)
    .map((model) => ({
      value: model.id,
      label: model.name,
      description: [model.modelClass, model.task].filter(Boolean).join(" · "),
      meta: model.hfModelId
        ? "HF · fine-tunable"
        : model.initMode === "finetune"
          ? "fine-tuned"
          : `${model.epochs} ep`,
    }));

  function selectMode(mode: InitMode) {
    setInitMode(mode);
    const preset = MODE_PRESETS[mode];
    setEpochs(preset.epochs);
    setLr(preset.lr);
    setOptimizer(preset.optimizer);
    setWeightDecay(preset.weightDecay);
    if (mode === "scratch") {
      setBaseModelId("");
      setFreezeBackbone(false);
    }
  }

  async function handleHfDownloaded(hfId: string) {
    const list = await loadBaseModels();
    const match = list.find((model) => model.hfModelId === hfId && model.hasModel);
    if (match) {
      setInitMode("finetune");
      setBaseModelId(match.id);
      toast("Loaded as a fine-tuning base", "success");
    } else {
      toast("Snapshot saved on the Models page. It is not a TAM checkpoint.", "info");
    }
  }

  const missingBase = initMode === "finetune" && !baseModelId;
  const hyperValid = epochs >= 1 && batchSize >= 1 && lr > 0;

  const activeProvider = providers.find((provider) => provider.name === providerName) ?? null;
  const credentialReady =
    activeProvider !== null &&
    (activeProvider.credential === null || activeProvider.credential.configured);
  const maxTimeoutMinutes = remoteLimits
    ? Math.max(1, Math.floor(remoteLimits.max_timeout_seconds / 60))
    : 360;
  const timeoutValid = timeoutMinutes >= 1 && timeoutMinutes <= maxTimeoutMinutes;
  const computeValid =
    compute === "local" || (Boolean(activeProvider) && credentialReady && timeoutValid);
  const canStart =
    Boolean(selected) && !training && !missingBase && hyperValid && computeValid;

  const currentIndex = steps.findIndex((item) => item.id === step);

  const canAdvance =
    step === "data"
      ? Boolean(selected)
      : step === "approach"
        ? !missingBase
        : step === "configure"
          ? hyperValid && computeValid
          : canStart;

  function goTo(id: StepId) {
    const index = steps.findIndex((item) => item.id === id);
    if (index > maxStep) return;
    setStep(id);
  }

  function nextStep() {
    if (!canAdvance || currentIndex >= steps.length - 1) return;
    const target = steps[currentIndex + 1];
    setStep(target.id);
    setMaxStep((value) => Math.max(value, currentIndex + 1));
  }

  function previousStep() {
    if (currentIndex <= 0) return;
    setStep(steps[currentIndex - 1].id);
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

  async function waitForRemoteJob(jobId: string, runId: string): Promise<RemoteJob> {
    const { remote } = await import("@/lib/api");
    for (;;) {
      const job = await remote.get(jobId);
      setRuns((previous) =>
        previous.map((item) => (item.id === runId ? { ...item, remoteStatus: job.status } : item))
      );
      if (REMOTE_TERMINAL.includes(job.status)) return job;
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }

  async function startTraining() {
    if (!selected || training || missingBase || !computeValid) return;
    setTraining(true);
    setError(null);
    setLogs("");

    const runId = `${Date.now()}`;
    const run: Run = {
      id: runId,
      name: selected.name,
      task,
      device: compute === "remote" ? providerName : device,
      optimizer,
      initMode,
      baseModelId: initMode === "finetune" ? baseModelId : null,
      target: compute,
      provider: compute === "remote" ? providerName : undefined,
      hardware: compute === "remote" ? hardware || undefined : undefined,
      status: "running",
    };
    setRuns((previous) => [run, ...previous]);

    try {
      const { models, training: trainingApi, remote } = await import("@/lib/api");

      if (compute === "remote") {
        const job = await remote.submit({
          dataset_id: selected.id,
          provider: providerName,
          hardware: hardware || null,
          timeout_seconds: Math.round(timeoutMinutes * 60),
          name: selected.name,
          task,
          epochs,
          batch_size: batchSize,
          lr,
          optimizer,
          optimizer_kwargs: optimizerKwargs(),
          val_split: valSplit,
          test_split: testSplit,
          init_mode: initMode,
          base_model_id: initMode === "finetune" ? baseModelId : null,
          freeze_backbone: initMode === "finetune" ? freezeBackbone : false,
        });
        const final = await waitForRemoteJob(job.id, runId);
        if (final.status !== "completed") {
          throw new Error(final.error || `Remote job ${final.status.replace("_", " ")}`);
        }
        const jobLogs = await remote.logs(job.id).catch(() => ({ logs: "" }));
        setLogs(jobLogs.logs || "Remote job finished without log output.");
        const modelId = final.result?.model_id || final.model_id || "";
        const detail = modelId ? await models.get(modelId).catch(() => null) : null;
        setRuns((previous) =>
          previous.map((item) =>
            item.id === runId
              ? {
                  ...item,
                  status: "done",
                  summary: {
                    split: {},
                    test: detail?.test ?? {},
                    model_path: final.result?.model_dir || modelId,
                  },
                  logs: jobLogs.logs,
                  plotUrl: modelId ? models.getPlotUrl(modelId) : undefined,
                }
              : item
          )
        );
        toast(`Remote training complete: ${selected.name}`, "success");
        loadBaseModels().catch(() => {});
        return;
      }

      const data = (await trainingApi.start({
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
        init_mode: initMode,
        base_model_id: initMode === "finetune" ? baseModelId : null,
        freeze_backbone: initMode === "finetune" ? freezeBackbone : false,
      })) as TrainingResponse;

      setLogs(data.logs || "Training finished, but the server returned no log output.");
      const modelId = (data.summary?.model_path || "").split("/").pop() || "";
      setRuns((previous) =>
        previous.map((item) =>
          item.id === runId
            ? {
                ...item,
                status: "done",
                duration: data.duration,
                summary: data.summary
                  ? {
                      split: data.summary.split || {},
                      test: data.summary.test || {},
                      model_path: data.summary.model_path || "",
                    }
                  : undefined,
                logs: data.logs,
                plotUrl: modelId ? models.getPlotUrl(modelId) : undefined,
              }
            : item
        )
      );
      toast(`Training complete: ${selected.name}`, "success");
      loadBaseModels().catch(() => {});
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Training failed";
      setError(message);
      setLogs("");
      setRuns((previous) =>
        previous.map((item) =>
          item.id === runId ? { ...item, status: "failed", error: message } : item
        )
      );
    } finally {
      setTraining(false);
    }
  }

  return (
    <div className="page space-y-5">
      <PageHeader
        kicker="Workspace"
        title="Training"
        description="Train from scratch or fine-tune a checkpoint on this machine or a remote provider."
      />

      <ol className="grid grid-cols-4 gap-1.5" aria-label="Training steps">
        {steps.map((item, index) => {
          const active = item.id === step;
          const complete = index < currentIndex;
          const reachable = index <= maxStep;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => goTo(item.id)}
                disabled={!reachable}
                aria-current={active ? "step" : undefined}
                className={`flex w-full items-center gap-2 rounded-md border px-2.5 py-2 text-left transition-colors disabled:cursor-not-allowed ${
                  active
                    ? "border-accent bg-accent/5"
                    : complete
                      ? "border-border bg-surface hover:bg-surface-raised"
                      : "border-border bg-surface"
                } ${reachable ? "" : "opacity-50"}`}
              >
                <span
                  className={`flex size-5 shrink-0 items-center justify-center rounded-full border text-label-12-mono ${
                    active
                      ? "border-accent text-accent"
                      : complete
                        ? "border-success text-success"
                        : "border-border-strong text-muted"
                  }`}
                  aria-hidden="true"
                >
                  {complete ? <Check weight="bold" className="size-3" /> : index + 1}
                </span>
                <span className="min-w-0">
                  <span
                    className={`block truncate text-label-13 ${
                      active ? "text-accent" : "text-foreground"
                    }`}
                  >
                    {item.label}
                  </span>
                  <span className="hidden truncate text-label-12 text-muted sm:block">
                    {item.hint}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {step === "data" ? (
        <section className="panel" aria-labelledby="step-data">
          <div className="panel-header">
            <div>
              <h2 id="step-data" className="text-heading-16 text-foreground">
                Data and splits
              </h2>
              <p className="mt-0.5 text-copy-13 text-muted">
                Pick the dataset, then decide how much to hold back for validation and the final score.
              </p>
            </div>
            {selected ? (
              <span className="shrink-0 text-label-12-mono text-muted">
                {split.total.toLocaleString()} rows
              </span>
            ) : null}
          </div>

          <div className="panel-body space-y-4">
            {loaded.length === 0 ? (
              <div className="flex items-center justify-between gap-3 rounded-md bg-surface-raised p-3">
                <div className="flex items-center gap-2 text-copy-13 text-muted">
                  <Database className="size-4" />
                  <span>No datasets loaded yet.</span>
                </div>
                <Link href="/datasets" className="btn btn-secondary btn-sm">
                  <Plus className="size-3.5" />
                  Load dataset
                </Link>
              </div>
            ) : (
              <>
                <SearchSelect
                  id="training-dataset"
                  ariaLabel="Dataset"
                  options={datasetOptions}
                  value={selected?.id ?? ""}
                  onChange={(id) =>
                    setSelected(loaded.find((dataset) => dataset.id === id) ?? null)
                  }
                  placeholder="Search datasets…"
                  emptyMessage="No datasets match."
                />

                {selected ? (
                  <>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="flex items-center gap-1.5 text-label-13 text-muted">
                        <Table className="size-3.5" />
                        {selected.num_rows?.toLocaleString() ?? "?"} rows
                      </span>
                      {(selected.columns || []).slice(0, 8).map((column) => (
                        <span
                          key={column}
                          className="rounded border border-border bg-surface-raised px-1.5 py-0.5 text-label-12-mono text-muted"
                        >
                          {column}
                        </span>
                      ))}
                      {(selected.columns?.length ?? 0) > 8 ? (
                        <span className="text-label-12-mono text-subtle">
                          +{(selected.columns?.length ?? 0) - 8} more
                        </span>
                      ) : null}
                    </div>

                    <div className="space-y-2">
                      <div
                        className="flex h-6 overflow-hidden rounded-md border border-border"
                        role="img"
                        aria-label={`Split: ${split.nTrain} train, ${split.nVal} validation, ${split.nTest} test rows`}
                      >
                        <div
                          className="bg-accent transition-[width] duration-200 ease-out"
                          style={{ width: `${split.trainShare * 100}%` }}
                          title={`Train · ${split.nTrain.toLocaleString()} rows`}
                        />
                        <div
                          className="bg-warning transition-[width] duration-200 ease-out"
                          style={{ width: `${split.valShare * 100}%` }}
                          title={`Validation · ${split.nVal.toLocaleString()} rows`}
                        />
                        <div
                          className="bg-muted transition-[width] duration-200 ease-out"
                          style={{ width: `${split.testShare * 100}%` }}
                          title={`Test · ${split.nTest.toLocaleString()} rows`}
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <SplitField
                          label="Train"
                          value={split.trainShare}
                          rows={split.nTrain}
                          color="bg-accent"
                          disabled
                        />
                        <SplitField
                          label="Validation"
                          value={valSplit}
                          rows={split.nVal}
                          color="bg-warning"
                          onChange={updateValSplit}
                        />
                        <SplitField
                          label="Test"
                          value={testSplit}
                          rows={split.nTest}
                          color="bg-muted"
                          onChange={updateTestSplit}
                        />
                      </div>
                      <p className="text-copy-12 text-muted">
                        Validation monitors each epoch; test is held back until the final score.
                        Train is whatever remains, with at least 10% kept for training.
                      </p>
                      {split.total === 0 ? (
                        <p className="text-copy-12 text-warning">
                          Row count is unavailable, so the split preview cannot be computed.
                        </p>
                      ) : null}
                    </div>
                  </>
                ) : null}
              </>
            )}
          </div>
        </section>
      ) : null}

      {step === "approach" ? (
        <section className="panel" aria-labelledby="step-approach">
          <div className="panel-header">
            <div>
              <h2 id="step-approach" className="text-heading-16 text-foreground">
                Approach
              </h2>
              <p className="mt-0.5 text-copy-13 text-muted">
                Start from random weights, or adapt a checkpoint you already have.
              </p>
            </div>
          </div>

          <div className="panel-body space-y-4">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {trainingModes.map((mode) => {
                const Icon = mode.icon;
                const active = initMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => selectMode(mode.id)}
                    aria-pressed={active}
                    className={`rounded-md border p-3 text-left transition-colors ${
                      active
                        ? "border-accent bg-accent/5"
                        : "border-border bg-surface hover:bg-surface-raised"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon
                        className={`size-4 ${active ? "text-accent" : "text-muted"}`}
                        weight={active ? "fill" : "regular"}
                      />
                      <span
                        className={`text-label-14 ${active ? "text-accent" : "text-foreground"}`}
                      >
                        {mode.label}
                      </span>
                    </span>
                    <span className="mt-1 block text-copy-12 text-muted">{mode.desc}</span>
                  </button>
                );
              })}
            </div>

            {initMode === "finetune" ? (
              <div className="space-y-3 rounded-md bg-surface-raised p-3">
                <div className="space-y-1.5">
                  <label className="text-label-12 text-muted" htmlFor="training-base-model">
                    Base checkpoint
                  </label>
                  {baseOptions.length === 0 ? (
                    <p className="rounded-md border border-border bg-surface px-3 py-2 text-copy-13 text-muted">
                      No trainable checkpoints yet. Train a model from scratch, or download a
                      TAM-compatible checkpoint from Hugging Face below.
                    </p>
                  ) : (
                    <SearchSelect
                      id="training-base-model"
                      ariaLabel="Base checkpoint"
                      options={baseOptions}
                      value={baseModelId}
                      onChange={setBaseModelId}
                      placeholder="Search trained models…"
                      emptyMessage="No checkpoints match."
                    />
                  )}
                  <p className="text-copy-12 text-muted">
                    Weights transfer where shapes match; the output head is re-initialized when
                    the label space changes. The base checkpoint is never overwritten.
                  </p>
                </div>

                <HuggingFaceModelImport onDownloaded={handleHfDownloaded} />

                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={freezeBackbone}
                    onChange={(event) => setFreezeBackbone(event.target.checked)}
                    className="mt-0.5 size-3.5 accent-accent"
                  />
                  <span>
                    <span className="flex items-center gap-1.5 text-label-13 text-foreground">
                      <Snowflake className="size-3.5 text-muted" />
                      Freeze backbone
                    </span>
                    <span className="mt-0.5 block text-copy-12 text-muted">
                      Train only the output head. Faster and safer on small datasets.
                    </span>
                  </span>
                </label>

                <p className="text-copy-12 text-muted">
                  Fine-tuning uses a lower learning rate for the backbone, a linear warmup, and
                  cosine decay. The defaults in the next step are tuned for this mode.
                </p>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {step === "configure" ? (
        <div className="space-y-4">
          <section className="panel" aria-labelledby="step-configure">
            <div className="panel-header">
              <h2 id="step-configure" className="text-heading-16 text-foreground">
                Task and compute
              </h2>
            </div>
            <div className="panel-body space-y-4">
              <div>
                <p className="mb-1.5 text-label-12 text-muted">Task type</p>
                <div className="grid grid-cols-3 gap-2">
                  {taskTypes.map((type) => (
                    <button
                      key={type.id}
                      type="button"
                      onClick={() => setTask(type.id)}
                      aria-pressed={task === type.id}
                      className={`rounded-md border p-2.5 text-left transition-colors ${
                        task === type.id
                          ? "border-accent bg-accent/5"
                          : "border-border bg-surface hover:bg-surface-raised"
                      }`}
                    >
                      <p
                        className={`text-label-13 ${
                          task === type.id ? "text-accent" : "text-foreground"
                        }`}
                      >
                        {type.label}
                      </p>
                      <p className="mt-0.5 text-copy-12 text-muted">{type.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-label-12 text-muted">Compute</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setCompute("local")}
                    aria-pressed={compute === "local"}
                    className={`btn btn-secondary ${compute === "local" ? "btn-selected" : ""}`}
                  >
                    <Cpu className="size-4" />
                    This machine
                  </button>
                  {providers.map((provider) => (
                    <button
                      key={provider.name}
                      type="button"
                      onClick={() => {
                        setCompute("remote");
                        setProviderName(provider.name);
                      }}
                      aria-pressed={compute === "remote" && providerName === provider.name}
                      className={`btn btn-secondary ${
                        compute === "remote" && providerName === provider.name ? "btn-selected" : ""
                      }`}
                    >
                      <CloudArrowUp className="size-4" />
                      {PROVIDER_LABELS[provider.name] ?? provider.name}
                    </button>
                  ))}
                </div>

                {providers.length === 0 ? (
                  <p className="mt-2 text-copy-12 text-muted">
                    No remote providers are registered on this server. Install the{" "}
                    <code className="rounded bg-surface-raised px-1.5 py-0.5 text-foreground">
                      integrations
                    </code>{" "}
                    extra and restart{" "}
                    <code className="rounded bg-surface-raised px-1.5 py-0.5 text-foreground">
                      tam server
                    </code>{" "}
                    to train on Hugging Face Jobs.
                  </p>
                ) : null}

                {compute === "local" ? (
                  <div className="mt-3 flex flex-wrap gap-2">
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
                ) : (
                  <div className="mt-3 space-y-3 rounded-md bg-surface-raised p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`flex items-center gap-1.5 text-label-13 ${
                          credentialReady ? "text-success" : "text-warning"
                        }`}
                      >
                        {credentialReady ? (
                          <CheckCircle weight="fill" className="size-4" />
                        ) : (
                          <WarningCircle weight="fill" className="size-4" />
                        )}
                        {activeProvider?.credential
                          ? credentialReady
                            ? `${activeProvider.credential.label} configured via ${
                                CREDENTIAL_SOURCES[activeProvider.credential.source ?? ""] ??
                                activeProvider.credential.source
                              }`
                            : `${activeProvider.credential.label} not configured`
                          : "This provider needs no credential"}
                      </span>
                      {activeProvider?.credential && !credentialReady ? (
                        <Link href="/settings" className="text-label-13 text-accent hover:underline">
                          Open Settings
                        </Link>
                      ) : null}
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-label-12 text-muted" htmlFor="training-hardware">
                          Hardware
                        </label>
                        <select
                          id="training-hardware"
                          value={hardware}
                          onChange={(event) => setHardware(event.target.value)}
                          disabled={hardwareOptions.length === 0}
                          className="field"
                        >
                          <option value="">Provider default</option>
                          {hardwareOptions.map((option) => (
                            <option key={option.name} value={option.name}>
                              {option.pretty_name || option.name}
                              {option.unit_cost_usd ? ` · $${option.unit_cost_usd}/h` : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-label-12 text-muted" htmlFor="training-timeout">
                          Timeout (minutes)
                        </label>
                        <input
                          id="training-timeout"
                          type="number"
                          min={1}
                          max={maxTimeoutMinutes}
                          value={timeoutMinutes}
                          onChange={(event) => setTimeoutMinutes(Number(event.target.value))}
                          aria-invalid={!timeoutValid}
                          aria-describedby={!timeoutValid ? "training-timeout-error" : undefined}
                          className="field font-mono"
                        />
                      </div>
                    </div>

                    {hardwareError ? (
                      <p className="text-copy-12 text-warning">{hardwareError}</p>
                    ) : null}
                    {!timeoutValid ? (
                      <p id="training-timeout-error" className="text-copy-12 text-warning">
                        Timeout must be between 1 and {maxTimeoutMinutes} minutes.
                      </p>
                    ) : null}
                    <p className="text-copy-12 text-muted">
                      The dataset and TAM wheel upload to a private repository on the provider, and
                      job compute is billed to your account. The job stops and is cancelled after the
                      timeout.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="panel" aria-labelledby="step-hyper">
            <div className="panel-header">
              <div className="flex items-center gap-2">
                <Gear className="size-4 text-muted" />
                <h2 id="step-hyper" className="text-heading-16 text-foreground">
                  Hyperparameters
                </h2>
              </div>
            </div>
            <div className="panel-body space-y-4">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Epochs", value: epochs, set: setEpochs, step: 1, min: 1 },
                  { label: "Batch size", value: batchSize, set: setBatchSize, step: 1, min: 1 },
                  { label: "Learning rate", value: lr, set: setLr, step: 0.0001, min: 0.000001 },
                ].map((field) => (
                  <div key={field.label} className="space-y-1">
                    <label className="text-label-12 text-muted">{field.label}</label>
                    <input
                      type="number"
                      min={field.min}
                      step={field.step}
                      value={field.value}
                      onChange={(event) => field.set(Number(event.target.value))}
                      className="field font-mono"
                    />
                  </div>
                ))}
              </div>
              {!hyperValid ? (
                <p className="text-copy-12 text-warning">
                  Epochs and batch size must be at least 1, and the learning rate must be positive.
                </p>
              ) : null}

              <div>
                <p className="mb-1.5 text-label-12 text-muted">Optimizer</p>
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
              </div>

              {optimizer === "sgd" || optimizer === "rmsprop" ? (
                <div className="max-w-48 space-y-1">
                  <label className="text-label-12 text-muted">Momentum</label>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    value={momentum}
                    onChange={(event) => setMomentum(Number(event.target.value))}
                    className="field font-mono"
                  />
                </div>
              ) : null}

              {optimizer === "adamw" ? (
                <div className="max-w-48 space-y-1">
                  <label className="text-label-12 text-muted">Weight decay</label>
                  <input
                    type="number"
                    min={0}
                    step={0.001}
                    value={weightDecay}
                    onChange={(event) => setWeightDecay(Number(event.target.value))}
                    className="field font-mono"
                  />
                </div>
              ) : null}
            </div>
          </section>
        </div>
      ) : null}

      {step === "review" ? (
        <section className="panel" aria-labelledby="step-review">
          <div className="panel-header">
            <div>
              <h2 id="step-review" className="text-heading-16 text-foreground">
                Review and run
              </h2>
              <p className="mt-0.5 text-copy-13 text-muted">
                One last check before the job starts.
              </p>
            </div>
          </div>
          <div className="panel-body space-y-4">
            <dl className="grid gap-x-6 sm:grid-cols-2">
              <ReviewRow label="Dataset" value={selected?.name ?? "Not selected"} />
              <ReviewRow
                label="Approach"
                value={initMode === "finetune" ? "Fine-tune" : "From scratch"}
              />
              <ReviewRow
                label="Base checkpoint"
                value={
                  initMode === "finetune"
                    ? baseOptions.find((option) => option.value === baseModelId)?.label ||
                      baseModelId
                    : "Random weights"
                }
              />
              <ReviewRow
                label="Split"
                value={`${percent(split.trainShare)} / ${percent(valSplit)} / ${percent(testSplit)}`}
              />
              <ReviewRow label="Task" value={taskTypes.find((item) => item.id === task)?.label ?? task} />
              {compute === "remote" ? (
                <>
                  <ReviewRow
                    label="Runs on"
                    value={PROVIDER_LABELS[providerName] ?? providerName}
                  />
                  <ReviewRow
                    label="Hardware"
                    value={
                      hardwareOptions.find((option) => option.name === hardware)?.pretty_name ||
                      hardware ||
                      "Provider default"
                    }
                  />
                  <ReviewRow label="Timeout" value={`${timeoutMinutes} min`} />
                </>
              ) : (
                <ReviewRow
                  label="Device"
                  value={device === "auto" ? "Auto" : device.toUpperCase()}
                />
              )}
              <ReviewRow label="Epochs" value={epochs} />
              <ReviewRow label="Batch size" value={batchSize} />
              <ReviewRow label="Learning rate" value={<span className="font-mono">{lr}</span>} />
              <ReviewRow
                label="Optimizer"
                value={<span className="font-mono">{optimizer}</span>}
              />
            </dl>

            {missingBase ? (
              <p className="rounded-md bg-warning/10 px-3 py-2 text-copy-13 text-warning">
                Select a base checkpoint to fine-tune from.
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={startTraining}
                disabled={!canStart}
                className="btn btn-primary btn-lg"
              >
                {training ? (
                  <Spinner className="size-4 animate-spin" />
                ) : (
                  <Play weight="fill" className="size-4" />
                )}
                {training
                  ? compute === "remote"
                    ? "Job running…"
                    : "Training…"
                  : compute === "remote"
                    ? "Start remote job"
                    : initMode === "finetune"
                      ? "Start fine-tuning"
                      : "Start training"}
              </button>
              <span className="text-copy-12 text-muted">
                {compute === "remote"
                  ? `Runs on ${PROVIDER_LABELS[providerName] ?? providerName} and bills your account.`
                  : "Runs locally on this machine. Nothing is uploaded."}
              </span>
            </div>

            {error ? (
              <p className="rounded-md bg-danger/10 px-3 py-2 text-copy-13 text-danger">{error}</p>
            ) : null}
          </div>
        </section>
      ) : null}

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={previousStep}
          disabled={currentIndex <= 0}
          className="btn btn-secondary"
        >
          <ArrowLeft className="size-4" />
          Back
        </button>
        {currentIndex < steps.length - 1 ? (
          <button
            type="button"
            onClick={nextStep}
            disabled={!canAdvance}
            className="btn btn-primary"
          >
            Continue
            <ArrowRight className="size-4" />
          </button>
        ) : (
          <span className="text-label-12-mono text-muted">
            {training ? "Run in progress" : runs.length ? `${runs.length} run(s)` : "Ready"}
          </span>
        )}
      </div>

      {runs.length > 0 || training ? (
        <section id="training-results" className="space-y-3" aria-label="Training results">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-heading-16 text-foreground">Results</h2>
            <span className="text-label-12-mono text-muted">
              {runs.length} run{runs.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="panel overflow-hidden">
              <div className="panel-header">
                <h3 className="text-label-13 text-foreground">Runs</h3>
              </div>
              <div className="divide-y divide-border">
                {runs.map((run) => (
                  <div key={run.id} className="flex items-start gap-3 p-3">
                    {run.status === "running" ? (
                      <Spinner className="mt-0.5 size-4 shrink-0 animate-spin text-accent" />
                    ) : null}
                    {run.status === "done" ? (
                      <CheckCircle weight="fill" className="mt-0.5 size-4 shrink-0 text-success" />
                    ) : null}
                    {run.status === "failed" ? (
                      <XCircle weight="fill" className="mt-0.5 size-4 shrink-0 text-danger" />
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-label-13 text-foreground">{run.name}</p>
                        <span className="shrink-0 text-label-12-mono text-muted">
                          {run.optimizer}
                        </span>
                      </div>
                      <p className="text-copy-12 text-muted">
                        {run.task} ·{" "}
                        {run.target === "remote"
                          ? `${PROVIDER_LABELS[run.provider ?? ""] ?? run.provider} · ${
                              run.remoteStatus ?? "queued"
                            }`
                          : run.device}{" "}
                        · {run.initMode === "finetune" ? "fine-tune" : "scratch"}
                        {run.hardware ? ` · ${run.hardware}` : ""}
                        {run.duration ? ` · ${run.duration.toFixed(1)}s` : ""}
                      </p>
                      {run.initMode === "finetune" && run.baseModelId ? (
                        <p className="truncate text-copy-12 text-muted">from {run.baseModelId}</p>
                      ) : null}
                      {run.summary ? (
                        <div className="mt-2 space-y-1 text-copy-12 text-muted">
                          <p className="font-mono">
                            test loss {run.summary.test.loss?.toFixed(4) ?? "—"}
                            {typeof run.summary.test.accuracy === "number"
                              ? ` · acc ${(run.summary.test.accuracy * 100).toFixed(1)}%`
                              : ""}
                          </p>
                          <p className="truncate">{run.summary.model_path}</p>
                          {run.plotUrl ? (
                            <PlotImage
                              src={run.plotUrl}
                              alt="Training curves"
                              className="mt-2 w-full"
                            />
                          ) : null}
                        </div>
                      ) : null}
                      {run.error ? (
                        <p className="mt-2 text-copy-12 text-danger">{run.error}</p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="panel overflow-hidden">
              <div className="panel-header">
                <div className="flex items-center gap-2">
                  <h3 className="text-label-13 text-foreground">Logs</h3>
                  {training ? <Spinner className="size-3.5 animate-spin text-accent" /> : null}
                </div>
                {logs ? <CopyButton text={logs} label="Copy logs" className="btn-sm" /> : null}
              </div>
              <pre
                ref={logRef}
                className="h-72 overflow-auto whitespace-pre-wrap p-3 font-mono text-copy-12 text-muted"
              >
                {logs || (
                  <span className="text-subtle">
                    {training
                      ? "Training is running. Logs appear when the run finishes."
                      : "Logs from the next run will appear here."}
                  </span>
                )}
              </pre>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
