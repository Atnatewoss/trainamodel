"use client";

import { useState } from "react";
import { CaretDown, Download, Spinner } from "@phosphor-icons/react";
import { useToast } from "@/components/toast/provider";
import { formatBytes } from "@/lib/model";

type Progress = { percent: number; downloaded: number; total: number };

/**
 * Downloads a Hugging Face snapshot into the local model store.
 *
 * Repos that ship a TAM checkpoint (`model.pt` + `metadata.json`) become
 * fine-tunable base models; other snapshots are listed on the Models page.
 */
export function HuggingFaceModelImport({
  onDownloaded,
}: {
  onDownloaded?: (modelId: string) => void | Promise<void>;
}) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [modelId, setModelId] = useState("");
  const [pulling, setPulling] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);

  const valid = modelId.trim().includes("/");

  async function download() {
    const id = modelId.trim();
    if (!id || !valid || pulling) return;
    setPulling(true);
    setError(null);
    setProgress({ percent: 0, downloaded: 0, total: 0 });

    try {
      const { models } = await import("@/lib/api");
      const started = (await models.importHuggingFace(id)) as { job_id?: string };
      if (!started.job_id) throw new Error("Download did not start");

      let status: {
        status?: string;
        percent?: number;
        downloaded_bytes?: number;
        total_bytes?: number;
        error?: string;
      } = {};
      let attempts = 0;

      do {
        await new Promise((resolve) => setTimeout(resolve, 500));
        status = (await models.huggingFaceJob(started.job_id)) as typeof status;
        setProgress({
          percent: status.percent ?? 0,
          downloaded: status.downloaded_bytes ?? 0,
          total: status.total_bytes ?? 0,
        });
        attempts += 1;
      } while (status.status === "running" && attempts < 1200);

      if (status.status !== "done") {
        throw new Error(status.error || "Hugging Face download failed");
      }

      setModelId("");
      toast(`Downloaded "${id}" from Hugging Face`, "success");
      await onDownloaded?.(id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Download failed");
    } finally {
      setPulling(false);
      setProgress(null);
    }
  }

  return (
    <div className="rounded-md border border-border bg-surface">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
      >
        <span className="flex items-center gap-2 text-label-13 text-foreground">
          <Download className="size-4 text-muted" />
          Download a base model from Hugging Face
        </span>
        <CaretDown
          className={`size-3.5 text-muted transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open ? (
        <div className="space-y-2 border-t border-border px-3 py-3">
          <div className="flex gap-2">
            <input
              type="text"
              value={modelId}
              onChange={(event) => {
                setModelId(event.target.value);
                setError(null);
              }}
              placeholder="owner/model"
              disabled={pulling}
              className="field flex-1"
              aria-label="Hugging Face model ID"
            />
            <button
              type="button"
              onClick={download}
              disabled={pulling || !valid}
              className="btn btn-primary shrink-0"
            >
              {pulling ? <Spinner className="size-3.5 animate-spin" /> : null}
              {pulling && progress && progress.total > 0
                ? `${progress.percent}%`
                : "Download"}
            </button>
          </div>

          {pulling && progress ? (
            <div className="space-y-1">
              <div
                className="h-1.5 overflow-hidden rounded-full bg-surface-raised"
                role="progressbar"
                aria-valuenow={progress.percent}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full bg-accent transition-[width] duration-200"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
              <div className="flex justify-between text-label-12-mono text-muted">
                <span>{progress.percent}%</span>
                <span>
                  {formatBytes(progress.downloaded)} / {formatBytes(progress.total)}
                </span>
              </div>
            </div>
          ) : null}

          {error ? <p className="text-copy-12 text-danger">{error}</p> : null}

          <p className="text-copy-12 text-muted">
            A snapshot becomes a fine-tuning base only when the repo ships a{" "}
            <code className="text-copy-13-mono">model.pt</code> and{" "}
            <code className="text-copy-13-mono">metadata.json</code> for a TAM architecture.
            Other snapshots land on the Models page and cannot be trained yet.
          </p>
        </div>
      ) : null}
    </div>
  );
}
