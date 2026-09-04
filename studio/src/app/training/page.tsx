"use client";

import { useState } from "react";
import {
  Cpu,
  Cloud,
  Lightning,
  Play,
  Spinner,
  CheckCircle,
  XCircle,
  Clock,
} from "@phosphor-icons/react";

type Device = "auto" | "cpu" | "cuda" | "mps";

const taskTypes = [
  { id: "auto", label: "Auto-detect", desc: "Let TAM figure it out" },
  { id: "classification", label: "Classification", desc: "Discrete categories" },
  { id: "regression", label: "Regression", desc: "Continuous values" },
  { id: "image-classification", label: "Image Classification", desc: "Classify images" },
  { id: "object-detection", label: "Object Detection", desc: "Bounding boxes" },
  { id: "audio-classification", label: "Audio Classification", desc: "Classify audio" },
  { id: "text-classification", label: "Text Classification", desc: "Classify text" },
];

const mockRuns: { name: string; task: string; device: string; status: "idle" | "running" | "done" | "failed" }[] = [
  { name: "—", task: "—", device: "—", status: "idle" },
];

export default function TrainingPage() {
  const [device, setDevice] = useState<Device>("auto");
  const [task, setTask] = useState("auto");
  const [epochs, setEpochs] = useState(10);
  const [batchSize, setBatchSize] = useState(32);
  const [lr, setLr] = useState(0.001);

  return (
    <div className="p-6 lg:p-8 max-w-6xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Training</h1>
        <p className="text-muted text-sm mt-1">
          Configure and run model training.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <section className="rounded-xl border border-border bg-surface p-5 space-y-5">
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

          <section className="rounded-xl border border-border bg-surface p-5 space-y-5">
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

          <section className="rounded-xl border border-border bg-surface p-5 space-y-5">
            <h2 className="text-sm font-medium">Hyperparameters</h2>
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs text-muted">Epochs</label>
                <input
                  type="number"
                  value={epochs}
                  onChange={(e) => setEpochs(+e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm font-mono focus:outline-none focus:ring-2 focus:ring-accent/40"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-muted">Batch Size</label>
                <input
                  type="number"
                  value={batchSize}
                  onChange={(e) => setBatchSize(+e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm font-mono focus:outline-none focus:ring-2 focus:ring-accent/40"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-muted">Learning Rate</label>
                <input
                  type="number"
                  step="0.0001"
                  value={lr}
                  onChange={(e) => setLr(+e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm font-mono focus:outline-none focus:ring-2 focus:ring-accent/40"
                />
              </div>
            </div>
          </section>

          <button className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors">
            <Play weight="fill" className="w-4 h-4" />
            Start Training
          </button>
        </div>

        <div className="space-y-6">
          <section className="rounded-xl border border-border bg-surface p-5 space-y-4">
            <h2 className="text-sm font-medium">Training Runs</h2>
            <div className="space-y-2">
              {mockRuns.map((run, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 p-3 rounded-lg bg-surface-raised"
                >
                  {run.status === "idle" && (
                    <Clock className="w-4 h-4 text-muted shrink-0" />
                  )}
                  {run.status === "running" && (
                    <Spinner className="w-4 h-4 text-accent shrink-0 animate-spin" />
                  )}
                  {run.status === "done" && (
                    <CheckCircle
                      weight="fill"
                      className="w-4 h-4 text-success shrink-0"
                    />
                  )}
                  {run.status === "failed" && (
                    <XCircle
                      weight="fill"
                      className="w-4 h-4 text-danger shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{run.name}</p>
                    <p className="text-xs text-muted">
                      {run.task} · {run.device}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-border bg-surface p-5 space-y-3">
            <h2 className="text-sm font-medium">Logs</h2>
            <div className="font-mono text-xs text-muted bg-surface-raised rounded-lg p-3 h-48 overflow-auto">
              <p>$ tam train --task auto --device auto</p>
              <p className="text-muted/60 mt-2">
                Waiting for training to start...
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
