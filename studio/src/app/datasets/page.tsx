"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Upload,
  FileCsv,
  FileJs,
  Folder,
  CheckCircle,
  Spinner,
  Database,
  Table,
  Hash,
  Tag,
  MagnifyingGlass,
  ArrowUpRight,
  Link as LinkIcon,
  Download,
} from "@phosphor-icons/react";
import { formatBytes, formatTask } from "@/lib/model";
import { useToast } from "@/components/toast/provider";

type AddMethod = "upload" | "url" | "kaggle" | "huggingface";

interface DatasetInfo {
  id: string;
  name: string;
  filename: string;
  rows: number | null;
  type: "loaded";
  task: string | null;
  size: string;
  columns: string[];
}

interface ImportedDataset {
  id?: string;
  name?: string;
  filename?: string;
  path?: string;
  num_rows?: number | null;
  size_bytes?: number;
  columns?: string[];
  files?: string[];
}

interface SourceItem {
  key: string;
  name: string;
  task: string;
  desc: string;
}

interface KaggleSource extends SourceItem {
  identifier: string;
}

interface HuggingFaceSource extends SourceItem {
  repoId: string;
  filePath?: string;
}

const kaggleSources: KaggleSource[] = [
  { key: "kaggle/titanic", identifier: "kaggle/titanic", name: "Titanic", task: "classification", desc: "Classic survival prediction" },
  { key: "kaggle/house-prices-advanced-regression-techniques", identifier: "kaggle/house-prices-advanced-regression-techniques", name: "House Prices", task: "regression", desc: "Ames housing regression" },
  { key: "uciml/iris", identifier: "uciml/iris", name: "Iris", task: "classification", desc: "Classic flower classification" },
  { key: "uciml/wine-quality", identifier: "uciml/wine-quality", name: "Wine Quality", task: "regression", desc: "Red wine quality scoring" },
  { key: "kaggle/california-housing-prices", identifier: "kaggle/california-housing-prices", name: "California Housing", task: "regression", desc: "California district housing prices" },
  { key: "kaggle/heart-disease-prediction", identifier: "kaggle/heart-disease-prediction", name: "Heart Disease", task: "classification", desc: "Heart disease risk prediction" },
  { key: "kaggle/diabetes-prediction", identifier: "kaggle/diabetes-prediction", name: "Diabetes Prediction", task: "classification", desc: "Pima diabetes prediction" },
  { key: "kaggle/credit-card-fraud-detection", identifier: "kaggle/credit-card-fraud-detection", name: "Credit Card Fraud", task: "classification", desc: "Fraudulent transaction detection" },
  { key: "kaggle/customer-churn-prediction", identifier: "kaggle/customer-churn-prediction", name: "Customer Churn", task: "classification", desc: "Telecom customer churn" },
  { key: "kaggle/breast-cancer-wisconsin", identifier: "kaggle/breast-cancer-wisconsin", name: "Breast Cancer", task: "classification", desc: "Wisconsin breast cancer diagnosis" },
  { key: "kaggle/cat-vs-dog", identifier: "kaggle/cat-vs-dog", name: "Cats vs Dogs", task: "image classification", desc: "Pet image classification" },
  { key: "kaggle/flowers-classification", identifier: "kaggle/flowers-classification", name: "Flowers", task: "image classification", desc: "5 flower species recognition" },
];

