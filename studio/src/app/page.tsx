"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight, Database, Package, Pulse, Sparkle } from "@phosphor-icons/react";
import { datasets, health, models } from "@/lib/api";
import type { DatasetInfo, ModelSummary } from "@/lib/types";

type Workspace = { datasets: DatasetInfo[]; models: ModelSummary[]; online: boolean };

export default function OverviewPage() {
  const [workspace, setWorkspace] = useState<Workspace>({ datasets: [], models: [], online: false });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.allSettled([health.check(), datasets.list(), models.list()]).then(([healthResult, datasetResult, modelResult]) => {
      if (!active) return;
      setWorkspace({ online: healthResult.status === "fulfilled", datasets: datasetResult.status === "fulfilled" ? datasetResult.value.datasets : [], models: modelResult.status === "fulfilled" ? modelResult.value.models : [] });
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  return <div className="page space-y-9">
    <header className="grid gap-4 border-b border-border pb-7 lg:grid-cols-[1fr_auto] lg:items-end">
      <div><p className="text-label-12 text-accent">LOCAL WORKSPACE</p><h1 className="mt-2 text-heading-32">Make the next model easy to ship.</h1><p className="mt-3 max-w-xl text-copy-15 text-muted">Bring in a dataset, train locally, and hand your application a typed client.</p></div>
      <div className="flex items-center gap-2 text-label-12-mono text-muted"><span className={`size-2 rounded-full ${workspace.online ? "bg-success" : "bg-warning"}`} />{loading ? "checking local API" : workspace.online ? "local API connected" : "local API offline"}</div>
    </header>

    <section className="grid gap-px overflow-hidden rounded-lg border border-border bg-border md:grid-cols-3">
      <StatusCard icon={<Database className="size-5" />} label="Datasets" value={loading ? "..." : String(workspace.datasets.length)} href="/datasets" action="Open datasets" />
      <StatusCard icon={<Package className="size-5" />} label="Models" value={loading ? "..." : String(workspace.models.length)} href="/models" action="Open models" />
      <StatusCard icon={<Pulse className="size-5" />} label="Runtime" value={workspace.online ? "Ready" : "Offline"} href="/settings" action="Check connection" />
    </section>

    {workspace.datasets.length === 0 && !loading ? <section className="rounded-lg border border-border bg-surface px-6 py-8 lg:px-8"><div className="max-w-2xl"><Sparkle className="size-5 text-accent" weight="duotone" /><h2 className="mt-4 text-heading-20">Start with a dataset.</h2><p className="mt-2 text-copy-14 text-muted">Upload a tabular file, point tam at a local source, or use a labelled image folder through the CLI. Studio will show the local datasets once the API is running.</p><Link href="/datasets" className="btn-primary mt-5">Add a dataset <ArrowRight className="size-4" /></Link></div></section> : null}

    <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div><h2 className="text-heading-20">Workflow</h2><div className="mt-4 grid gap-3"><WorkflowStep number="01" title="Prepare data" detail="Inspect your local files and confirm the task tam detects." href="/datasets" /><WorkflowStep number="02" title="Train a model" detail="Choose a dataset, set training options, and keep execution on your machine." href="/training" /><WorkflowStep number="03" title="Use the result" detail="Inspect saved models and generate the client your application needs." href="/models" /></div></div>
      <aside className="rounded-lg border border-border bg-surface-raised p-5"><p className="text-label-12 text-subtle">NEED A HAND?</p><h2 className="mt-3 text-heading-16">Open the Studio assistant.</h2><p className="mt-2 text-copy-13 text-muted">Use the chat button in the top bar for help with supported local workflows. Dataset rows are not sent automatically.</p></aside>
    </section>
  </div>;
}

function StatusCard({ icon, label, value, href, action }: { icon: ReactNode; label: string; value: string; href: string; action: string }) {
  return <Link href={href} className="group bg-surface p-5 transition-colors hover:bg-surface-raised"><div className="flex items-center justify-between text-accent">{icon}<ArrowRight className="size-4 opacity-0 transition-opacity group-hover:opacity-100" /></div><p className="mt-8 text-label-13 text-muted">{label}</p><p className="mt-1 text-heading-24">{value}</p><p className="mt-5 text-copy-12 text-muted">{action}</p></Link>;
}

function WorkflowStep({ number, title, detail, href }: { number: string; title: string; detail: string; href: string }) {
  return <Link href={href} className="group grid grid-cols-[48px_1fr_auto] items-center gap-4 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-border-strong hover:bg-surface-raised"><span className="text-label-13-mono text-accent">{number}</span><span><span className="block text-label-14">{title}</span><span className="mt-1 block text-copy-12 text-muted">{detail}</span></span><ArrowRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" /></Link>;
}
