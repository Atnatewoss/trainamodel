"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Database,
  Hash,
  Spinner,
  Table,
  Tag,
  Train,
  Trash,
} from "@phosphor-icons/react";
import { datasets as datasetApi } from "@/lib/api";
import type { DatasetInfo } from "@/lib/types";
import { formatNumber } from "@/lib/model";
import { formatDate } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { useToast } from "@/components/toast/provider";
import {
  CopyButton,
  EmptyState,
  PageSkeleton,
  StatStrip,
  TaskBadge,
} from "@/components/ui";

export default function DatasetDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const router = useRouter();
  const { toast } = useToast();
  const [dataset, setDataset] = useState<DatasetInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    datasetApi
      .get(id)
      .then((data) => {
        if (!cancelled) setDataset(data);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message || "Could not load dataset.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleDelete() {
    if (!dataset || deleting) return;
    if (
      !window.confirm(
        `Delete dataset "${dataset.name}"? Models trained on it are kept.`,
      )
    ) {
      return;
    }
    setDeleting(true);
    try {
      await datasetApi.delete(dataset.id);
      toast("Dataset deleted", "success");
      router.push("/datasets");
    } catch (e) {
      toast(errorMessage(e, "Delete failed"), "error");
      setDeleting(false);
    }
  }

  if (loading) return <PageSkeleton />;

  if (error || !dataset) {
    return (
      <div className="page space-y-6">
        <Link
          href="/datasets"
          className="inline-flex items-center gap-1.5 text-label-13 text-muted transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Datasets
        </Link>
        <section className="panel">
          <EmptyState
            icon={<Database className="size-5" />}
            title="Dataset not found"
            description={error || "This dataset may have been deleted."}
            action={
              <Link href="/datasets" className="btn btn-primary">
                Back to datasets
              </Link>
            }
          />
        </section>
      </div>
    );
  }

  return (
    <div className="page space-y-6">
      <header className="space-y-4">
        <Link
          href="/datasets"
          className="inline-flex items-center gap-1.5 text-label-13 text-muted transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Datasets
        </Link>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-heading-24 capitalize text-foreground">
                {dataset.name}
              </h1>
              <TaskBadge task={dataset.task} />
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="text-label-12-mono text-subtle">{dataset.id}</span>
              <CopyButton text={dataset.id} label="" />
            </div>
            <p className="mt-1 text-copy-13 text-muted">
              {dataset.filename || dataset.sourcePath || "Local dataset"}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href={`/training?dataset=${dataset.id}`}
              className="btn btn-primary"
            >
              <Train className="size-4" />
              Train model
            </Link>
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="btn btn-ghost text-danger hover:bg-danger-soft hover:text-danger"
            >
              {deleting ? (
                <Spinner className="size-4 animate-spin" />
              ) : (
                <Trash className="size-4" />
              )}
              Delete
            </button>
          </div>
        </div>
      </header>

      <StatStrip
        items={[
          {
            label: "Rows",
            value: formatNumber(dataset.rows),
            detail: "in the source file",
          },
          {
            label: "Columns",
            value: formatNumber(dataset.columns.length),
            detail: dataset.task ? `task: ${dataset.task}` : "schema inferred",
          },
          {
            label: "Size",
            value: dataset.size,
            detail: "on disk",
          },
          {
            label: "Added",
            value: dataset.createdAt ? formatDate(dataset.createdAt).split(",")[0] : "-",
            detail: dataset.createdAt ? "local import" : "unknown",
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="panel overflow-hidden lg:col-span-2">
          <div className="panel-header">
            <div className="flex items-center gap-2">
              <Table className="size-4 text-muted" />
              <h2 className="text-heading-16 text-foreground">Schema</h2>
            </div>
            <span className="text-label-12-mono text-subtle">
              {dataset.columns.length} columns
            </span>
          </div>

          {dataset.columnDetails.length === 0 ? (
            <EmptyState
              icon={<Table className="size-5" />}
              title="No schema available"
              description="The importer could not infer column metadata for this file type."
            />
          ) : (
            <div>
              <div className="hidden grid-cols-[32px_minmax(0,1fr)_120px_90px] gap-3 border-b border-border px-4 py-2 text-label-12 text-subtle sm:grid">
                <span>#</span>
                <span>Column</span>
                <span>Type</span>
                <span>Unique</span>
              </div>
              {dataset.columnDetails.map((column, index) => (
                <div
                  key={`${column.name}-${index}`}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-4 py-2.5 last:border-b-0 sm:grid-cols-[32px_minmax(0,1fr)_120px_90px]"
                >
                  <span className="hidden text-label-12-mono text-subtle sm:block">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="truncate text-label-13 text-foreground">
                    {column.name}
                  </span>
                  <span className="hidden text-label-12-mono text-muted sm:block">
                    {column.dtype || "-"}
                  </span>
                  <span className="text-right text-label-12-mono text-muted sm:text-left">
                    {column.unique_count !== undefined
                      ? formatNumber(column.unique_count)
                      : "-"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="space-y-4">
          <section className="panel p-4">
            <div className="flex items-center gap-2">
              <Tag className="size-4 text-muted" />
              <h2 className="text-heading-14 text-foreground">Training task</h2>
            </div>
            <p className="mt-2 text-copy-13 text-muted">
              {dataset.task
                ? `TAM detected this as a ${dataset.task.replace("_", " ")} dataset.`
                : "No task was detected. Choose one in training."}
            </p>
            <Link
              href={`/training?dataset=${dataset.id}`}
              className="btn btn-secondary mt-3 w-full"
            >
              Configure a run
              <ArrowRight className="size-4" />
            </Link>
          </section>

          <section className="panel p-4">
            <div className="flex items-center gap-2">
              <Hash className="size-4 text-muted" />
              <h2 className="text-heading-14 text-foreground">Source</h2>
            </div>
            <p className="mt-2 break-all text-label-12-mono text-muted">
              {dataset.sourcePath || dataset.filename || "unknown"}
            </p>
            {dataset.sourcePath ? (
              <CopyButton
                text={dataset.sourcePath}
                label="Copy source path"
                className="mt-2"
              />
            ) : null}
          </section>

          <section className="panel p-4">
            <div className="flex items-center gap-2">
              <Clock className="size-4 text-muted" />
              <h2 className="text-heading-14 text-foreground">Imported</h2>
            </div>
            <p className="mt-2 text-label-13 text-foreground">
              {formatDate(dataset.createdAt)}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
