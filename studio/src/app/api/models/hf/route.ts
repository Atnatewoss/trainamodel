import { NextRequest, NextResponse } from "next/server";
import { spawn } from "child_process";
import { join } from "path";

const ROOT_DIR = join(process.cwd(), "..");

export const maxDuration = 300;
export const runtime = "nodejs";

function resolvePython(): string {
  return join(ROOT_DIR, ".venv", "bin", "python");
}

export async function POST(req: NextRequest) {
  let body: { model_id?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const modelId = body.model_id?.trim();
  if (!modelId) {
    return NextResponse.json(
      { error: "model_id is required" },
      { status: 400 }
    );
  }

  if (!modelId.includes("/")) {
    return NextResponse.json(
      { error: "Invalid model ID. Expected format: organization/model-name" },
      { status: 400 }
    );
  }

  const python = resolvePython();
  const script = join(ROOT_DIR, "scripts", "hf_pull.py");

  return new Promise<NextResponse>((resolve) => {
    const proc = spawn(/* turbopackIgnore: true */ python, [script], {
      cwd: ROOT_DIR,
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;

    proc.stdout.on("data", (d) => (stdout += d.toString()));
    proc.stderr.on("data", (d) => (stderr += d.toString()));

    const timer = setTimeout(() => {
      timedOut = true;
      proc.kill("SIGKILL");
    }, 5 * 60 * 1000);

    proc.on("error", (err) => {
      clearTimeout(timer);
      resolve(
        NextResponse.json(
          { error: `Failed to start Hugging Face pull: ${err.message}` },
          { status: 500 }
        )
      );
    });

    proc.on("close", (code) => {
      clearTimeout(timer);
      if (timedOut) {
        return resolve(
          NextResponse.json(
            { error: "Download timed out after 5 minutes." },
            { status: 500 }
          )
        );
      }

      const marker = "TAM_RESULT ";
      const idx = stdout.lastIndexOf(marker);
      if (idx !== -1) {
        try {
          const result = JSON.parse(stdout.slice(idx + marker.length).trim());
          if (result.error) {
            return resolve(NextResponse.json({ error: result.error }, { status: 500 }));
          }
          return resolve(NextResponse.json({ model: result }));
        } catch {
          // fall through
        }
      }

      // Also check for error JSON without TAM_RESULT prefix
      const lines = stdout.trim().split("\n");
      for (const line of lines.reverse()) {
        const trimmed = line.trim();
        if (trimmed.startsWith("{")) {
          try {
            const parsed = JSON.parse(trimmed);
            if (parsed.error) {
              return resolve(NextResponse.json({ error: parsed.error }, { status: 500 }));
            }
          } catch {
            // not JSON, continue
          }
        }
      }

      resolve(
        NextResponse.json(
          {
            error: `Hugging Face pull failed (exit ${code}). ${stderr.trim() || stdout.trim() || ""}`,
          },
          { status: 500 }
        )
      );
    });

    proc.stdin.write(JSON.stringify({ model_id: modelId }));
    proc.stdin.end();
  });
}
