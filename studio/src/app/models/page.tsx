"use client";

import {
  Package,
  ArrowUpRight,
  Download,
  Copy,
  Terminal,
} from "@phosphor-icons/react";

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

export default function ModelsPage() {
  return (
    <div className="p-6 lg:p-8 max-w-6xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Models</h1>
        <p className="text-muted text-sm mt-1">
          Your trained models and client libraries.
        </p>
      </header>

      <section className="rounded-xl border border-border bg-surface">
        <div className="px-5 py-4 border-b border-border">
          <h2 className="text-sm font-medium">Trained Models</h2>
        </div>
        <div className="p-8 text-center">
          <Package className="w-10 h-10 text-muted mx-auto mb-3" />
          <p className="text-sm text-muted">
            No models yet. Train a model to see it here.
          </p>
        </div>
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
        <h2 className="text-sm font-medium mb-3">CLI Reference</h2>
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
