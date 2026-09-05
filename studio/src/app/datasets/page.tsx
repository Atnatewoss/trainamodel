"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Upload,
  FileCsv,
  FileJs,
  FileImage,
  FileAudio,
  Folder,
  Play,
  CheckCircle,
  Spinner,
  Database,
  Table,
  Hash,
  Tag,
  MagnifyingGlass,
  Plus,
  X,
  ArrowUpRight,
} from "@phosphor-icons/react";
import { formatTask } from "@/lib/model";

type DatasetSource = "file" | "url" | "folder" | "kaggle";

interface DatasetInfo {
  id: string;
  name: string;
  filename: string;
  rows: number | null;
  type: "sample" | "loaded";
  task: string | null;
  size: string;
  columns: string[];
}

const supportedFormats = [
  { ext: ".csv", icon: FileCsv, color: "text-accent" },
  { ext: ".json", icon: FileJs, color: "text-success" },
  { ext: ".jsonl", icon: FileJs, color: "text-success" },
  { ext: ".parquet", icon: FileCsv, color: "text-warning" },
  { ext: ".xlsx", icon: FileCsv, color: "text-warning" },
  { ext: ".png", icon: FileImage, color: "text-accent" },
  { ext: ".jpg", icon: FileImage, color: "text-accent" },
  { ext: ".wav", icon: FileAudio, color: "text-success" },
  { ext: ".mp3", icon: FileAudio, color: "text-success" },
  { ext: ".zip", icon: Folder, color: "text-muted" },
];

