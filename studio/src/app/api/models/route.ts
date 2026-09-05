import { NextResponse } from "next/server";
import { readdir, readFile, stat } from "fs/promises";
import { join } from "path";

interface TrainedModel {
  id: string;
  name: string;
  task: string;
  model_class: string;
  optimizer: string;
  epochs: number;
  lr: number;
  target_column: string;
  device: string;
  created_at: string;
  split: {
    total: number;
    train: number;
    val: number;
    test: number;
  };
  test: Record<string, number | string | null>;
  num_features: number;
  num_classes: number;
  size_mb: number | null;
  has_plot: boolean;
}

function safeId(id: string): string {
  return /^[a-f0-9]{12}$/.test(id) ? id : "";
}

async function readModel(id: string): Promise<TrainedModel | null> {
  const safe = safeId(id);
  if (!safe) return null;

  const dir = join(process.env.HOME || "~", ".tam", "models", safe);
  const metaPath = join(dir, "metadata.json");

  try {
    const meta = JSON.parse(await readFile(metaPath, "utf-8"));

    let size = null;
    try {
      const modelStat = await stat(join(dir, "model.pt"));
      size = modelStat.size / (1024 * 1024);
    } catch {
      size = null;
    }

    let hasPlot = false;
    try {
      hasPlot = await stat(join(dir, "training_curves.png")).then(() => true);
    } catch {
      hasPlot = false;
    }

    return {
      id: safe,
      name: meta.dataset_name || meta.name || safe,
      task: meta.task_type || "unknown",
      model_class: meta.model_class || "",
      optimizer: meta.optimizer || "unknown",
      epochs: meta.epochs ?? 0,
      lr: meta.lr ?? 0,
      target_column: meta.target_column || "",
      device: meta.device || "",
      created_at: meta.created_at || "",
      split: meta.split || {},
      test: meta.test || {},
      num_features: meta.num_features ?? 0,
      num_classes: meta.num_classes ?? 0,
      size_mb: size,
      has_plot: hasPlot,
    };
  } catch {
    return null;
  }
}

export async function GET() {
  const modelsDir = join(process.env.HOME || "~", ".tam", "models");
  let dirs: string[] = [];
  try {
    dirs = await readdir(modelsDir);
  } catch {
    return NextResponse.json({ models: [] });
  }

  const models = (
    await Promise.all(dirs.map((d) => readModel(d)))
  ).filter((m): m is TrainedModel => m !== null);

  models.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));

  return NextResponse.json({ models });
}