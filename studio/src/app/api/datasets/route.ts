import { NextResponse } from "next/server";
import { readdir, stat } from "fs/promises";
import { join, extname } from "path";

const DATASETS_DIR = join(process.cwd(), "..", "datasets");
const TAM_DATASETS_DIR = join(
  process.env.HOME || "~",
  ".tam",
  "datasets"
);

interface DatasetInfo {
  id: string;
  name: string;
  filename: string;
  rows: number | null;
  type: "sample" | "loaded";
  task: string | null;
  size: string;
  columns: string[];
}

async function getSampleDatasets(): Promise<DatasetInfo[]> {
  try {
    const files = await readdir(DATASETS_DIR);
    const datasets: DatasetInfo[] = [];

    for (const file of files) {
      if (![".csv", ".json", ".jsonl", ".parquet"].includes(extname(file))) {
        continue;
      }

      const filePath = join(DATASETS_DIR, file);
      const fileStat = await stat(filePath);
      const name = file.replace(extname(file), "");

      const info: DatasetInfo = {
        id: name,
        name: name,
        filename: file,
        rows: await countRows(filePath),
        type: "sample",
        task: inferTask(name),
        size: formatSize(fileStat.size),
        columns: await getColumns(filePath),
      };

      datasets.push(info);
    }

    return datasets;
  } catch {
    return [];
  }
}

async function getLoadedDatasets(): Promise<DatasetInfo[]> {
  try {
    const dirs = await readdir(TAM_DATASETS_DIR);
    const datasets: DatasetInfo[] = [];

    for (const dir of dirs) {
      const metaPath = join(TAM_DATASETS_DIR, dir, "metadata.json");
      try {
        const { readFile } = await import("fs/promises");
        const meta = JSON.parse(await readFile(metaPath, "utf-8"));

        datasets.push({
          id: meta.id,
          name: meta.name,
          filename: meta.source_path || "",
          rows: meta.num_rows,
          type: "loaded",
          task: meta.task_type,
          size: formatSize(meta.size_bytes),
          columns: (meta.columns || []).map((c: { name: string }) => c.name),
        });
      } catch {
        continue;
      }
    }

    return datasets;
  } catch {
    return [];
  }
}

async function countRows(filePath: string): Promise<number> {
  try {
    const { readFile } = await import("fs/promises");
    const content = await readFile(filePath, "utf-8");
    const lines = content.split("\n").filter((l) => l.trim());
    return Math.max(0, lines.length - 1);
  } catch {
    return 0;
  }
}

async function getColumns(filePath: string): Promise<string[]> {
  try {
    const { readFile } = await import("fs/promises");
    const content = await readFile(filePath, "utf-8");
    const firstLine = content.split("\n")[0];
    return firstLine.split(",").map((c) => c.trim().replace(/"/g, ""));
  } catch {
    return [];
  }
}

function inferTask(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("spam") || n.includes("sentiment")) return "text classification";
  if (n.includes("house") || n.includes("student") || n.includes("price"))
    return "regression";
  if (n.includes("weather") || n.includes("rain")) return "classification";
  return "classification";
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function GET() {
  const [samples, loaded] = await Promise.all([
    getSampleDatasets(),
    getLoadedDatasets(),
  ]);

  return NextResponse.json({ samples, loaded });
}