const huggingFaceSources: HuggingFaceSource[] = [
  { key: "scikit-learn/iris::Iris.csv", repoId: "scikit-learn/iris", filePath: "Iris.csv", name: "Iris", task: "classification", desc: "scikit-learn - 150 rows" },
  { key: "mstz/titanic::titanic.csv", repoId: "mstz/titanic", filePath: "titanic.csv", name: "Titanic", task: "classification", desc: "mstz - survival prediction" },
  { key: "mstz/pima::pima/train.csv", repoId: "mstz/pima", filePath: "pima/train.csv", name: "Pima Diabetes", task: "classification", desc: "mstz - diabetes diagnosis" },
  { key: "mstz/breast::cancer/train.csv", repoId: "mstz/breast", filePath: "cancer/train.csv", name: "Breast Cancer", task: "classification", desc: "mstz - tumour diagnosis" },
  { key: "mstz/german::loan/train.csv", repoId: "mstz/german", filePath: "loan/train.csv", name: "German Credit", task: "classification", desc: "mstz - credit risk" },
  { key: "mstz/heart_failure::death/train.csv", repoId: "mstz/heart_failure", filePath: "death/train.csv", name: "Heart Failure", task: "classification", desc: "mstz - mortality risk" },
  { key: "mstz/spambase::spambase/train.csv", repoId: "mstz/spambase", filePath: "spambase/train.csv", name: "Spam Base", task: "classification", desc: "mstz - email spam" },
  { key: "mstz/bank::subscription/train.csv", repoId: "mstz/bank", filePath: "subscription/train.csv", name: "Bank Marketing", task: "classification", desc: "mstz - term deposit" },
  { key: "mstz/sonar::sonar/train.csv", repoId: "mstz/sonar", filePath: "sonar/train.csv", name: "Sonar", task: "classification", desc: "mstz - mines vs rocks" },
  { key: "mstz/ionosphere::ionosphere/train.csv", repoId: "mstz/ionosphere", filePath: "ionosphere/train.csv", name: "Ionosphere", task: "classification", desc: "mstz - radar returns" },
  { key: "mstz/seeds::seeds/train.csv", repoId: "mstz/seeds", filePath: "seeds/train.csv", name: "Seeds", task: "classification", desc: "mstz - wheat varieties" },
  { key: "mstz/wine::wine/train.csv", repoId: "mstz/wine", filePath: "wine/train.csv", name: "Wine Quality", task: "regression", desc: "mstz - quality score" },
  { key: "mstz/diamonds::diamonds.csv", repoId: "mstz/diamonds", filePath: "diamonds.csv", name: "Diamonds", task: "regression", desc: "mstz - price prediction" },
  { key: "mstz/abalone::abalone/train.csv", repoId: "mstz/abalone", filePath: "abalone/train.csv", name: "Abalone", task: "regression", desc: "mstz - age from measurements" },
  { key: "mstz/student_performance::math/train.csv", repoId: "mstz/student_performance", filePath: "math/train.csv", name: "Student Performance", task: "regression", desc: "mstz - maths grades" },
  { key: "mstz/electricity::electricity/train.csv", repoId: "mstz/electricity", filePath: "electricity/train.csv", name: "Electricity", task: "regression", desc: "mstz - energy demand" },
];

const supportedFormats = [
  { ext: ".csv", icon: FileCsv, color: "text-accent" },
  { ext: ".json", icon: FileJs, color: "text-success" },
  { ext: ".jsonl", icon: FileJs, color: "text-success" },
  { ext: ".parquet", icon: FileCsv, color: "text-warning" },
  { ext: ".xlsx", icon: FileCsv, color: "text-warning" },
  { ext: ".zip", icon: Folder, color: "text-muted" },
  { ext: ".tar.gz", icon: Folder, color: "text-muted" },
];

