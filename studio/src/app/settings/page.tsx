"use client";

import { useState } from "react";
import { ChatCircleDots, Key, Laptop } from "@phosphor-icons/react";
import { useToast } from "@/components/toast/provider";

const KEY_NAME = "tam-openai-api-key";

export default function SettingsPage() {
  const { toast } = useToast();
  const [apiKey, setApiKey] = useState("");
  const [saved, setSaved] = useState(false);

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
        <div className="panel-header"><div className="flex items-center gap-2"><Key className="size-4 text-accent" /><h2 className="text-label-14">Hugging Face (remote training)</h2></div><span className="text-label-12-mono text-muted">Jobs API</span></div>
        <div className="panel-body space-y-3">
          <p className="text-copy-13 text-muted">Used to launch training jobs on Hugging Face compute. Stored in this browser session only.</p>
          <div className="space-y-2"><label className="text-label-13" htmlFor="hf-token">Hugging Face token</label><input id="hf-token" type="password" autoComplete="off" className="field font-mono" placeholder="hf_..." onChange={(event) => { const v = event.target.value.trim(); if (v) sessionStorage.setItem("tam-hf-token", v); else sessionStorage.removeItem("tam-hf-token"); }} /></div>
        </div>
      </section>
    </div>
  );
}
