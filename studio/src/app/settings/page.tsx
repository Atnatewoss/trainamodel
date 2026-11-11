"use client";

import { useEffect, useState } from "react";
import { ChatCircleDots, CloudArrowUp, Key, Laptop } from "@phosphor-icons/react";
import { settings as settingsApi } from "@/lib/api";
import { useToast } from "@/components/toast/provider";

const KEY_NAME = "tam-openai-api-key";

interface ProviderCredential {
  provider: string;
  label: string;
  configured: boolean;
  source: string | null;
  hint?: string;
}

const SOURCE_LABELS: Record<string, string> = {
  env: "environment variable",
  settings: "saved in Studio",
  "huggingface-cli": "hf auth login",
};

function sourceLabel(source: string | null): string {
  return SOURCE_LABELS[source ?? ""] ?? String(source);
}

export default function SettingsPage() {
  const { toast } = useToast();
  const [apiKey, setApiKey] = useState("");
  const [hasApiKey, setHasApiKey] = useState(false);
  const [credentials, setCredentials] = useState<ProviderCredential[]>([]);
  const [tokens, setTokens] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    settingsApi
      .providerCredentials()
      .then((data) => {
        if (cancelled) return;
        setCredentials(data.providers);
        const missing = data.providers.find((credential) => !credential.configured);
        if (missing) {
          toast(`${missing.label} is not configured yet — remote training needs it. Add it below.`, "info");
        }
      })
      .catch(() => setCredentials([]));
    setHasApiKey(Boolean(typeof window !== "undefined" && localStorage.getItem(KEY_NAME)));
    if (typeof window !== "undefined" && !localStorage.getItem(KEY_NAME)) {
      toast("No OpenAI key saved in this browser — the assistant needs one. Add it below.", "info");
    }
    return () => {
      cancelled = true;
    };
  }, [toast]);

  function saveKey() {
    const value = apiKey.trim();
    if (value) {
      localStorage.setItem(KEY_NAME, value);
      setHasApiKey(true);
      toast("Saved OpenAI key in this browser. The assistant is ready.", "success");
    } else {
      localStorage.removeItem(KEY_NAME);
      setHasApiKey(false);
      toast("Removed the OpenAI key from this browser.", "info");
    }
  }

  async function saveProviderToken(credential: ProviderCredential) {
    const value = (tokens[credential.provider] || "").trim();
    if (!value) {
      toast(`Enter ${credential.label.toLowerCase()} first — create one at huggingface.co/settings/tokens with Jobs and write permissions.`, "error");
      return;
    }
    try {
      const status = await settingsApi.saveProviderToken(credential.provider, value);
      setCredentials((prev) =>
        prev.map((item) => (item.provider === credential.provider ? { ...item, ...status } : item)),
      );
      setTokens((prev) => ({ ...prev, [credential.provider]: "" }));
      toast(`${credential.label} saved. Remote training is ready.`, "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : `Could not save ${credential.label.toLowerCase()}.`, "error");
    }
  }

  async function removeProviderToken(credential: ProviderCredential) {
    try {
      const status = await settingsApi.removeProviderToken(credential.provider);
      setCredentials((prev) =>
        prev.map((item) => (item.provider === credential.provider ? { ...item, ...status } : item)),
      );
      toast(`${credential.label} removed from this machine.`, "info");
    } catch (error) {
      toast(error instanceof Error ? error.message : `Could not remove ${credential.label.toLowerCase()}.`, "error");
    }
  }

  return (
    <div className="page space-y-5">
      <header><h1 className="text-heading-24">Settings</h1><p className="mt-1 text-copy-13 text-muted">Control how Studio connects to your local tam workspace.</p></header>
      <section className="panel">
        <div className="panel-header"><div className="flex items-center gap-2"><Laptop className="size-4 text-success" /><h2 className="text-label-14">Local workspace</h2></div><span className="text-label-12-mono text-success">connected locally</span></div>
        <div className="panel-body"><p className="text-copy-13 text-muted">Studio talks to the local tam API at <code className="rounded bg-surface-raised px-1.5 py-0.5 text-foreground">http://localhost:8000</code> by default. Set <code className="rounded bg-surface-raised px-1.5 py-0.5 text-foreground">TAM_API_URL</code> when starting Studio to use another reachable API.</p></div>
      </section>
      <section className="panel">
        <div className="panel-header"><div className="flex items-center gap-2"><Key className="size-4 text-accent" /><h2 className="text-label-14">Assistant key</h2></div>
          <span className={`text-label-12-mono ${hasApiKey ? "text-success" : "text-danger"}`}>{hasApiKey ? "saved in this browser" : "not configured"}</span>
        </div>
        <div className="panel-body space-y-3">
          <p className="text-copy-13 text-muted">Your key is stored in this browser and survives sessions. tam does not write it to disk on the server, log it, or send dataset rows with a chat request.</p>
          <div className="space-y-2"><label className="text-label-13" htmlFor="openai-key">OpenAI API key</label><input id="openai-key" type="password" autoComplete="off" className="field font-mono" placeholder="sk-..." value={apiKey} onChange={(event) => setApiKey(event.target.value)} /></div>
          <div className="flex items-center gap-3"><button type="button" onClick={saveKey} className="btn-primary">Save in this browser</button><button type="button" onClick={() => window.dispatchEvent(new CustomEvent("tam:open-assistant"))} className="inline-flex items-center gap-1.5 text-label-13 text-accent hover:underline"><ChatCircleDots className="size-4" />Open assistant</button></div>
        </div>
      </section>
      {credentials.map((credential) => (
        <section className="panel" key={credential.provider}>
          <div className="panel-header"><div className="flex items-center gap-2"><CloudArrowUp className="size-4 text-accent" /><h2 className="text-label-14">{credential.label}</h2></div>
            <span className={`text-label-12-mono ${credential.configured ? "text-success" : "text-danger"}`}>
              {credential.configured ? `configured via ${sourceLabel(credential.source)}` : "not configured"}
            </span>
          </div>
          <div className="panel-body space-y-3">
            <p className="text-copy-13 text-muted">{credential.hint} It is stored locally at <code className="rounded bg-surface-raised px-1.5 py-0.5 text-foreground">~/.tam/secrets</code> with owner-only permissions — never in the database, workload bundles, or logs.</p>
            <div className="space-y-2"><label className="text-label-13" htmlFor={`token-${credential.provider}`}>{credential.label}</label><input id={`token-${credential.provider}`} type="password" autoComplete="off" className="field font-mono" placeholder="hf_..." value={tokens[credential.provider] || ""} onChange={(event) => setTokens((prev) => ({ ...prev, [credential.provider]: event.target.value }))} /></div>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => saveProviderToken(credential)} className="btn-primary">Save token</button>
              {credential.configured ? <button type="button" onClick={() => removeProviderToken(credential)} className="btn-secondary">Remove</button> : null}
            </div>
          </div>
        </section>
      ))}
      {credentials.length === 0 ? (
        <section className="panel">
          <div className="panel-header"><div className="flex items-center gap-2"><CloudArrowUp className="size-4 text-muted" /><h2 className="text-label-14">Remote training</h2></div></div>
          <div className="panel-body"><p className="text-copy-13 text-muted">No remote training providers are registered on this server. Install the <code className="rounded bg-surface-raised px-1.5 py-0.5 text-foreground">integrations</code> extra and restart <code className="rounded bg-surface-raised px-1.5 py-0.5 text-foreground">tam server</code> to enable the Hugging Face provider.</p></div>
        </section>
      ) : null}
    </div>
  );
}
