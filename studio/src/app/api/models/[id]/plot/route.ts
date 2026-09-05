import { NextRequest, NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { join } from "path";

function modelId(params: { id: string }): string {
  // Guard against path traversal; model ids are 12-char hex hashes.
  const id = params.id;
  if (!/^[a-f0-9]{12}$/.test(id)) {
    return "";
  }
  return id;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const safeId = modelId({ id });
  if (!safeId) {
    return NextResponse.json({ error: "Invalid model id" }, { status: 400 });
  }

  const modelsDir = join(process.env.HOME || "~", ".tam", "models");
  const plotPath = join(modelsDir, safeId, "training_curves.png");

  try {
    const image = await readFile(plotPath);
    return new NextResponse(image, {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Training plot not found" },
      { status: 404 }
    );
  }
}