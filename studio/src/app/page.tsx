"use client";

import Link from "next/link";
import {
  Database,
  Train,
  Package,
  ArrowUpRight,
  Clock,
  CheckCircle,
  Spinner,
} from "@phosphor-icons/react";

const stats = [
  {
    label: "Datasets",
    value: "0",
    icon: Database,
    color: "text-accent",
    bg: "bg-accent/10",
  },
  {
    label: "Training Runs",
    value: "0",
    icon: Train,
    color: "text-success",
    bg: "bg-success/10",
  },
  {
    label: "Models",
    value: "0",
    icon: Package,
    color: "text-warning",
    bg: "bg-warning/10",
  },
];

const recentActivity: { status: "idle" | "running" | "done"; text: string }[] = [
  {
    status: "idle" as const,
    text: "No training runs yet. Load a dataset to get started.",
  },
];

export default function OverviewPage() {
  return (
    <div className="p-6 lg:p-8 max-w-6xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
        <p className="text-muted text-sm mt-1">
          Your ML training dashboard.
        </p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="rounded-xl border border-border bg-surface p-5"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted">{stat.label}</span>
                <div
                  className={`w-8 h-8 rounded-lg ${stat.bg} flex items-center justify-center`}
                >
                  <Icon weight="fill" className={`w-4 h-4 ${stat.color}`} />
                </div>
              </div>
              <p className="text-3xl font-semibold mt-3 tracking-tight">
                {stat.value}
              </p>
            </div>
          );
        })}
      </div>

      <section className="rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="text-sm font-medium">Recent Activity</h2>
        </div>
        <div className="divide-y divide-border">
          {recentActivity.map((item, i) => (
            <div key={i} className="flex items-center gap-3 px-5 py-4">
              {item.status === "idle" && (
                <Clock className="w-4 h-4 text-muted shrink-0" />
              )}
              {item.status === "running" && (
                <Spinner className="w-4 h-4 text-accent shrink-0 animate-spin" />
              )}
              {item.status === "done" && (
                <CheckCircle
                  weight="fill"
                  className="w-4 h-4 text-success shrink-0"
                />
              )}
              <span className="text-sm text-muted">{item.text}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-medium mb-4">Quick Start</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Link
            href="/datasets"
            className="group flex items-center gap-3 p-4 rounded-lg border border-border hover:border-accent/40 hover:bg-accent/5 transition-colors"
          >
            <Database className="w-5 h-5 text-accent" />
            <div className="flex-1">
              <p className="text-sm font-medium">Load Dataset</p>
              <p className="text-xs text-muted mt-0.5">
                CSV, images, audio, URL
              </p>
            </div>
            <ArrowUpRight className="w-4 h-4 text-muted opacity-0 group-hover:opacity-100 transition-opacity" />
          </Link>
          <Link
            href="/training"
            className="group flex items-center gap-3 p-4 rounded-lg border border-border hover:border-accent/40 hover:bg-accent/5 transition-colors"
          >
            <Train className="w-5 h-5 text-success" />
            <div className="flex-1">
              <p className="text-sm font-medium">Train Model</p>
              <p className="text-xs text-muted mt-0.5">
                Auto-detect task type
              </p>
            </div>
            <ArrowUpRight className="w-4 h-4 text-muted opacity-0 group-hover:opacity-100 transition-opacity" />
          </Link>
          <Link
            href="/integrations"
            className="group flex items-center gap-3 p-4 rounded-lg border border-border hover:border-accent/40 hover:bg-accent/5 transition-colors"
          >
            <Package className="w-5 h-5 text-warning" />
            <div className="flex-1">
              <p className="text-sm font-medium">Get Client</p>
              <p className="text-xs text-muted mt-0.5">
                Python + TypeScript
              </p>
            </div>
            <ArrowUpRight className="w-4 h-4 text-muted opacity-0 group-hover:opacity-100 transition-opacity" />
          </Link>
        </div>
      </section>
    </div>
  );
}
