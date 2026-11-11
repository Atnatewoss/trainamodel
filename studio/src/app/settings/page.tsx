"use client";

import { useEffect, useState } from "react";
import { ChatCircleDots, CloudArrowUp, Key, Laptop } from "@phosphor-icons/react";
import { settings as settingsApi } from "@/lib/api";
import { useToast } from "@/components/toast/provider";

const KEY_NAME = "tam-openai-api-key";

const HF_TOKEN_SOURCE_LABELS: Record<string, string> = {
  env: "HF_TOKEN env var",
  settings: "saved in Studio",
  "huggingface-cli": "hf auth login",
};

export default function SettingsPage() {
  const { toast } = useToast();
  const [apiKey, setApiKey] = useState("");
  const [saved, setSaved] = useState(false);
  const [hfToken, setHfToken] = useState("");
  const [hfStatus, setHfStatus] = useState<{ configured: boolean; source: string | null } | null>(null);

  useEffect(() => {
    let cancelled = false;
    settingsApi
      .hfTokenStatus()
      .then((status) => {
        if (cancelled) return;
        setHfStatus(status);
        if (!status.configured) {
          toast("No Hugging Face token configured yet — remote training needs one. Add it below.", "info");
        }
      })
      .catch(() => setHfStatus({ configured: false, source: null }));
    return () => {
      cancelled = true;
    };
    // Toast only on first mount; the badge below carries the persistent state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function saveKey() {
    const value = apiKey.trim();
    if (value) {
      sessionStorage.setItem(KEY_NAME, value);
      toast("Saved OpenAI key for this session.", "success");
    } else {
      sessionStorage.removeItem(KEY_NAME);
      toast("Removed OpenAI key from this session.", "info");
    }
    setSaved(true);
  }

  async function saveHfToken() {
    const value = hfToken.trim();
    if (!value) {
      toast("Enter a Hugging Face token first — create one at huggingface.co/settings/tokens with Jobs and write permissions.", "error");
      return;
    }
    try {
      setHfStatus(await settingsApi.saveHfToken(value));
      setHfToken("");
      toast("Hugging Face token saved. Remote training is ready.", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not save the Hugging Face token.", "error");
    }
  }

  async function removeHfToken() {
    try {
      setHfStatus(await settingsApi.removeHfToken());
      toast("Hugging Face token removed from this machine.", "info");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not remove the token.", "error");
    }
  }

  return (
    <div className="page max-w-3xl space-y-5">
      <header><h1 className="text-heading-24">Settings</h1><p className="mt-1 text-copy-13 text-muted">Control how Studio connects to your local tam workspace.</p></header>
      <section className="panel">
        <div className="panel-header"><div className="flex items-center gap-2"><Laptop className="size-4 text-success" /><h2 className="text-label-14">Local workspace</h2></div><span className="text-label-12-mono text-success">connected locally</span></div>
        <div className="panel-body"><p className="text-copy-13 text-muted">Studio talks to the local tam API at <code className="rounded bg-surface-raised px-1.5 py-0.5 text-foreground">http://localhost:8000</code> by default. Set <code className="rounded bg-surface-raised px-1.5 py-0.5 text-foreground">TAM_API_URL</code> when starting Studio to use another reachable API.</p></div>
      </section>
      <section className="panel">
        <div className="panel-header"><div className="flex items-center gap-2"><Key className="size-4 text-accent" /><h2 className="text-label-14">Assistant key</h2></div><span className="text-label-12-mono text-muted">OpenAI only</span></div>
        <div className="panel-body space-y-3">
          <p className="text-copy-13 text-muted">Your key is stored in this browser&apos;s session storage. tam does not write it to disk, log it, or send dataset rows with a chat request.</p>
          <div className="space-y-2"><label className="text-label-13" htmlFor="openai-key">OpenAI API key</label><input id="openai-key" type="password" autoComplete="off" className="field font-mono" placeholder="sk-..." value={apiKey} onChange={(event) => { setApiKey(event.target.value); setSaved(false); }} /></div>
          <div className="flex items-center gap-3"><button type="button" onClick={saveKey} className="btn-primary">Save for this session</button>{saved ? <span className="text-copy-12 text-success">Saved in this browser session.</span> : null}<button type="button" onClick={() => window.dispatchEvent(new CustomEvent("tam:open-assistant"))} className="inline-flex items-center gap-1.5 text-label-13 text-accent hover:underline"><ChatCircleDots className="size-4" />Open assistant</button></div>
        </div>
      </section>
      <section className="panel">
        <div className="panel-header"><div className="flex items-center gap-2"><CloudArrowUp className="size-4 text-accent" /><h2 className="text-label-14">Remote training — Hugging Face</h2></div>
          <span className={`text-label-12-mono ${hfStatus?.configured ? "text-success" : "text-danger"}`}>
            {hfStatus?.configured ? `configured via ${HF_TOKEN_SOURCE_LABELS[hfStatus.source ?? ""] ?? hfStatus.source}` : "not configured"}
          </span>
        </div>
        <div className="panel-body space-y-3">
          <p className="text-copy-13 text-muted">Remote training runs on Hugging Face Jobs, billed to your account. The token needs Jobs and repo write permissions. It is stored locally at <code className="rounded bg-surface-raised px-1.5 py-0.5 text-foreground">~/.tam/secrets/hf_token</code> with owner-only permissions — never in the database, workload bundles, or logs. An <code className="rounded bg-surface-raised px-1.5 py-0.5 text-foreground">HF_TOKEN</code> environment variable or <code className="rounded bg-surface-raised px-1.5 py-0.5 text-foreground">hf auth login</code> works too.</p>
          <div className="space-y-2"><label className="text-label-13" htmlFor="hf-token">Hugging Face token</label><input id="hf-token" type="password" autoComplete="off" className="field font-mono" placeholder="hf_..." value={hfToken} onChange={(event) => setHfToken(event.target.value)} /></div>
          <div className="flex items-center gap-3">
            <button type="button" onClick={saveHfToken} className="btn-primary">Save token</button>
            {hfStatus?.configured ? <button type="button" onClick={removeHfToken} className="btn-secondary">Remove</button> : null}
          </div>
        </div>
      </section>
    </div>
  );
}
