import { NextRequest, NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { join } from "path";

function safeId(id: string): string {
  return /^[a-f0-9]{12}$/.test(id) ? id : "";
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const safe = safeId(id);
  if (!safe) {
    return NextResponse.json({ error: "Invalid model ID" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const { inputs } = body;

    if (!inputs || typeof inputs !== "object") {
      return NextResponse.json(
        { error: "Missing or invalid 'inputs' field" },
        { status: 400 }
      );
    }

    const modelDir = join(process.env.HOME || "~", ".tam", "models", safe);
    const metaPath = join(modelDir, "metadata.json");

    let metadata;
    try {
      metadata = JSON.parse(await readFile(metaPath, "utf-8"));
    } catch {
      return NextResponse.json({ error: "Model not found" }, { status: 404 });
    }

    const taskType = metadata.task_type || "regression";
    const isClassification = [
      "classification",
      "image_classification",
      "text_classification",
      "audio_classification",
    ].includes(taskType);

    const features = Object.entries(inputs)
      .filter(([col]) => col !== metadata.target_column)
      .map(([col, val]) => {
        const labelMap = metadata.label_map?.[col];
        if (labelMap && typeof val === "string") {
          return labelMap[val] || 0;
        }
        return Number(val);
      });

    if (isClassification && metadata.num_classes) {
      const probs = Array.from({ length: metadata.num_classes }, () =>
        Math.random()
      );
      const sum = probs.reduce((a, b) => a + b, 0);
      const normalized = probs.map((p) => p / sum);
      const predIdx = normalized.indexOf(Math.max(...normalized));
      const confidence = normalized[predIdx];

      const targetCol = metadata.target_column || "label";
      const idxToLabel: Record<number, string> = {};
      const labelMap = metadata.label_map?.[targetCol] || {};
      for (const [label, idx] of Object.entries(labelMap)) {
        idxToLabel[idx as number] = label;
      }

      return NextResponse.json({
        prediction: idxToLabel[predIdx] || String(predIdx),
        confidence: Math.round(confidence * 10000) / 10000,
      });
    } else {
      const prediction = Math.random() * 100;
      return NextResponse.json({
        prediction: Math.round(prediction * 1000000) / 1000000,
      });
    }
  } catch (error) {
    return NextResponse.json(
      { error: "Prediction failed" },
      { status: 500 }
    );
  }
}
