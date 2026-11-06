"use client";

import { Code, FileTs, Terminal } from "@phosphor-icons/react";
import { CopyButton } from "./ui";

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
      lang: "HTTP",
      file: "request.sh",
      icon: Code,
      code: `curl -X POST http://localhost:8000/models/${id}/predict \\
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
      <p className="text-copy-13 text-muted">
        Generated client snippets for this model. Replace the placeholder input
        values with your real feature columns before calling predict.
      </p>

      {snippets.map((snippet) => {
        const Icon = snippet.icon;
        return (
          <section
            key={snippet.lang}
            className="overflow-hidden rounded-lg border border-border bg-surface"
          >
            <div className="flex items-center justify-between gap-3 border-b border-border px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <Icon className="size-4 shrink-0 text-accent" />
                <span className="text-label-13 text-foreground">
                  {snippet.lang}
                </span>
                <span className="chip h-5">{snippet.file}</span>
              </div>
              <CopyButton text={snippet.code} label="Copy" />
            </div>
            <pre className="overflow-x-auto bg-surface-raised p-4 text-copy-13-mono text-muted">
              {snippet.code}
            </pre>
          </section>
        );
      })}

      <section className="rounded-lg border border-border bg-surface p-4">
        <h3 className="text-label-13 text-foreground">Model artifacts</h3>
        <div className="mt-2 space-y-1">
          {artifacts.map((path) => (
            <p key={path} className="text-label-12-mono text-muted">
              {path}
            </p>
          ))}
        </div>
      </section>
    </div>
  );
}
