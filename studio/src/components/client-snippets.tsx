"use client";

import { useState } from "react";
import {
  CheckCircle,
  Copy,
  Terminal,
  FileTs,
  Code,
} from "@phosphor-icons/react";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  function copy() {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  return (
    <button
      onClick={copy}
      className="flex items-center gap-1.5 text-[11px] text-muted hover:text-foreground transition-colors"
    >
      {copied ? (
        <CheckCircle weight="fill" className="w-3.5 h-3.5 text-success" />
      ) : (
        <Copy className="w-3.5 h-3.5" />
      )}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

interface ClientSnippetsProps {
  id: string;
  modelPath: string;
  target: string;
  hasPlot?: boolean;
}

export function ClientSnippets({
  id,
  modelPath,
  target,
  hasPlot = false,
}: ClientSnippetsProps) {
  const targetSafe = target || "<target_column>";

  const snippets = [
    {
      lang: "Python",
      file: "predict.py",
      icon: Terminal,
      code: `from tam import TAMModel

model = TAMModel.load("${modelPath}")

inputs = {
    # Add input values for your features here
    # "feature_1": 0.0,
}
result = model.predict(inputs)
print(result)  # predicted "${targetSafe}"`,
    },
    {
      lang: "TypeScript",
      file: "predict.ts",
      icon: FileTs,
      code: `import { TAMModel } from "tam-client";

const model = TAMModel.load("${modelPath}");

const inputs = {
  // Add input values for your features here
  // feature_1: 0.0,
};
const result = await model.predict(inputs);
console.log(result); // predicted "${targetSafe}"`,
    },
    {
      lang: "HTTP / cURL",
      file: "request.sh",
      icon: Code,
      code: `curl -X POST http://localhost:3000/api/v1/models/${id}/predict \\
  -H "Content-Type: application/json" \\
  -d '{"inputs": {
    // add feature values here
  }}'`,
    },
  ];

  const artifacts = [
    `${modelPath}/model.pt`,
    `${modelPath}/metadata.json`,
    ...(hasPlot ? [`${modelPath}/training_curves.png`] : []),
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Client snippets generated for this model. Replace the placeholder input
        values with your real feature columns before calling predict.
      </p>
      {snippets.map((s) => {
        const Icon = s.icon;
        return (
          <div
            key={s.lang}
            className="rounded-lg border border-border bg-surface overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-border">
              <div className="flex items-center gap-2">
                <Icon className="w-4 h-4 text-accent" />
                <span className="text-sm font-medium">{s.lang}</span>
                <span className="text-xs font-mono text-muted bg-surface-raised px-1.5 py-0.5 rounded">
                  {s.file}
                </span>
              </div>
              <CopyButton text={s.code} />
            </div>
            <pre className="font-mono text-xs text-muted bg-surface-raised p-4 overflow-x-auto">
              {s.code}
            </pre>
          </div>
        );
      })}
      <div className="rounded-lg border border-border bg-surface p-4 space-y-2">
        <p className="text-sm font-medium">Model artifacts</p>
        <div className="space-y-1 font-mono text-xs text-muted">
          {artifacts.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      </div>
    </div>
  );
}