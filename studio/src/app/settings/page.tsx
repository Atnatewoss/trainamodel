"use client";

import { useState } from "react";
import { Gear, Cloud, Key, Bell } from "@phosphor-icons/react";

export default function SettingsPage() {
  const [remoteUrl, setRemoteUrl] = useState("");
  const [apiKey, setApiKey] = useState("");

  return (
    <div className="p-6 lg:p-8 max-w-6xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-muted text-sm mt-1">
          Configure your TAM environment.
        </p>
      </header>

      <section className="rounded-xl border border-border bg-surface p-5 space-y-5">
        <div className="flex items-center gap-2">
          <Cloud className="w-4 h-4 text-accent" />
          <h2 className="text-sm font-medium">Remote GPU</h2>
        </div>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-xs text-muted">
              SSH or cloud endpoint
            </label>
            <input
              type="text"
              value={remoteUrl}
              onChange={(e) => setRemoteUrl(e.target.value)}
              placeholder="ssh://user@host  or  runpod://endpoint-id"
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm font-mono placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
          </div>
          <p className="text-xs text-muted">
            Leave empty to train locally. Supports SSH and RunPod.
          </p>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-surface p-5 space-y-5">
        <div className="flex items-center gap-2">
          <Key className="w-4 h-4 text-success" />
          <h2 className="text-sm font-medium">API Keys</h2>
        </div>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-xs text-muted">
              Hugging Face Token (optional)
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="hf_..."
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm font-mono placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-surface p-5 space-y-5">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-warning" />
          <h2 className="text-sm font-medium">Notifications</h2>
        </div>
        <div className="space-y-3">
          {[
            { label: "Training completed", checked: true },
            { label: "Training failed", checked: true },
            { label: "Dataset loaded", checked: false },
          ].map((item) => (
            <label
              key={item.label}
              className="flex items-center gap-3 cursor-pointer"
            >
              <div
                className={`w-9 h-5 rounded-full transition-colors relative ${
                  item.checked ? "bg-accent" : "bg-border"
                }`}
              >
                <div
                  className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                    item.checked ? "translate-x-4" : "translate-x-0.5"
                  }`}
                />
              </div>
              <span className="text-sm">{item.label}</span>
            </label>
          ))}
        </div>
      </section>
    </div>
  );
}
