import { NextRequest, NextResponse } from "next/server";
import { spawn } from "child_process";
import { join } from "path";

const ROOT_DIR = join(process.cwd(), "..");
const DATA_DIR = join(ROOT_DIR, "datasets");

export const maxDuration = 300;
export const runtime = "nodejs";

function resolvePython(): string {
  const candidates = [
    join(ROOT_DIR, ".venv", "bin", "python"),
    "python3",
    "python",
  ];
  return candidates[0];
}

interface TrainRequest {
  source: string;
  type: "sample" | "loaded";
  name?: string;
  target?: string;
  task?: string;
  epochs?: number;
  batch_size?: number;
  lr?: number;
  optimizer?: string;
  optimizer_kwargs?: Record<string, unknown>;
  val_split?: number;
  test_split?: number;
  device?: string;
}

export async function POST(req: NextRequest) {
  let body: TrainRequest;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const source =
    body.type === "sample"
      ? join(DATA_DIR, body.source)
      : body.source;

  const config = {
    data: source,
    name: body.name,
    target: body.target,
    task: body.task,
    epochs: body.epochs ?? 10,
    batch_size: body.batch_size ?? 32,
    lr: body.lr ?? 0.001,
    optimizer: body.optimizer ?? "adam",
    optimizer_kwargs: body.optimizer_kwargs ?? {},
    val_split: body.val_split ?? 0.15,
    test_split: body.test_split ?? 0.15,
    device: body.device ?? "auto",
  };

  const python = resolvePython();
  const script = join(ROOT_DIR, "scripts", "train_entry.py");

  return new Promise<NextResponse>((resolve) => {
    const proc = spawn(python, [script], {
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
          {
            error: `Failed to start training: ${err.message}. Python/torch may be missing.`,
            logs: stderr,
          },
          { status: 500 }
        )
      );
    });

    proc.on("close", (code) => {
      clearTimeout(timer);
      if (timedOut) {
        return resolve(
          NextResponse.json(
            { error: "Training timed out after 5 minutes.", logs: stdout + stderr },
            { status: 500 }
          )
        );
      }

      const marker = "TAM_RESULT ";
      const idx = stdout.lastIndexOf(marker);
      if (idx !== -1) {
        try {
          const summary = JSON.parse(stdout.slice(idx + marker.length).trim());
          return resolve(
            NextResponse.json({ summary, logs: stdout.slice(0, idx).trimEnd(), exitCode: code })
          );
        } catch {
          // fall through to error handling
        }
      }

      resolve(
        NextResponse.json(
          {
            error: `Training failed (exit ${code}).`,
            logs: (stdout + stderr).trimEnd() || "No output produced.",
          },
          { status: 500 }
        )
      );
    });

    proc.stdin.write(JSON.stringify(config));
    proc.stdin.end();
  });
}