export default function DatasetsPage() {
  const router = useRouter();
  const [source, setSource] = useState<DatasetSource>("file");
  const [url, setUrl] = useState("");
  const [dragging, setDragging] = useState(false);
  const [samples, setSamples] = useState<DatasetInfo[]>([]);
  const [loaded, setLoaded] = useState<DatasetInfo[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [kaggleImporting, setKaggleImporting] = useState(false);
  const [kaggleError, setKaggleError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [taskFilter, setTaskFilter] = useState("all");
  const [sortFilter, setSortFilter] = useState("newest");
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/datasets")
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        setSamples(data.samples || []);
        setLoaded(data.loaded || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  function handleLoad(e: React.MouseEvent, dataset: DatasetInfo) {
    e.stopPropagation();
    setLoadingId(dataset.id);

    setTimeout(() => {
      setLoaded((prev) => [
        ...prev,
        { ...dataset, type: "loaded" as const },
      ]);
      setSamples((prev) => prev.filter((s) => s.id !== dataset.id));
      setLoadingId(null);
    }, 1500);
  }

  async function handleKaggleImport() {
    const identifier = url.trim();
    if (!identifier || !identifier.includes("/")) return;
    setKaggleImporting(true);
    setKaggleError(null);
    try {
      const res = await fetch("/api/datasets/kaggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setKaggleError(data.error || "Import failed");
        return;
      }
      const ds = data.dataset;
      const newDataset: DatasetInfo = {
        id: ds.name,
        name: ds.name,
        filename: ds.files?.[0] || ds.path,
        rows: ds.num_rows,
        type: "loaded",
        task: null,
        size: ds.size_bytes
          ? ds.size_bytes < 1024 * 1024
            ? `${(ds.size_bytes / 1024).toFixed(1)} KB`
            : `${(ds.size_bytes / (1024 * 1024)).toFixed(1)} MB`
          : "?",
        columns: ds.columns || [],
      };
      setLoaded((prev) => [...prev, newDataset]);
      setUrl("");
      setUploadModalOpen(false);
    } catch {
      setKaggleError("Network error. Is the server running?");
    } finally {
      setKaggleImporting(false);
    }
  }

  const allDatasets = useMemo(() => [
    ...loaded.map((d) => ({ ...d, type: "loaded" as const })),
    ...samples,
  ], [loaded, samples]);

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
            Load your data or start with a sample dataset.
          </p>
        </div>
        <button
          onClick={() => setUploadModalOpen(true)}
          className="flex items-center gap-2 px-3 py-1.5 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent/90 transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          New Dataset
        </button>
      </header>

      <section className="rounded-lg border border-border bg-surface overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-medium">Available Datasets</h2>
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
              <option value="sample">Sample</option>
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
                  ? "No datasets found. Upload a file to get started."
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
                    {ds.type === "loaded" ? (
                      <span className="flex shrink-0 items-center gap-1 text-[10px] text-success bg-success/10 px-1.5 py-0.5 rounded-sm border border-success/20">
                        <CheckCircle weight="fill" className="w-3 h-3" />
                        Loaded
                      </span>
                    ) : (
                      <span className="shrink-0 text-[10px] text-muted bg-surface-raised px-1.5 py-0.5 rounded-sm border border-border">
                        Sample
                      </span>
                    )}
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
                    onClick={(e) => handleLoad(e, ds)}
                    disabled={loadingId === ds.id || ds.type === "loaded"}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      ds.type === "loaded"
                        ? "text-success opacity-0 group-hover:opacity-100"
                        : loadingId === ds.id
                          ? "bg-accent/20 text-accent cursor-wait"
                          : "bg-accent text-white hover:bg-accent-hover"
                    }`}
                  >
                    {loadingId === ds.id ? (
                      <>
                        <Spinner className="w-3.5 h-3.5 animate-spin" />
                        Loading...
                      </>
                    ) : ds.type === "loaded" ? (
                      "View Details"
                    ) : (
                      <>
                        <Play weight="fill" className="w-3.5 h-3.5" />
                        Load
                      </>
                    )}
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

      {uploadModalOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm"
          onClick={() => setUploadModalOpen(false)}
        >
          <div 
            className="bg-surface border border-border rounded-lg shadow-xl w-full max-w-xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h2 className="text-sm font-medium">New Dataset</h2>
              <button
                onClick={() => setUploadModalOpen(false)}
                className="text-muted hover:text-foreground transition-colors p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            
            <div className="p-4 space-y-4 bg-background">
              <div className="flex gap-1 p-1 bg-surface-raised rounded-lg w-fit">
                {(["file", "url", "folder", "kaggle"] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setSource(s)}
                    className={`px-4 py-1.5 rounded-md text-xs font-medium transition-colors capitalize ${
                      source === s
                        ? "bg-surface text-foreground shadow-sm"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    {s === "file" ? "File" : s === "url" ? "URL / Link" : s === "folder" ? "Folder" : "Kaggle"}
                  </button>
                ))}
              </div>

              {source === "url" && (
                <div className="space-y-3">
                  <label className="text-sm font-medium">Dataset URL</label>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder="https://example.com/dataset.zip"
                      className="flex-1 px-3 py-1.5 rounded-lg border border-border bg-background text-foreground text-sm placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-colors"
                    />
                    <button className="px-3 py-1.5 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors">
                      Load
                    </button>
                  </div>
                  <p className="text-xs text-muted">
                    Supports public URLs, Google Drive, Hugging Face
                  </p>
                </div>
              )}

              {source === "kaggle" && (
                <div className="space-y-4">
                  <div className="space-y-3">
                    <label className="text-sm font-medium">Kaggle Dataset</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={url}
                        onChange={(e) => { setUrl(e.target.value); setKaggleError(null); }}
                        placeholder="e.g. zillow/zecon"
                        disabled={kaggleImporting}
                        className="flex-1 px-3 py-1.5 rounded-lg border border-border bg-background text-foreground text-sm placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-colors disabled:opacity-50"
                      />
                      <button
                        onClick={handleKaggleImport}
                        disabled={kaggleImporting || !url.trim() || !url.trim().includes("/")}
                        className="px-3 py-1.5 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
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
                    <p className="text-xs text-muted">
                      Enter the dataset identifier (e.g., username/dataset-name). Requires Kaggle API credentials (~/.kaggle/kaggle.json).
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium text-muted">Popular Datasets</p>
                      <a
                        href="https://www.kaggle.com/datasets"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-[11px] text-accent hover:underline"
                      >
                        Browse Kaggle
                        <ArrowUpRight className="w-3 h-3" />
                      </a>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto pr-1">
                      {[
                        { id: "kaggle/titanic", name: "Titanic", task: "classification", desc: "Classic survival prediction" },
                        { id: "kaggle/house-prices-advanced-regression-techniques", name: "House Prices", task: "regression", desc: "Ames housing regression" },
                        { id: "kaggle/cdigit-digit-recognizer", name: "MNIST Digits", task: "image classification", desc: "Handwritten digit recognition" },
                        { id: "uciml/iris", name: "Iris", task: "classification", desc: "Classic flower classification" },
                        { id: "uciml/wine-quality", name: "Wine Quality", task: "regression", desc: "Red wine quality scoring" },
                        { id: "heptapods/titanic", name: "Titanic Enhanced", task: "classification", desc: "Extended Titanic dataset" },
                        { id: "c/titanic", name: "Titanic (Competition)", task: "classification", desc: "Kaggle starter competition" },
                        { id: "thedrcat/aaa-tts", name: "Japanese Female TTS", task: "regression", desc: "Text-to-speech dataset" },
                        { id: "QualitativeSafetyGpt/Quality", name: "LLM Quality Safety", task: "classification", desc: "LLM output quality ratings" },
                        { id: "erdemtike/crowd-counting", name: "Crowd Counting", task: "image classification", desc: "ShanghaiTech crowd density" },
                      ].map((ds) => (
                        <button
                          key={ds.id}
                          onClick={() => { setUrl(ds.id); setKaggleError(null); }}
                          className={`flex items-center justify-between p-2 rounded-lg border text-left transition-colors ${
                            url === ds.id
                              ? "border-accent bg-accent/5"
                              : "border-border hover:border-accent/30 hover:bg-surface-raised"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium truncate">{ds.name}</p>
                            <p className="text-[10px] text-muted truncate">{ds.desc}</p>
                          </div>
                          <span className="shrink-0 text-[10px] text-muted bg-surface-raised px-1.5 py-0.5 rounded border border-border ml-2 font-mono">
                            {ds.task}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {source === "folder" && (
                <div className="space-y-3">
                  <label className="text-sm font-medium">Image / Audio Folder</label>
                  <div className="border border-dashed border-border rounded-lg p-12 text-center hover:border-accent/40 bg-surface transition-colors cursor-pointer">
                    <Folder className="w-8 h-8 text-muted mx-auto mb-3" />
                    <p className="text-sm text-muted">
                      Drop a folder here or{" "}
                      <span className="text-accent font-medium">browse</span>
                    </p>
                    <p className="text-xs text-muted mt-1">
                      Expected structure: class_name/file.png
                    </p>
                  </div>
                </div>
              )}

              {source === "file" && (
                <div
                  className={`border border-dashed rounded-lg p-12 text-center transition-colors cursor-pointer ${
                    dragging
                      ? "border-accent bg-accent/5"
                      : "border-border hover:border-accent/40 bg-surface"
                  }`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                  }}
                >
                  <Upload className="w-8 h-8 text-muted mx-auto mb-3" />
                  <p className="text-sm text-muted">
                    Drop files here or{" "}
                    <span className="text-accent font-medium">browse</span>
                  </p>
                  <p className="text-xs text-muted mt-1">
                    CSV, JSON, Parquet, images, audio, ZIP
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
