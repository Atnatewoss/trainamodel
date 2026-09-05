"use client";

import { FileTs, Terminal } from "@phosphor-icons/react";

export default function IntegrationsPage() {
  return (
    <div className="p-6 lg:p-8 max-w-6xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Integrations</h1>
        <p className="text-muted text-sm mt-1">
          Integrate trained models into your applications using our Python and TypeScript SDKs.
        </p>
      </header>

      <section className="rounded-xl border border-border bg-surface overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center gap-2">
          <Terminal className="w-4 h-4 text-accent" />
          <h2 className="text-sm font-medium">Python Integration</h2>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-sm text-muted">
            Install the Python package and load your model for inference.
          </p>
          <pre className="font-mono text-xs text-muted bg-surface-raised p-4 rounded-lg overflow-x-auto">
            {`pip install tam-client\n\nfrom tam import TAMModel\n\nmodel = TAMModel.load("path/to/model")\nresult = model.predict({"feature": 1.0})\nprint(result)`}
          </pre>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-surface overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center gap-2">
          <FileTs className="w-4 h-4 text-accent" />
          <h2 className="text-sm font-medium">TypeScript Integration</h2>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-sm text-muted">
            Install the NPM package to use the model in Node.js or the browser.
          </p>
          <pre className="font-mono text-xs text-muted bg-surface-raised p-4 rounded-lg overflow-x-auto">
            {`npm install tam-client\n\nimport { TAMModel } from "tam-client";\n\nconst model = TAMModel.load("path/to/model");\nconst result = await model.predict({ feature: 1.0 });\nconsole.log(result);`}
          </pre>
        </div>
      </section>
    </div>
  );
}
