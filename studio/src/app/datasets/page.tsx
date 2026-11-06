"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CaretRight,
  Database,
  Download,
  FileCsv,
  FileJs,
  Folder,
  Hash,
  Link as LinkIcon,
  MagnifyingGlass,
  Plus,
  Spinner,
  Table,
  Upload,
  X,
} from "@phosphor-icons/react";
import { datasets as datasetApi } from "@/lib/api";
import type { DatasetInfo } from "@/lib/types";
import { formatBytes, formatNumber, formatTask } from "@/lib/model";
import { errorMessage } from "@/lib/errors";
import { formatShortDate } from "@/lib/dates";
import { useToast } from "@/components/toast/provider";
import {
  EmptyState,
  PageHeader,
  PageSkeleton,
  StatStrip,
  TaskBadge,
} from "@/components/ui";

type AddMethod = "upload" | "url" | "kaggle";

const recommendedDatasets = [
  { url: "https://raw.githubusercontent.com/datasciencedojo/datasets/master/titanic.csv", name: "Titanic", task: "classification", desc: "datasciencedojo - 891 rows" },
  { url: "https://raw.githubusercontent.com/datasciencedojo/datasets/master/insurance.csv", name: "Insurance", task: "regression", desc: "datasciencedojo - 1338 rows" },
  { url: "https://raw.githubusercontent.com/datasciencedojo/datasets/master/loan_prediction.csv", name: "Loan Prediction", task: "classification", desc: "datasciencedojo - 614 rows" },
  { url: "https://raw.githubusercontent.com/datasciencedojo/datasets/master/mushroom.csv", name: "Mushroom", task: "classification", desc: "datasciencedojo - 8124 rows" },
  { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/iris.csv", name: "Iris", task: "classification", desc: "seaborn - 150 rows" },
  { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/penguins.csv", name: "Penguins", task: "classification", desc: "seaborn - 344 rows" },
  { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/tips.csv", name: "Restaurant Tips", task: "regression", desc: "seaborn - 244 rows" },
  { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/diamonds.csv", name: "Diamonds", task: "regression", desc: "seaborn - 53940 rows" },
  { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/mpg.csv", name: "MPG", task: "regression", desc: "seaborn - 398 rows" },
  { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/titanic.csv", name: "Titanic (seaborn)", task: "classification", desc: "seaborn - 891 rows" },
  { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/pima-indians-diabetes.data.csv", name: "Pima Diabetes", task: "classification", desc: "brownlee - 768 rows" },
  { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/housing.csv", name: "Boston Housing", task: "regression", desc: "brownlee - 506 rows" },
  { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/sonar.csv", name: "Sonar", task: "classification", desc: "brownlee - 208 rows" },
  { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/wine.csv", name: "Wine Quality", task: "classification", desc: "brownlee - 178 rows" },
  { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/airline-passengers.csv", name: "Airline Passengers", task: "regression", desc: "brownlee - 144 rows" },
  { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/cars.json", name: "Cars", task: "regression", desc: "vega - 406 rows" },
  { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/stocks.csv", name: "Stock Prices", task: "regression", desc: "vega - 1074 rows" },
  { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/seattle-weather.csv", name: "Seattle Weather", task: "regression", desc: "vega - 1461 rows" },
  { url: "https://raw.githubusercontent.com/owid/co2-data/master/owid-co2-data.csv", name: "OWID CO2", task: "regression", desc: "Our World in Data - 50K+ rows" },
  { url: "https://raw.githubusercontent.com/fivethirtyeight/data/master/nfl-elo/nfl_games.csv", name: "NFL Games", task: "classification", desc: "FiveThirtyEight - 18K rows" },
];

const kaggleDatasets = [
  { id: "kaggle/titanic", name: "Titanic", task: "classification", desc: "Classic survival prediction" },
  { id: "kaggle/house-prices-advanced-regression-techniques", name: "House Prices", task: "regression", desc: "Ames housing regression" },
  { id: "uciml/iris", name: "Iris", task: "classification", desc: "Classic flower classification" },
  { id: "uciml/wine-quality", name: "Wine Quality", task: "regression", desc: "Red wine quality scoring" },
  { id: "kaggle/california-housing-prices", name: "California Housing", task: "regression", desc: "District housing prices" },
  { id: "kaggle/heart-disease-prediction", name: "Heart Disease", task: "classification", desc: "Heart disease risk prediction" },
  { id: "kaggle/credit-card-fraud-detection", name: "Credit Card Fraud", task: "classification", desc: "Fraudulent transaction detection" },
  { id: "kaggle/customer-churn-prediction", name: "Customer Churn", task: "classification", desc: "Telecom customer churn" },
  { id: "kaggle/breast-cancer-wisconsin", name: "Breast Cancer", task: "classification", desc: "Wisconsin diagnosis data" },
  { id: "kaggle/cat-vs-dog", name: "Cats vs Dogs", task: "image classification", desc: "Pet image classification" },
];

const formats = [
  { ext: ".csv", icon: FileCsv },
  { ext: ".json", icon: FileJs },
  { ext: ".jsonl", icon: FileJs },
  { ext: ".parquet", icon: FileCsv },
  { ext: ".xlsx", icon: FileCsv },
  { ext: ".png", icon: FileCsv },
  { ext: ".wav", icon: FileCsv },
  { ext: ".zip", icon: Folder },
];

export default function DatasetsPage() {
  const { toast } = useToast();
  const [datasets, setDatasets] = useState<DatasetInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [taskFilter, setTaskFilter] = useState("all");
  const [sortFilter, setSortFilter] = useState("newest");

  const [addOpen, setAddOpen] = useState(false);
  const [addMethod, setAddMethod] = useState<AddMethod>("upload");
  const [url, setUrl] = useState("");
  const [recSearch, setRecSearch] = useState("");
  const [recTaskFilter, setRecTaskFilter] = useState("all");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [urlLoading, setUrlLoading] = useState(false);
  const [kaggleLoading, setKaggleLoading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [kaggleError, setKaggleError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    datasetApi
      .list()
      .then((data) => {
        if (!cancelled) setDatasets(data.datasets);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message || "Could not load datasets.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const tasks = useMemo(
    () => Array.from(new Set(datasets.map((dataset) => dataset.task).filter(Boolean))).sort(),
    [datasets],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const result = datasets.filter((dataset) => {
      if (taskFilter !== "all" && dataset.task !== taskFilter) return false;
      if (!q) return true;
      return [dataset.name, dataset.id, dataset.filename, dataset.task]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(q));
    });

    result.sort((a, b) => {
      if (sortFilter === "newest") {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortFilter === "oldest") {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      return a.name.localeCompare(b.name);
    });
    return result;
  }, [datasets, search, taskFilter, sortFilter]);

  const totalRows = useMemo(
    () => datasets.reduce((sum, dataset) => sum + (dataset.rows || 0), 0),
    [datasets],
  );
  const totalSize = useMemo(
    () => datasets.reduce((sum, dataset) => sum + dataset.sizeBytes, 0),
    [datasets],
  );

  const canReset = search || taskFilter !== "all" || sortFilter !== "newest";

  function addDataset(dataset: DatasetInfo) {
    setDatasets((current) => [dataset, ...current.filter((item) => item.id !== dataset.id)]);
  }

  function closeDialog() {
    setAddOpen(false);
    setUrl("");
    setUploadError(null);
    setUrlError(null);
    setKaggleError(null);
    setRecSearch("");
  }

  async function handleFile(file: File) {
    setUploading(true);
    setUploadError(null);
    try {
      const data = await datasetApi.upload(file);
      addDataset(data.dataset);
      toast(`Added "${data.dataset.name}"`, "success");
      closeDialog();
    } catch (e) {
      setUploadError(errorMessage(e, "Upload failed"));
    } finally {
      setUploading(false);
    }
  }

  async function handleUrl(overrideUrl?: string) {
    const target = (overrideUrl || url).trim();
    if (!target) return;
    setUrlLoading(true);
    setUrlError(null);
    try {
      const data = await datasetApi.importUrl(target);
      addDataset(data.dataset);
      toast(`Added "${data.dataset.name}"`, "success");
      closeDialog();
    } catch (e) {
      setUrlError(errorMessage(e, "Import failed"));
    } finally {
      setUrlLoading(false);
    }
  }

  async function handleKaggle(overrideId?: string) {
    const identifier = (overrideId || url).trim();
    if (!identifier || !identifier.includes("/")) return;
    setKaggleLoading(true);
    setKaggleError(null);
    try {
      const data = await datasetApi.importKaggle(identifier);
      addDataset(data.dataset);
      toast(`Imported "${data.dataset.name}"`, "success");
      closeDialog();
    } catch (e) {
      setKaggleError(errorMessage(e, "Import failed"));
    } finally {
      setKaggleLoading(false);
    }
  }

  const recommendations = (addMethod === "kaggle" ? kaggleDatasets : recommendedDatasets).filter(
    (dataset) => {
      const q = recSearch.trim().toLowerCase();
      if (recTaskFilter !== "all" && dataset.task !== recTaskFilter) return false;
      if (!q) return true;
      return [dataset.name, dataset.desc, dataset.task]
        .some((value) => value.toLowerCase().includes(q));
    },
  );

  if (loading) return <PageSkeleton />;

  return (
    <div className="page space-y-6">
      <PageHeader
        title="Datasets"
        description="Load the data you want to train on. Files stay on this machine."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}>
            <Plus className="size-4" />
            Add dataset
          </button>
        }
      />

      {error ? (
        <div className="panel border-danger/30 bg-danger-soft px-4 py-3 text-copy-13 text-danger">
          {error}
        </div>
      ) : null}

      <StatStrip
        items={[
          { label: "Datasets", value: formatNumber(datasets.length), detail: "available locally" },
          { label: "Rows", value: totalRows ? totalRows.toLocaleString() : "0", detail: "across all files" },
          { label: "Storage", value: formatBytes(totalSize), detail: "on disk" },
          { label: "Task types", value: formatNumber(tasks.length), detail: "detected from data" },
        ]}
      />

      <section className="panel overflow-hidden">
        <div className="panel-header flex-col items-stretch gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-heading-16 text-foreground">All datasets</h2>
            <p className="mt-0.5 text-copy-12 text-muted">
              {filtered.length} of {datasets.length} dataset{datasets.length === 1 ? "" : "s"}
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-64">
              <MagnifyingGlass className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search datasets..."
                className="field pl-8"
              />
            </div>

            <select
              value={sortFilter}
              onChange={(event) => setSortFilter(event.target.value)}
              className="field w-full sm:w-[130px]"
              aria-label="Sort datasets"
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="name">Name</option>
            </select>

            <select
              value={taskFilter}
              onChange={(event) => setTaskFilter(event.target.value)}
              className="field w-full sm:w-[150px]"
              aria-label="Filter by task"
            >
              <option value="all">All tasks</option>
              {tasks.map((task) => (
                <option key={task} value={task as string}>
                  {formatTask(task as string)}
                </option>
              ))}
            </select>

            {canReset ? (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setTaskFilter("all");
                  setSortFilter("newest");
                }}
                className="btn btn-ghost btn-sm"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Database className="size-5" />}
            title={datasets.length === 0 ? "No datasets yet" : "No matches"}
            description={
              datasets.length === 0
                ? "Add a CSV, JSON, Parquet, image, audio, or archive file to get started."
                : "Try a different search or reset the filters."
            }
            action={
              datasets.length === 0 ? (
                <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}>
                  <Plus className="size-4" />
                  Add dataset
                </button>
              ) : null
            }
          />
        ) : (
          <div>
            <div className="hidden grid-cols-[minmax(0,1fr)_110px_88px_84px_88px_112px_16px] gap-3 border-b border-border px-4 py-2 text-label-12 text-subtle sm:grid">
              <span>Name</span>
              <span>Task</span>
              <span>Rows</span>
              <span>Columns</span>
              <span>Size</span>
              <span>Added</span>
              <span />
            </div>

            {filtered.map((dataset) => (
              <Link
                key={dataset.id}
                href={`/datasets/${dataset.id}`}
                className="row-link grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_110px_88px_84px_88px_112px_16px]"
              >
                <div className="min-w-0">
                  <p className="truncate text-label-13 capitalize text-foreground">
                    {dataset.name}
                  </p>
                  <p className="mt-0.5 truncate text-label-12-mono text-subtle">
                    {dataset.filename || dataset.sourcePath || dataset.id}
                  </p>
                </div>

                <div className="hidden sm:block">
                  {dataset.task ? (
                    <TaskBadge task={dataset.task} />
                  ) : (
                    <span className="text-label-13 text-subtle">-</span>
                  )}
                </div>

                <span className="hidden text-label-13-mono text-muted sm:block">
                  {formatNumber(dataset.rows)}
                </span>

                <span className="hidden items-center gap-1 text-label-12-mono text-muted sm:flex">
                  <Hash className="size-3" />
                  {dataset.columns.length}
                </span>

                <span className="hidden text-label-12-mono text-muted sm:block">
                  {dataset.size}
                </span>

                <span className="hidden text-label-12-mono text-subtle sm:block">
                  {formatShortDate(dataset.createdAt)}
                </span>

                <div className="flex items-center justify-end gap-2">
                  <span className="flex items-center gap-1 text-label-12-mono text-subtle sm:hidden">
                    <Table className="size-3" />
                    {formatNumber(dataset.rows)}
                  </span>
                  <ArrowRight className="size-3.5 text-subtle" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {addOpen ? (
        <div
          className="dialog-overlay fixed inset-0 z-[70] flex items-end justify-center bg-black/55 p-3 backdrop-blur-[2px] sm:items-center sm:p-6"
          onMouseDown={closeDialog}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-dataset-title"
            className="dialog-content flex max-h-[88dvh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-border bg-surface-overlay shadow-[var(--shadow-overlay)]"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-border px-4 py-3.5">
              <div>
                <h2 id="add-dataset-title" className="text-heading-16 text-foreground">
                  Add dataset
                </h2>
                <p className="mt-0.5 text-copy-12 text-muted">
                  Upload a file, fetch a URL, or import from Kaggle.
                </p>
              </div>
              <button type="button" onClick={closeDialog} className="icon-btn" aria-label="Close">
                <X className="size-4" />
              </button>
            </div>

            <div className="flex gap-1 border-b border-border bg-surface px-3 py-2">
              {[
                { id: "upload" as const, label: "Upload", icon: Upload },
                { id: "url" as const, label: "From URL", icon: LinkIcon },
                { id: "kaggle" as const, label: "Kaggle", icon: Download },
              ].map((method) => {
                const Icon = method.icon;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => {
                      setAddMethod(method.id);
                      setUrl("");
                      setRecSearch("");
                      setRecTaskFilter("all");
                    }}
                    className={
                      addMethod === method.id
                        ? "btn btn-secondary btn-sm border-border-strong text-foreground"
                        : "btn btn-ghost btn-sm"
                    }
                  >
                    <Icon className="size-3.5" />
                    {method.label}
                  </button>
                );
              })}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {addMethod === "upload" ? (
                <div className="space-y-4">
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    accept=".csv,.json,.jsonl,.parquet,.xlsx,.tsv,.png,.jpg,.jpeg,.webp,.gif,.wav,.mp3,.flac,.ogg,.zip,.tar,.gz,.tgz,.txt"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) handleFile(file);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(event) => {
                      event.preventDefault();
                      setDragging(false);
                      const file = event.dataTransfer.files?.[0];
                      if (file) handleFile(file);
                    }}
                    className={
                      dragging
                        ? "flex w-full flex-col items-center justify-center rounded-lg border border-dashed border-accent bg-accent-soft px-6 py-12 text-center"
                        : "flex w-full flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface-raised px-6 py-12 text-center transition-colors hover:border-accent/50 hover:bg-accent-soft"
                    }
                  >
                    {uploading ? (
                      <Spinner className="mb-3 size-7 animate-spin text-accent" />
                    ) : (
                      <Upload className="mb-3 size-7 text-muted" />
                    )}
                    <span className="text-label-13 text-foreground">
                      {uploading ? "Uploading..." : "Drop a file here or browse"}
                    </span>
                    <span className="mt-1 text-copy-12 text-muted">
                      CSV, JSON, Parquet, images, audio, ZIP. Max 100 MB.
                    </span>
                  </button>

                  {uploadError ? (
                    <p className="text-copy-13 text-danger">{uploadError}</p>
                  ) : null}

                  <div className="flex flex-wrap gap-1.5">
                    {formats.map((format) => {
                      const Icon = format.icon;
                      return (
                        <span key={format.ext} className="chip">
                          <Icon className="size-3" />
                          {format.ext}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type={addMethod === "url" ? "url" : "text"}
                      value={url}
                      onChange={(event) => {
                        setUrl(event.target.value);
                        setUrlError(null);
                        setKaggleError(null);
                      }}
                      placeholder={
                        addMethod === "url"
                          ? "https://example.com/dataset.csv"
                          : "e.g. uciml/iris"
                      }
                      disabled={urlLoading || kaggleLoading}
                      autoFocus
                      className="field flex-1"
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          if (addMethod === "url") {
                            handleUrl();
                          } else {
                            handleKaggle();
                          }
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => (addMethod === "url" ? handleUrl() : handleKaggle())}
                      disabled={
                        urlLoading ||
                        kaggleLoading ||
                        !url.trim() ||
                        (addMethod === "kaggle" && !url.includes("/"))
                      }
                      className="btn btn-primary"
                    >
                      {urlLoading || kaggleLoading ? (
                        <Spinner className="size-3.5 animate-spin" />
                      ) : addMethod === "url" ? (
                        "Fetch"
                      ) : (
                        "Import"
                      )}
                    </button>
                  </div>

                  {addMethod === "url" ? (
                    <p className="text-copy-12 text-muted">
                      Public URLs, Google Drive, and Hugging Face dataset files are supported.
                    </p>
                  ) : (
                    <div className="rounded-md border border-accent/25 bg-accent-soft p-3">
                      <p className="text-label-13 text-accent">Kaggle token required</p>
                      <ol className="mt-1.5 list-inside list-decimal space-y-1 text-copy-12 text-muted">
                        <li>
                          Open{" "}
                          <a
                            href="https://www.kaggle.com/settings"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-accent hover:underline"
                          >
                            kaggle.com/settings
                          </a>
                          .
                        </li>
                        <li>Create a new API token, which downloads kaggle.json.</li>
                        <li>
                          Move it to{" "}
                          <code className="text-label-12-mono text-foreground">
                            ~/.kaggle/kaggle.json
                          </code>
                          .
                        </li>
                      </ol>
                    </div>
                  )}

                  {(addMethod === "url" ? urlError : kaggleError) ? (
                    <p className="text-copy-13 text-danger">
                      {addMethod === "url" ? urlError : kaggleError}
                    </p>
                  ) : null}

                  <div className="space-y-2">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-label-12 text-muted">Recommended</p>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <div className="relative">
                          <MagnifyingGlass className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
                          <input
                            type="search"
                            value={recSearch}
                            onChange={(event) => setRecSearch(event.target.value)}
                            placeholder="Filter..."
                            className="field h-8 w-full pl-8 sm:w-44"
                          />
                        </div>
                        <div className="flex gap-1">
                          {["all", "classification", "regression"].map((task) => (
                            <button
                              key={task}
                              type="button"
                              onClick={() => setRecTaskFilter(task)}
                              className={
                                recTaskFilter === task
                                  ? "btn btn-secondary btn-sm text-foreground"
                                  : "btn btn-ghost btn-sm"
                              }
                            >
                              {task === "all" ? "All" : formatTask(task)}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="overflow-hidden rounded-md border border-border">
                      {recommendations.length === 0 ? (
                        <p className="px-3 py-8 text-center text-copy-13 text-muted">
                          No recommendations match.
                        </p>
                      ) : (
                        recommendations.map((dataset) => {
                          const key = "url" in dataset ? dataset.url : dataset.id;
                          const isBusy = urlLoading || kaggleLoading;
                          return (
                            <button
                              key={key}
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                if ("url" in dataset) {
                                  setUrl(dataset.url);
                                  handleUrl(dataset.url);
                                } else {
                                  setUrl(dataset.id);
                                  handleKaggle(dataset.id);
                                }
                              }}
                              className="flex w-full items-center gap-3 border-b border-border px-3 py-2.5 text-left transition-colors last:border-b-0 hover:bg-surface-raised disabled:opacity-50"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="truncate text-label-13 text-foreground">
                                    {dataset.name}
                                  </span>
                                  <TaskBadge task={dataset.task} />
                                </div>
                                <p className="mt-0.5 truncate text-label-12-mono text-subtle">
                                  {dataset.desc}
                                </p>
                              </div>
                              {isBusy ? (
                                <Spinner className="size-3.5 animate-spin text-accent" />
                              ) : (
                                <CaretRight className="size-3.5 text-subtle" />
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-border bg-surface px-4 py-2.5">
              <p className="truncate text-label-12-mono text-subtle">
                Everything is stored in ~/.tam/datasets
              </p>
              <a
                href="https://github.com/anomalyco/trainamodel"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-label-12 text-muted transition-colors hover:text-foreground"
              >
                Docs
                <ArrowUpRight className="size-3" />
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