function formatSize(sizeBytes?: number) {
  if (!sizeBytes) return "?";
  return sizeBytes < 1024 * 1024
    ? `${(sizeBytes / 1024).toFixed(1)} KB`
    : `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

function toDatasetInfo(dataset: ImportedDataset): DatasetInfo {
  return {
    id: dataset.id || dataset.name || "dataset",
    name: dataset.name || dataset.id || "Dataset",
    filename: dataset.filename || dataset.files?.[0] || dataset.path || "",
    rows: dataset.num_rows ?? null,
    type: "loaded",
    task: null,
    size: formatSize(dataset.size_bytes),
    columns: dataset.columns || [],
  };
}

export default function DatasetsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [addMethod, setAddMethod] = useState<AddMethod | null>(null);
  const [url, setUrl] = useState("");
  const [dragging, setDragging] = useState(false);
  const [loaded, setLoaded] = useState<DatasetInfo[]>([]);
  const [kaggleImporting, setKaggleImporting] = useState(false);
  const [kaggleError, setKaggleError] = useState<string | null>(null);
  const [kaggleSelected, setKaggleSelected] = useState<string | null>(null);
  const [hfRepo, setHfRepo] = useState("");
  const [hfFilePath, setHfFilePath] = useState("");
  const [hfImporting, setHfImporting] = useState(false);
  const [hfProgress, setHfProgress] = useState<{
    percent: number;
    downloaded: number;
    total: number;
  } | null>(null);
  const [hfError, setHfError] = useState<string | null>(null);
  const [hfSelected, setHfSelected] = useState<string | null>(null);
  const [urlLoading, setUrlLoading] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [taskFilter, setTaskFilter] = useState("all");
  const [sortFilter, setSortFilter] = useState("newest");

  useEffect(() => {
    let cancelled = false;
    import("@/lib/api").then(({ datasets }) =>
      datasets.list().then((data: unknown) => {
        const result = data as { datasets?: DatasetInfo[] };
        if (cancelled) return;
        setLoaded(result.datasets || []);
      })
    ).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  function upsertDataset(dataset: DatasetInfo) {
    setLoaded((previous) => [
      ...previous.filter((existing) => existing.id !== dataset.id),
      dataset,
    ]);
  }

  async function handleKaggleImport(identifier: string) {
    if (!identifier || !identifier.includes("/")) return;
    setKaggleSelected(identifier);
    setKaggleImporting(true);
    setKaggleError(null);
    try {
      const { datasets } = await import("@/lib/api");
      const data = await datasets.importKaggle(identifier);
      const dataset = toDatasetInfo(data.dataset);
      upsertDataset(dataset);
      setAddMethod(null);
      toast(`Imported "${dataset.name}" from Kaggle`, "success");
    } catch (error: unknown) {
      setKaggleError(error instanceof Error ? error.message : "Import failed");
    } finally {
      setKaggleImporting(false);
    }
  }

  async function handleHuggingFaceImport(repoId: string, filePath?: string) {
    const repo = repoId.trim();
    const file = (filePath ?? "").trim();
    if (!repo || !repo.includes("/")) return;
    setHfSelected(file ? `${repo}::${file}` : repo);
    setHfImporting(true);
    setHfError(null);
    setHfProgress({ percent: 0, downloaded: 0, total: 0 });
    try {
      const { datasets } = await import("@/lib/api");
      const started = (await datasets.importHuggingFaceJob(repo, file || undefined)) as {
        job_id?: string;
      };
      if (!started.job_id) throw new Error("Import did not start");

      let status: {
        status?: string;
        percent?: number;
        downloaded_bytes?: number;
        total_bytes?: number;
        dataset?: ImportedDataset;
        error?: string;
      } = {};
      let attempts = 0;

      do {
        await new Promise((resolve) => setTimeout(resolve, 400));
        status = (await datasets.huggingFaceJob(started.job_id)) as typeof status;
        setHfProgress({
          percent: status.percent ?? 0,
          downloaded: status.downloaded_bytes ?? 0,
          total: status.total_bytes ?? 0,
        });
        attempts += 1;
      } while (status.status === "running" && attempts < 1500);

      if (status.status !== "done" || !status.dataset) {
        throw new Error(status.error || "Hugging Face import failed");
      }

      const dataset = toDatasetInfo(status.dataset);
      upsertDataset(dataset);
      setHfRepo("");
      setHfFilePath("");
      setAddMethod(null);
      toast(`Imported "${dataset.name}" from Hugging Face`, "success");
    } catch (error: unknown) {
      setHfError(error instanceof Error ? error.message : "Import failed");
    } finally {
      setHfImporting(false);
      setHfProgress(null);
    }
  }

  async function handleUrlLoad() {
    const datasetUrl = url.trim();
    if (!datasetUrl) return;
    setUrlLoading(true);
    setUrlError(null);
    try {
      const { datasets } = await import("@/lib/api");
      const data = await datasets.importUrl(datasetUrl);
      const dataset = toDatasetInfo(data.dataset);
      upsertDataset(dataset);
      setUrl("");
      setAddMethod(null);
      toast(`Loaded "${dataset.name}" from URL`, "success");
    } catch (error: unknown) {
      setUrlError(error instanceof Error ? error.message : "Download failed");
    } finally {
      setUrlLoading(false);
    }
  }

  async function handleFileUpload(file: File) {
    setUploading(true);
    setUploadError(null);
    try {
      const { datasets } = await import("@/lib/api");
      const data = await datasets.upload(file);
      const dataset = toDatasetInfo(data.dataset);
      upsertDataset(dataset);
      setAddMethod(null);
      toast(`Loaded "${dataset.name}" from file`, "success");
    } catch (error: unknown) {
      setUploadError(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  const allDatasets = useMemo(() => loaded, [loaded]);

  const tasks = useMemo(
    () => Array.from(new Set(allDatasets.map((d) => d.task).filter(Boolean))).sort(),
    [allDatasets]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const result = allDatasets.filter((d) => {
      if (typeFilter !== "all" && d.type !== typeFilter) return false;
      if (taskFilter !== "all" && d.task !== taskFilter) return false;
      if (!q) return true;
      return [d.name, d.id, d.filename, d.task]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(q));
    });
    result.sort((a, b) => {
      return sortFilter === "newest"
        ? b.id.localeCompare(a.id)
        : a.id.localeCompare(b.id);
    });
    return result;
  }, [allDatasets, search, typeFilter, taskFilter, sortFilter]);

  const canReset = search || typeFilter !== "all" || taskFilter !== "all" || sortFilter !== "newest";

  return (
    <div className="p-4 lg:p-5 max-w-6xl space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Datasets</h1>
          <p className="text-muted text-sm mt-1">
            Bring a local file, a direct download URL, or a public Hub dataset.
          </p>
        </div>
      </header>

      {/* Add Data Section */}
      <section className="rounded-lg border border-border bg-surface">
        <div className="px-4 py-3 border-b border-border">
          <h2 className="text-sm font-medium">Add Data</h2>
        </div>
        <div className="p-4 space-y-3">
          {/* Method selector */}
          <div className="flex flex-wrap gap-2">
            {([
              { id: "upload" as const, label: "Upload File", icon: Upload },
              { id: "url" as const, label: "From URL", icon: LinkIcon },
              { id: "huggingface" as const, label: "From Hugging Face", icon: Database },
              { id: "kaggle" as const, label: "From Kaggle", icon: Download },
            ]).map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  onClick={() => setAddMethod(addMethod === m.id ? null : m.id)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                    addMethod === m.id
                      ? "border-accent bg-accent/5 text-accent"
                      : "border-border text-muted hover:text-foreground hover:border-border/80"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Upload method */}
          {addMethod === "upload" && (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept=".csv,.json,.jsonl,.parquet,.xlsx,.tsv,.zip,.tar,.gz,.bz2,.tgz"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileUpload(file);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
              />
              <div
                className={`border border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer ${
                  dragging
                    ? "border-accent bg-accent/5"
                    : "border-border hover:border-accent/40 bg-surface-raised"
                }`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleFileUpload(file);
                }}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploading ? (
                  <Spinner className="w-8 h-8 text-accent mx-auto mb-3 animate-spin" />
                ) : (
                  <Upload className="w-8 h-8 text-muted mx-auto mb-3" />
                )}
                <p className="text-sm text-muted">
                  {uploading ? "Uploading..." : "Drop files here or "}
                  {!uploading && <span className="text-accent font-medium">browse</span>}
                </p>
                <p className="text-xs text-muted mt-1">
                  CSV, TSV, JSON, JSONL, Parquet, XLSX, or a labelled-image archive
                </p>
              </div>
              {uploadError && (
                <p className="text-xs text-danger">{uploadError}</p>
              )}
            </div>
          )}

          {/* URL method */}
          {addMethod === "url" && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="url"
                  value={url}
                  onChange={(e) => { setUrl(e.target.value); setUrlError(null); }}
                  placeholder="https://example.com/dataset.csv"
                  disabled={urlLoading}
                  className="flex-1 px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-colors disabled:opacity-50"
                />
                <button
                  onClick={handleUrlLoad}
                  disabled={urlLoading || !url.trim()}
                  className="px-4 py-2 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                >
                  {urlLoading ? (
                    <>
                      <Spinner className="w-3.5 h-3.5 animate-spin" />
                      Loading...
                    </>
                  ) : (
                    "Load"
                  )}
                </button>
              </div>
              {urlError && (
                <p className="text-xs text-danger">{urlError}</p>
              )}
              <p className="text-xs text-muted">
                Paste a public direct-download URL for a supported file or archive. Hugging Face and Kaggle have separate import options.
              </p>
            </div>
          )}

          {/* Hugging Face method */}
          {addMethod === "huggingface" && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={hfRepo}
                  onChange={(e) => { setHfRepo(e.target.value); setHfError(null); setHfSelected(null); }}
                  placeholder="e.g. scikit-learn/iris"
                  disabled={hfImporting}
                  className="flex-1 px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-colors disabled:opacity-50"
                />
                <input
                  type="text"
                  value={hfFilePath}
                  onChange={(e) => { setHfFilePath(e.target.value); setHfError(null); setHfSelected(null); }}
                  placeholder="File path, if the repo has several"
                  disabled={hfImporting}
                  className="flex-1 px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-colors disabled:opacity-50"
                />
                <button
                  onClick={() => handleHuggingFaceImport(hfRepo, hfFilePath)}
                  disabled={hfImporting || !hfRepo.trim().includes("/")}
                  className="px-4 py-2 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                >
                  {hfImporting ? (
                    <>
                      <Spinner className="w-3.5 h-3.5 animate-spin" />
                      {hfProgress && hfProgress.total > 0
                        ? `${hfProgress.percent}%`
                        : "Starting..."}
                    </>
                  ) : (
                    "Import"
                  )}
                </button>
              </div>
              {hfImporting && hfProgress && (
                <div className="space-y-1">
                  <div
                    className="h-1.5 overflow-hidden rounded-full bg-surface-raised"
                    role="progressbar"
                    aria-valuenow={hfProgress.percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className="h-full bg-accent transition-[width] duration-200"
                      style={{ width: `${hfProgress.percent}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-muted font-mono">
                    <span>{hfProgress.percent}%</span>
                    <span>
                      {formatBytes(hfProgress.downloaded)} / {formatBytes(hfProgress.total)}
                    </span>
                  </div>
                </div>
              )}
              {hfError && (
                <p className="text-xs text-danger">{hfError}</p>
              )}
              <div className="rounded-lg border border-accent/30 bg-accent/5 p-3 space-y-1.5">
                <p className="text-xs font-medium text-accent">Public datasets, no token needed</p>
                <ol className="text-[11px] text-muted space-y-0.5 list-decimal list-inside">
                  <li>Find a dataset on <a href="https://huggingface.co/datasets" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">huggingface.co/datasets</a></li>
                  <li>Copy its ID, for example <code className="font-mono bg-surface-raised px-1 rounded">scikit-learn/iris</code></li>
                  <li>Add a file path only when the repo has several tabular files</li>
                </ol>
                <p className="text-[10px] text-muted">Imports one public CSV, TSV, JSON, JSONL, Parquet, or XLSX file. Gated and private datasets are not supported.</p>
              </div>

              <SourcePicker
                title="Popular Datasets"
                items={huggingFaceSources}
                selectedKey={hfSelected}
                browseHref="https://huggingface.co/datasets"
                browseLabel="Browse Hugging Face"
                disabled={hfImporting}
                onPick={(item) => {
                  const source = item as HuggingFaceSource;
                  setHfRepo(source.repoId);
                  setHfFilePath(source.filePath || "");
                  setHfError(null);
                  handleHuggingFaceImport(source.repoId, source.filePath);
                }}
              />
            </div>
          )}

          {/* Kaggle method */}
          {addMethod === "kaggle" && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={url}
                  onChange={(e) => { setUrl(e.target.value); setKaggleError(null); setKaggleSelected(null); }}
                  placeholder="e.g. zillow/zecon"
                  disabled={kaggleImporting}
                  className="flex-1 px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-colors disabled:opacity-50"
                />
                <button
                  onClick={() => handleKaggleImport(url.trim())}
                  disabled={kaggleImporting || !url.trim() || !url.trim().includes("/")}
                  className="px-4 py-2 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                >
                  {kaggleImporting ? (
                    <>
                      <Spinner className="w-3.5 h-3.5 animate-spin" />
                      Importing...
                    </>
                  ) : (
                    "Import"
                  )}
                </button>
              </div>
              {kaggleError && (
                <p className="text-xs text-danger">{kaggleError}</p>
              )}
              <div className="rounded-lg border border-accent/30 bg-accent/5 p-3 space-y-1.5">
                <p className="text-xs font-medium text-accent">Free API token (30 seconds)</p>
                <ol className="text-[11px] text-muted space-y-0.5 list-decimal list-inside">
                  <li>Go to <a href="https://www.kaggle.com/settings" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">kaggle.com/settings</a></li>
                  <li>Click <span className="font-medium text-foreground">Create New API Token</span> (downloads kaggle.json)</li>
                  <li>Move it to <code className="font-mono bg-surface-raised px-1 rounded">~/.kaggle/kaggle.json</code></li>
                </ol>
                <p className="text-[10px] text-muted">Rate limit: ~1000 requests/hour. Token is free, never expires.</p>
              </div>

              <SourcePicker
                title="Popular Datasets"
                items={kaggleSources}
                selectedKey={kaggleSelected}
                browseHref="https://www.kaggle.com/datasets"
                browseLabel="Browse Kaggle"
                disabled={kaggleImporting}
                onPick={(item) => {
                  const source = item as KaggleSource;
                  setUrl(source.identifier);
                  setKaggleError(null);
                  handleKaggleImport(source.identifier);
                }}
              />
            </div>
          )}
        </div>
      </section>

      {/* Loaded Datasets Table */}
      <section className="rounded-lg border border-border bg-surface overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-medium">All Datasets</h2>
          <span className="text-xs text-muted">
            {filtered.length} of {allDatasets.length} dataset{allDatasets.length === 1 ? "" : "s"}
          </span>
        </div>

        <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="relative w-full sm:w-72 shrink-0">
            <MagnifyingGlass className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, filename..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-border bg-background text-foreground text-sm placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-colors"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sortFilter}
              onChange={(e) => setSortFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 transition-colors"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 transition-colors"
            >
              <option value="all">All types</option>
              <option value="loaded">Loaded</option>
            </select>
            <select
              value={taskFilter}
              onChange={(e) => setTaskFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 transition-colors"
            >
              <option value="all">All tasks</option>
              {tasks.map((t) => (
                <option key={t as string} value={t as string}>
                  {formatTask(t as string)}
                </option>
              ))}
            </select>
            {canReset && (
              <button
                onClick={() => {
                  setSearch("");
                  setTypeFilter("all");
                  setTaskFilter("all");
                  setSortFilter("newest");
                }}
                className="text-xs text-muted hover:text-foreground transition-colors underline"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>

        <div className="divide-y divide-border">
          {filtered.length === 0 ? (
            <div className="p-8 text-center">
              <Database className="w-10 h-10 text-muted mx-auto mb-3" />
              <p className="text-sm text-muted">
                {allDatasets.length === 0
                  ? "No datasets yet. Add data above."
                  : "No datasets match your filters."}
              </p>
            </div>
          ) : (
            filtered.map((ds, index) => (
              <div
                key={ds.id}
                onClick={() => router.push(`/datasets/${ds.id}`)}
                className="group flex flex-col lg:flex-row lg:items-center justify-between p-4 hover:bg-surface-raised cursor-pointer transition-colors gap-4"
              >
                <div className="flex-1 min-w-0 flex items-start gap-3">
                  <span className="text-[11px] font-mono text-muted mt-0.5 w-4 shrink-0">{index + 1}.</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-medium capitalize truncate">{ds.name}</h3>
                      <span className="flex shrink-0 items-center gap-1 text-[10px] text-success bg-success/10 px-1.5 py-0.5 rounded-sm border border-success/20">
                        <CheckCircle weight="fill" className="w-3 h-3" />
                        Imported
                      </span>
                    </div>
                    <p className="text-xs text-muted mt-1 font-mono truncate">{ds.filename}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted lg:w-3/5">
                  <div className="flex items-center gap-1.5 w-24 shrink-0">
                    <Table className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{ds.rows?.toLocaleString() ?? "?"} rows</span>
                  </div>
                  <div className="flex items-center gap-1.5 w-20 shrink-0">
                    <Hash className="w-3.5 h-3.5 shrink-0" />
                    <span>{ds.columns.length} cols</span>
                  </div>
                  <div className="flex items-center gap-1.5 w-16 shrink-0">
                    <Database className="w-3.5 h-3.5 shrink-0" />
                    <span>{ds.size}</span>
                  </div>
                  <div className="w-24 shrink-0">
                    {ds.task && (
                      <div className="flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5 shrink-0" />
                        <span className="capitalize truncate">{ds.task}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="shrink-0 text-right mt-2 lg:mt-0">
                  <button
                    onClick={(event) => { event.stopPropagation(); router.push(`/datasets/${ds.id}`); }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-success opacity-0 transition-opacity group-hover:opacity-100"
                  >
                    View details
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="rounded-lg border border-border bg-surface">
        <div className="px-4 py-3 border-b border-border">
          <h2 className="text-sm font-medium">Supported Formats</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-px bg-border">
          {supportedFormats.map((fmt) => {
            const Icon = fmt.icon;
            return (
              <div
                key={fmt.ext}
                className="bg-surface p-4 flex items-center gap-2"
              >
                <Icon className={`w-4 h-4 ${fmt.color}`} />
                <span className="text-sm font-mono text-muted">{fmt.ext}</span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function SourcePicker({
  title,
  items,
  selectedKey,
  browseHref,
  browseLabel,
  disabled,
  onPick,
}: {
  title: string;
  items: SourceItem[];
  selectedKey: string | null;
  browseHref: string;
  browseLabel: string;
  disabled: boolean;
  onPick: (item: SourceItem) => void;
}) {
  const [query, setQuery] = useState("");
  const [taskFilter, setTaskFilter] = useState("all");

  const taskOptions = useMemo(
    () => ["all", ...Array.from(new Set(items.map((item) => item.task)))],
    [items]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (taskFilter !== "all" && item.task !== taskFilter) return false;
      if (!q) return true;
      return [item.name, item.desc, item.task].some((value) => value.toLowerCase().includes(q));
    });
  }, [items, query, taskFilter]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted">{title}</p>
        <a
          href={browseHref}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-[11px] text-accent hover:underline"
        >
          {browseLabel}
          <ArrowUpRight className="w-3 h-3" />
        </a>
      </div>
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <MagnifyingGlass className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search datasets..."
            className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-border bg-background text-foreground text-xs placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-colors"
          />
        </div>
        <div className="flex gap-1">
          {taskOptions.map((task) => (
            <button
              key={task}
              onClick={() => setTaskFilter(task)}
              className={`px-2 py-1 rounded-md text-[10px] font-medium transition-colors ${
                taskFilter === task
                  ? "bg-accent/10 text-accent"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {task === "all" ? "All" : task === "image classification" ? "Image" : task.charAt(0).toUpperCase() + task.slice(1)}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-1.5 max-h-96 overflow-y-auto pr-1">
        {visible.length === 0 ? (
          <p className="p-4 text-center text-xs text-muted">No datasets match your search.</p>
        ) : (
          visible.map((item) => (
            <button
              key={item.key}
              onClick={() => onPick(item)}
              disabled={disabled}
              className={`flex items-center justify-between p-2 rounded-lg border text-left transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                selectedKey === item.key
                  ? "border-accent bg-accent/5"
                  : "border-border hover:border-accent/30 hover:bg-surface-raised"
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-medium truncate">{item.name}</p>
                <p className="text-[10px] text-muted truncate">{item.desc}</p>
              </div>
              <span className="shrink-0 text-[10px] text-muted bg-surface-raised px-1.5 py-0.5 rounded border border-border ml-2 font-mono">
                {item.task}
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
