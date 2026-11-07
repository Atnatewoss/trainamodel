"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Spinner,
  Table,
  Tag,
  Clock,
  Hash,
  CheckCircle,
  Copy,
  Terminal,
  FileTs,
  Code,
  Trash,
} from "@phosphor-icons/react";
import { formatDate } from "@/lib/dates";
import { formatTask } from "@/lib/model";

type Tab = "info" | "integrations";

interface ModelDetail {
  id: string;
  datasetName: string;
  task: string;
  modelClass: string;
  optimizer: string;
  optimizerKwargs: Record<string, unknown>;
  epochs: number;
  batchSize: number;
  lr: number;
  targetColumn: string;
  device: string;
  createdAt: string;
  numFeatures: number;
  numClasses: number;
  labelMap: Record<string, number> | null;
  split: Record<string, number>;
  history: Record<string, number[]>;
  test: Record<string, number | null>;
  modelPath: string;
  sizeMb: number | null;
  numParams: number | null;
  hasPlot: boolean;
}

function formatParams(value?: number | null) {
  if (!value) return "—";
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toLocaleString();
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  function copy() {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  return (
    <button type="button" onClick={copy} className="btn btn-secondary btn-sm">
      {copied ? (
        <CheckCircle weight="fill" className="w-3.5 h-3.5 text-success" />
      ) : (
        <Copy className="w-3.5 h-3.5" />
      )}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function InfoTab({ model }: { model: ModelDetail }) {
  const fields = [
    { label: "Task", value: model.task },
    { label: "Model class", value: model.modelClass },
    { label: "Target column", value: model.targetColumn },
    { label: "Device", value: model.device },
    { label: "Epochs", value: model.epochs },
    { label: "Batch size", value: model.batchSize },
    { label: "Learning rate", value: model.lr },
    { label: "Optimizer", value: model.optimizer },
    {
      label: "Optimizer kwargs",
      value: JSON.stringify(model.optimizerKwargs || {}),
      mono: true,
    },
    { label: "Features", value: model.numFeatures },
    { label: "Classes", value: model.numClasses },
    {
      label: "Size",
      value: model.sizeMb ? `${model.sizeMb.toFixed(2)} MB` : "—",
    },
    { label: "Parameters", value: formatParams(model.numParams) },
  ];

  return (
    <div className="space-y-4">
      {model.hasPlot && (
        <Image
          src={`/api/models/${model.id}/plot`}
          alt="Training curves"
          width={880}
          height={350}
          unoptimized
          className="w-full h-auto rounded-lg border border-border bg-background"
        />
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
        {fields.map((f) => (
          <div key={f.label} className="p-3 rounded-lg bg-surface-raised">
            <p className="text-xs text-muted">{f.label}</p>
            <p
              className={`text-sm text-foreground mt-0.5 ${
                f.mono ? "font-mono" : "font-medium"
              } truncate`}
            >
              {String(f.value)}
            </p>
          </div>
        ))}
      </div>

      {model.split && (
        <section className="rounded-lg border border-border bg-surface p-4">
          <p className="text-sm font-medium mb-3">Train / Val / Test split</p>
          <div className="grid grid-cols-4 gap-2 text-center">
            {["total", "train", "val", "test"].map((k) => (
              <div key={k} className="p-2 rounded-lg bg-surface-raised">
                <p className="text-xs text-muted capitalize">{k}</p>
                <p className="font-mono text-sm text-foreground mt-0.5">
                  {model.split[k] ?? "—"}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {model.labelMap && (
        <section className="rounded-lg border border-border bg-surface p-4">
          <p className="text-sm font-medium mb-3">Label map</p>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(model.labelMap).map(([label, idx]) => (
              <span
                key={label}
                className="text-xs font-mono text-muted bg-surface-raised px-2 py-1 rounded"
              >
                {label} → {idx}
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function IntegrationsTab({ model }: { model: ModelDetail }) {
  const modelPath = model.modelPath || `~/.tam/models/${model.id}`;
  const target = model.targetColumn || "<target_column>";

  const snippets = [
    {
      lang: "Python",
      file: "predict.py",
      icon: Terminal,
      code: `from tam import TAMModel

model = TAMModel.load("${modelPath}")

inputs = {
    # Add input values for your features here
    # "feature_1": 0.0,
}
result = model.predict(inputs)
print(result)  # predicted "${target}"`,
    },
    {
      lang: "TypeScript",
      file: "predict.ts",
      icon: FileTs,
      code: `import { TAMModel } from "tam-client";

const model = TAMModel.load("${modelPath}");

const inputs = {
  // Add input values for your features here
  // feature_1: 0.0,
};
const result = await model.predict(inputs);
console.log(result); // predicted "${target}"`,
    },
    {
      lang: "HTTP / cURL",
      file: "request.sh",
      icon: Code,
      code: `curl -X POST http://localhost:3000/api/v1/models/${model.id}/predict \\
  -H "Content-Type: application/json" \\
  -d '{"inputs": {
    // add feature values here
  }}'`,
    },
  ];

  const [activeLang, setActiveLang] = useState(snippets[0].lang);
  const active = snippets.find((s) => s.lang === activeLang) ?? snippets[0];
  const ActiveIcon = active.icon;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Client snippets generated for this model. Replace the placeholder input
        values with your real feature columns before calling predict.
      </p>
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
        {snippets.map((s) => {
          const Icon = s.icon;
          return (
            <button
              key={s.lang}
              type="button"
              onClick={() => setActiveLang(s.lang)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm transition-colors ${
                activeLang === s.lang
                  ? "bg-accent/10 text-accent"
                  : "text-muted hover:text-foreground hover:bg-surface-raised"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {s.lang}
            </button>
          );
        })}
      </div>
      <div className="rounded-lg border border-border bg-surface overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-border">
          <div className="flex items-center gap-2">
            <ActiveIcon className="w-4 h-4 text-accent" />
            <span className="text-sm font-medium">{active.lang}</span>
            <span className="text-xs font-mono text-muted bg-surface-raised px-1.5 py-0.5 rounded">
              {active.file}
            </span>
          </div>
          <CopyButton text={active.code} />
        </div>
        <pre className="font-mono text-xs text-muted bg-surface-raised p-4 overflow-x-auto">
          {active.code}
        </pre>
      </div>
      <div className="rounded-lg border border-border bg-surface p-4 space-y-2">
        <p className="text-sm font-medium">Model artifacts</p>
        <div className="space-y-1 font-mono text-xs text-muted">
          <p>{modelPath}/model.pt</p>
          <p>{modelPath}/metadata.json</p>
          {model.hasPlot && <p>{modelPath}/training_curves.png</p>}
        </div>
      </div>
    </div>
  );
}

export default function ModelDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [model, setModel] = useState<ModelDetail | null>(null);
  const [tab, setTab] = useState<Tab>("info");
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function handleDelete() {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    try {
      const { models } = await import("@/lib/api");
      await models.delete(id as string);
      router.push("/models");
    } catch {
      setDeleteError("Failed to delete model.");
      setDeleting(false);
      setConfirming(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    import("@/lib/api").then(({ models }) =>
      models.get(id as string)
        .then((data: unknown) => {
          if (!cancelled) setModel(data as ModelDetail);
        })
        .catch(() => {
          if (!cancelled) setNotFound(true);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        })
    ).catch(() => {
      if (!cancelled) {
        setNotFound(true);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <div className="p-4 lg:p-5 max-w-5xl space-y-5">
      <Link
        href="/models"
        className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Models
      </Link>

      {loading ? (
        <div className="p-12 flex items-center justify-center gap-2 text-sm text-muted">
          <Spinner className="w-4 h-4 text-accent animate-spin" />
          Loading model...
        </div>
      ) : notFound || !model ? (
        <div className="p-12 text-center text-sm text-muted">
          Model {id} not found.
        </div>
      ) : (
        <>
          <header className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-lg font-semibold tracking-tight capitalize">
                {model.datasetName}
              </h1>
              <p className="text-sm text-muted font-mono mt-0.5">{model.id}</p>
            </div>
            <div className="flex flex-col items-end gap-2">
              <div className="flex flex-wrap justify-end gap-1.5">
                <span className="flex items-center gap-1 text-xs text-accent bg-accent/10 px-2.5 py-1 rounded-full">
                  <Tag className="w-3 h-3" />
                  {formatTask(model.task)}
                </span>
                <span className="text-xs text-muted bg-surface-raised px-2.5 py-1 rounded-full font-mono">
                  {model.optimizer}
                </span>
              </div>
              {confirming ? (
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleDelete}
                    disabled={deleting}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-danger text-white text-xs font-medium hover:bg-danger/90 transition-colors"
                  >
                    {deleting ? (
                      <Spinner className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash weight="fill" className="w-3.5 h-3.5" />
                    )}
                    Confirm delete
                  </button>
                  <button
                    onClick={() => {
                      setConfirming(false);
                      setDeleteError(null);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-border text-xs text-muted hover:text-foreground transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={handleDelete}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted hover:text-danger hover:border-danger/40 transition-colors"
                >
                  <Trash className="w-3.5 h-3.5" />
                  Delete model
                </button>
              )}
              {deleteError && (
                <p className="text-xs text-danger">{deleteError}</p>
              )}
            </div>
          </header>

          <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {formatDate(model.createdAt)}
            </span>
            <span className="flex items-center gap-1.5">
              <Hash className="w-3.5 h-3.5" />
              target: {model.targetColumn || "—"}
            </span>
            {model.split?.total ? (
              <span className="flex items-center gap-1.5">
                <Table className="w-3.5 h-3.5" />
                {model.split.total.toLocaleString()} rows
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="p-3 rounded-lg bg-surface-raised">
              <p className="text-xs text-muted">Test loss</p>
              <p className="font-mono text-sm mt-0.5">
                {typeof model.test?.loss === "number"
                  ? model.test.loss.toFixed(4)
                  : "—"}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-surface-raised">
              <p className="text-xs text-muted">Accuracy</p>
              <p className="font-mono text-sm mt-0.5">
                {"accuracy" in model.test &&
                typeof model.test.accuracy === "number"
                  ? `${(model.test.accuracy * 100).toFixed(1)}%`
                  : "—"}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-surface-raised">
              <p className="text-xs text-muted">MSE</p>
              <p className="font-mono text-sm mt-0.5">
                {"mse" in model.test && typeof model.test.mse === "number"
                  ? model.test.mse.toFixed(2)
                  : "—"}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-surface-raised">
              <p className="text-xs text-muted">Lr</p>
              <p className="font-mono text-sm mt-0.5">{model.lr}</p>
            </div>
          </div>

          <div className="flex gap-1 p-1 bg-surface-raised rounded-lg w-fit">
            {(["info", "integrations"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  tab === t
                    ? "bg-surface text-foreground shadow-sm"
                    : "text-muted hover:text-foreground"
                }`}
              >
                <span className="capitalize">{t}</span>
              </button>
            ))}
          </div>

          {tab === "info" ? (
            <InfoTab model={model} />
          ) : (
            <IntegrationsTab model={model} />
          )}
        </>
      )}
    </div>
  );
}
