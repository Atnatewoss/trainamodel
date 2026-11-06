"use client";

import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  CheckCircle,
  Cloud,
  Database,
  HardDrive,
  Spinner,
  Warning,
} from "@phosphor-icons/react";
import { API_BASE, health } from "@/lib/api";
import { ThemeToggle } from "@/components/theme-toggle";
import { CopyButton, PageHeader } from "@/components/ui";

type HealthState = "checking" | "online" | "offline";

export default function SettingsPage() {
  const [healthState, setHealthState] = useState<HealthState>("checking");
  const [lastChecked, setLastChecked] = useState<string | null>(null);

  async function checkHealth() {
    setHealthState("checking");
    try {
      await health.check();
      setHealthState("online");
    } catch {
      setHealthState("offline");
    } finally {
      setLastChecked(
        new Date().toLocaleTimeString(undefined, {
          hour: "numeric",
          minute: "2-digit",
          second: "2-digit",
        }),
      );
    }
  }

  useEffect(() => {
    let cancelled = false;
    health
      .check()
      .then(() => {
        if (!cancelled) setHealthState("online");
      })
      .catch(() => {
        if (!cancelled) setHealthState("offline");
      })
      .finally(() => {
        if (!cancelled) {
          setLastChecked(
            new Date().toLocaleTimeString(undefined, {
              hour: "numeric",
              minute: "2-digit",
              second: "2-digit",
            }),
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="page space-y-6">
      <PageHeader
        title="Settings"
        description="Connection and storage details for this TAM installation. Preferences are stored in this browser."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <section className="panel overflow-hidden">
            <div className="panel-header">
              <div className="flex items-center gap-2">
                <Cloud className="size-4 text-muted" />
                <h2 className="text-heading-16 text-foreground">API connection</h2>
              </div>
              <span
                className={
                  healthState === "online"
                    ? "chip chip-success"
                    : healthState === "offline"
                      ? "chip chip-danger"
                      : "chip chip-warning"
                }
              >
                {healthState === "checking" ? (
                  <Spinner className="size-3 animate-spin" />
                ) : healthState === "online" ? (
                  <CheckCircle weight="fill" className="size-3" />
                ) : (
                  <Warning weight="fill" className="size-3" />
                )}
                {healthState}
              </span>
            </div>
            <div className="space-y-4 p-4">
              <div>
                <label className="field-label" htmlFor="api-endpoint">
                  Endpoint
                </label>
                <input
                  id="api-endpoint"
                  type="text"
                  value={API_BASE}
                  readOnly
                  className="field font-mono text-muted"
                />
                <p className="mt-1.5 text-copy-12 text-muted">
                  Set <code className="text-label-12-mono text-foreground">TAM_API_URL</code>{" "}
                  before starting Studio to point at another server.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={checkHealth}
                  disabled={healthState === "checking"}
                  className="btn btn-secondary"
                >
                  {healthState === "checking" ? (
                    <Spinner className="size-3.5 animate-spin" />
                  ) : null}
                  Test connection
                </button>
                {lastChecked ? (
                  <span className="text-label-12-mono text-subtle">
                    last checked {lastChecked}
                  </span>
                ) : null}
              </div>
            </div>
          </section>

          <section className="panel overflow-hidden">
            <div className="panel-header">
              <div className="flex items-center gap-2">
                <HardDrive className="size-4 text-muted" />
                <h2 className="text-heading-16 text-foreground">Storage</h2>
              </div>
              <span className="text-label-12-mono text-subtle">local</span>
            </div>
            <div className="divide-y divide-border">
              <div className="flex items-center gap-3 p-4">
                <Database className="size-4 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <p className="text-label-13 text-foreground">Datasets</p>
                  <p className="mt-0.5 text-label-12-mono text-muted">
                    ~/.tam/datasets
                  </p>
                </div>
                <CopyButton text="~/.tam/datasets" label="" />
              </div>
              <div className="flex items-center gap-3 p-4">
                <HardDrive className="size-4 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <p className="text-label-13 text-foreground">Models</p>
                  <p className="mt-0.5 text-label-12-mono text-muted">
                    ~/.tam/models
                  </p>
                </div>
                <CopyButton text="~/.tam/models" label="" />
              </div>
            </div>
          </section>

          <section className="panel p-4">
            <div className="flex items-center gap-2">
              <Cloud className="size-4 text-muted" />
              <h2 className="text-heading-16 text-foreground">Remote training</h2>
              <span className="chip">not available</span>
            </div>
            <p className="mt-2 text-copy-13 text-muted">
              This build runs training on the local API. Remote GPU endpoints and
              hosted API keys are not wired up yet.
            </p>
          </section>
        </div>

        <div className="space-y-4">
          <section className="panel p-4">
            <h2 className="text-heading-16 text-foreground">Appearance</h2>
            <p className="mt-1 text-copy-13 text-muted">
              Choose how Studio looks on this browser.
            </p>
            <div className="mt-3 flex items-center justify-between gap-3 rounded-md border border-border bg-surface-raised p-3">
              <div>
                <p className="text-label-13 text-foreground">Theme</p>
                <p className="mt-0.5 text-copy-12 text-muted">Light or dark</p>
              </div>
              <ThemeToggle withLabel />
            </div>
          </section>

          <section className="panel p-4">
            <h2 className="text-heading-16 text-foreground">About</h2>
            <dl className="mt-3 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-copy-13 text-muted">Version</dt>
                <dd className="text-label-12-mono text-foreground">0.1.0</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-copy-13 text-muted">Interface</dt>
                <dd className="text-label-12-mono text-foreground">TAM Studio</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-copy-13 text-muted">Runtime</dt>
                <dd className="text-label-12-mono text-foreground">local</dd>
              </div>
            </dl>
            <a
              href="https://github.com/anomalyco/trainamodel"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary mt-4 w-full"
            >
              GitHub repository
              <ArrowUpRight className="size-4" />
            </a>
          </section>
        </div>
      </div>
    </div>
  );
}
