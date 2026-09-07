import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import { join } from "path";
import { homedir } from "os";

export const maxDuration = 120;
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let body: { url?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const url = body.url?.trim();
  if (!url) {
    return NextResponse.json({ error: "URL is required" }, { status: 400 });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return NextResponse.json({ error: "Invalid URL format" }, { status: 400 });
  }

  const TAM_DIR = join(homedir(), ".tam", "datasets");

  try {
    // Fetch the file
    const res = await fetch(url, {
      headers: { "User-Agent": "TAM-Studio/1.0" },
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `Failed to download: HTTP ${res.status} ${res.statusText}` },
        { status: 500 }
      );
    }

    const contentDisposition = res.headers.get("content-disposition");
    let fileName = "";

    // Try to get filename from Content-Disposition
    if (contentDisposition) {
      const match = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
      if (match) {
        fileName = match[1].replace(/['"]/g, "");
      }
    }

    // Fallback to URL path
    if (!fileName) {
      const pathParts = parsedUrl.pathname.split("/").filter(Boolean);
      fileName = pathParts[pathParts.length - 1] || "dataset";
      // Remove query params from filename
      fileName = fileName.split("?")[0];
    }

    // Ensure we have a reasonable extension
    if (!fileName.includes(".")) {
      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("csv")) fileName += ".csv";
      else if (contentType.includes("json")) fileName += ".json";
      else if (contentType.includes("parquet")) fileName += ".parquet";
      else if (contentType.includes("zip")) fileName += ".zip";
      else if (contentType.includes("html")) fileName += ".csv";
      else fileName += ".csv";
    }

    // Create a dataset name from the filename
    const name = fileName
      .replace(/\.[^.]+$/, "")
      .replace(/[_-]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());

    // Create dataset directory
    const datasetId = name.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
    const datasetDir = join(TAM_DIR, datasetId);
    await mkdir(datasetDir, { recursive: true });

    // Download and save the file
    const buffer = Buffer.from(await res.arrayBuffer());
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
    const msg = e instanceof Error ? e.message : "Download failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
