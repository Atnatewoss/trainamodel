"use client";

import { useState, useEffect } from "react";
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
} from "@phosphor-icons/react";

interface TrainedModel {
  id: string;
  name: string;
  task: string;
  model_class: string;
  optimizer: string;
  epochs: number;
  lr: number;
  target_column: string;
  device: string;
  created_at: string;
  split: {
    total: number;
    train: number;
    val: number;
    test: number;
  };
  test: Record<string, number | string | null>;
  num_features: number;
  num_classes: number;
  size_mb: number | null;
  has_plot: boolean;
}

const clients = [
  {
    lang: "Python",
    install: "pip install tam-client",
    usage: `from tam import TAMModel

model = TAMModel.load("./my-model")
result = model.predict(input_data)
print(result)`,
  },
  {
    lang: "TypeScript",
    install: "npm install tam-client",
    usage: `import { TAMModel } from "tam-client";

const model = TAMModel.load("./my-model");
const result = model.predict(inputData);
console.log(result);`,
  },
];

function formatTime(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

function splitFractions(m: TrainedModel) {
  const total = m.split?.train + m.split?.val + m.split?.test || 0;
  if (!total) return null;
  return {
    train: (m.split.train / total) * 100,
    val: (m.split.val / total) * 100,
    test: (m.split.test / total) * 100,
  };
}

function ModelCard({ model }: { model: TrainedModel }) {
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

  function copyPath() {
    navigator.clipboard?.writeText(model.id).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="rounded-xl border border-border bg-surface overflow-hidden">
      <div className="p-5 space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="font-medium capitalize">{model.name}</h3>
            <p className="text-xs text-muted mt-0.5 font-mono">{model.id}</p>
          </div>
          <span className="text-[11px] text-muted bg-surface-raised px-2 py-0.5 rounded-full font-mono">
            {model.optimizer}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <span className="flex items-center gap-1 text-[11px] text-accent bg-accent/10 px-2 py-0.5 rounded-full">
            <Tag className="w-3 h-3" />
            {model.task}
          </span>
          <span className="flex items-center gap-1 text-[11px] text-muted bg-surface-raised px-2 py-0.5 rounded-full">
            <Table className="w-3 h-3" />
            {model.split?.total?.toLocaleString() ?? "?"} rows
          </span>
          {model.target_column && (
            <span className="flex items-center gap-1 text-[11px] text-muted bg-surface-raised px-2 py-0.5 rounded-full">
              <Hash className="w-3 h-3" />
              target: {model.target_column}
            </span>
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
              {model.size_mb ? `${model.size_mb.toFixed(1)} MB` : "—"}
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

        {model.has_plot && (
          <img
            src={`/api/models/${model.id}/plot`}
            alt={`${model.name} training curves`}
            className="w-full rounded-lg border border-border bg-background"
            loading="lazy"
          />
        )}

        <div className="flex items-center justify-between pt-1">
          <span className="flex items-center gap-1.5 text-[11px] text-muted">
            <Clock className="w-3 h-3" />
            {formatTime(model.created_at)}
          </span>
          <button
            onClick={copyPath}
            className="flex items-center gap-1.5 text-[11px] text-muted hover:text-foreground transition-colors"
          >
            {copied ? (
              <CheckCircle weight="fill" className="w-3 h-3 text-success" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            {copied ? "Copied id" : "Copy id"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ModelsPage() {
  const [models, setModels] = useState<TrainedModel[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/models")
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setModels(data.models || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="p-6 lg:p-8 max-w-6xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Models</h1>
        <p className="text-muted text-sm mt-1">
          Your trained models and client libraries.
        </p>
      </header>

      <section className="rounded-xl border border-border bg-surface">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <h2 className="text-sm font-medium">Trained Models</h2>
          <span className="text-xs text-muted">
            {models.length} model{models.length === 1 ? "" : "s"}
          </span>
        </div>

        {loading ? (
          <div className="p-12 flex items-center justify-center gap-2 text-sm text-muted">
            <Spinner className="w-4 h-4 text-accent animate-spin" />
            Loading models...
          </div>
        ) : models.length === 0 ? (
          <div className="p-8 text-center">
            <Package className="w-10 h-10 text-muted mx-auto mb-3" />
            <p className="text-sm text-muted">
              No models yet. Train a model to see it here.
            </p>
          </div>
        ) : (
          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            {models.map((m) => (
              <ModelCard key={m.id} model={m} />
            ))}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border bg-surface">
        <div className="px-5 py-4 border-b border-border">
          <h2 className="text-sm font-medium">Client Libraries</h2>
        </div>
        <div className="divide-y divide-border">
          {clients.map((client) => (
            <div key={client.lang} className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium">{client.lang}</h3>
                <span className="text-xs font-mono text-muted bg-surface-raised px-2 py-0.5 rounded">
                  {client.install}
                </span>
              </div>
              <div className="relative">
                <pre className="font-mono text-xs text-muted bg-surface-raised rounded-lg p-4 overflow-x-auto">
                  {client.usage}
                </pre>
                <button className="absolute top-2 right-2 p-1.5 rounded-md bg-surface hover:bg-surface-raised text-muted hover:text-foreground transition-colors">
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-surface p-5">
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