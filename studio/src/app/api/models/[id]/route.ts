import { NextResponse } from "next/server";
import { readFile, stat } from "fs/promises";
import { join } from "path";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!/^[a-f0-9]{12}$/.test(id)) {
    return NextResponse.json({ error: "Invalid model id" }, { status: 400 });
  }

  const dir = join(process.env.HOME || "~", ".tam", "models", id);
  const metaPath = join(dir, "metadata.json");

  try {
    const meta = JSON.parse(await readFile(metaPath, "utf-8"));
    const plotStat = await stat(join(dir, "training_curves.png")).catch(() => null);
    const modelStat = await stat(join(dir, "model.pt")).catch(() => null);

    return NextResponse.json({
      ...meta,
      id,
      has_plot: plotStat !== null,
      size_mb: modelStat ? modelStat.size / (1024 * 1024) : null,
      model_path: dir,
    });
  } catch {
    return NextResponse.json({ error: "Model not found" }, { status: 404 });
  }
}