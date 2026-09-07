import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import { join } from "path";
import { homedir } from "os";

export const maxDuration = 120;
export const runtime = "nodejs";

const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB

const ALLOWED_EXTENSIONS = new Set([
  ".csv", ".json", ".jsonl", ".parquet", ".xlsx", ".tsv",
  ".png", ".jpg", ".jpeg", ".webp", ".gif",
  ".wav", ".mp3", ".flac", ".ogg",
  ".zip", ".tar", ".gz", ".tgz",
  ".txt",
]);

export async function POST(req: NextRequest) {
  const TAM_DIR = join(homedir(), ".tam", "datasets");

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    // Validate file size
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: `File too large. Maximum size is ${MAX_FILE_SIZE / 1024 / 1024}MB` },
        { status: 400 }
      );
    }

    // Validate file extension
    const fileName = file.name;
    const ext = "." + fileName.split(".").pop()?.toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        { error: `Unsupported file type: ${ext}. Allowed: ${Array.from(ALLOWED_EXTENSIONS).join(", ")}` },
        { status: 400 }
      );
    }

    // Create dataset name from filename
    const name = fileName
      .replace(/\.[^.]+$/, "")
      .replace(/[_-]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());

    // Create dataset directory
    const datasetId = name.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
    const datasetDir = join(TAM_DIR, datasetId);
    await mkdir(datasetDir, { recursive: true });

    // Save the file
    const buffer = Buffer.from(await file.arrayBuffer());
    const filePath = join(datasetDir, fileName);
    await writeFile(filePath, buffer);

    // Try to get column/row info for CSV files
    let columns: string[] = [];
    let numRows: number | null = null;

    if (fileName.endsWith(".csv")) {
      try {
        const text = buffer.toString("utf-8");
        const lines = text.split("\n").filter((l) => l.trim());
        if (lines.length > 0) {
          columns = lines[0].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
          numRows = Math.max(0, lines.length - 1);
        }
      } catch {
        // ignore parse errors
      }
    }

    // Save metadata.json so the datasets API can find this
    const metadata = {
      name,
      id: datasetId,
      source_path: filePath,
      num_rows: numRows,
      task_type: null,
      size_bytes: buffer.length,
      columns: columns.map((c) => ({ name: c })),
      created_at: new Date().toISOString(),
    };
    await writeFile(join(datasetDir, "metadata.json"), JSON.stringify(metadata, null, 2));

    return NextResponse.json({
      dataset: {
        name,
        id: datasetId,
        path: filePath,
        filename: fileName,
        columns,
        num_rows: numRows,
        size_bytes: buffer.length,
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Upload failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
