"use client";

import { useState, useEffect } from "react";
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
  ArrowUpRight,
  Table,
  Hash,
  Tag,
} from "@phosphor-icons/react";

type DatasetSource = "file" | "url" | "folder";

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

function DatasetCard({
  dataset,
  onLoad,
  loading,
}: {
  dataset: DatasetInfo;
  onLoad: (ds: DatasetInfo) => void;
  loading: boolean;
}) {
  return (
    <div className="rounded-xl border border-border bg-surface p-5 space-y-4 hover:border-accent/30 transition-colors">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="font-medium capitalize">{dataset.name}</h3>
          <p className="text-xs text-muted mt-0.5">{dataset.filename}</p>
        </div>
        {dataset.type === "loaded" ? (
          <span className="flex items-center gap-1 text-xs text-success bg-success/10 px-2 py-0.5 rounded-full">
            <CheckCircle weight="fill" className="w-3 h-3" />
            Loaded
          </span>
        ) : (
          <span className="text-xs text-muted bg-surface-raised px-2 py-0.5 rounded-full">
            Sample
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="flex items-center gap-1.5 text-xs text-muted">
          <Table className="w-3.5 h-3.5" />
          <span>{dataset.rows?.toLocaleString() ?? "?"} rows</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted">
          <Hash className="w-3.5 h-3.5" />
          <span>{dataset.columns.length} cols</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted">
          <Database className="w-3.5 h-3.5" />
          <span>{dataset.size}</span>
        </div>
      </div>

      {dataset.task && (
        <div className="flex items-center gap-1.5 text-xs text-muted">
          <Tag className="w-3.5 h-3.5" />
          <span className="capitalize">{dataset.task}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-1">
        {dataset.columns.slice(0, 5).map((col) => (
          <span
            key={col}
            className="text-[11px] font-mono text-muted bg-surface-raised px-1.5 py-0.5 rounded"
          >
            {col}
          </span>
        ))}
        {dataset.columns.length > 5 && (
          <span className="text-[11px] text-muted">
            +{dataset.columns.length - 5} more
          </span>
        )}
      </div>

      <button
        onClick={() => onLoad(dataset)}
        disabled={loading || dataset.type === "loaded"}
        className={`w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
          dataset.type === "loaded"
            ? "bg-success/10 text-success cursor-default"
            : loading
              ? "bg-accent/20 text-accent cursor-wait"
              : "bg-accent text-white hover:bg-accent-hover"
        }`}
      >
        {loading ? (
          <>
            <Spinner className="w-4 h-4 animate-spin" />
            Loading...
          </>
        ) : dataset.type === "loaded" ? (
          <>
            <CheckCircle weight="fill" className="w-4 h-4" />
            Ready
          </>
        ) : (
          <>
            <Play weight="fill" className="w-4 h-4" />
            Load Dataset
          </>
        )}
      </button>
    </div>
  );
}

export default function DatasetsPage() {
  const [source, setSource] = useState<DatasetSource>("file");
  const [url, setUrl] = useState("");
  const [dragging, setDragging] = useState(false);
  const [samples, setSamples] = useState<DatasetInfo[]>([]);
  const [loaded, setLoaded] = useState<DatasetInfo[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  useEffect(() => {
    fetchDatasets();
  }, []);

  async function fetchDatasets() {
    try {
      const res = await fetch("/api/datasets");
      const data = await res.json();
      setSamples(data.samples || []);
      setLoaded(data.loaded || []);
    } catch {
      // API not available, show empty state
    }
  }

  function handleLoad(dataset: DatasetInfo) {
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

  const allDatasets = [
    ...loaded.map((d) => ({ ...d, type: "loaded" as const })),
    ...samples,
  ];

  return (
    <div className="p-6 lg:p-8 max-w-6xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Datasets</h1>
        <p className="text-muted text-sm mt-1">
          Load your data or start with a sample dataset.
        </p>
      </header>

      <div className="rounded-xl border border-border bg-surface p-6">
        <div className="flex gap-1 p-1 bg-surface-raised rounded-lg w-fit mb-6">
          {(["file", "url", "folder"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setSource(s)}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                source === s
                  ? "bg-surface text-foreground shadow-sm"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {s === "file" ? "File" : s === "url" ? "URL / Link" : "Folder"}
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
                className="flex-1 px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-colors"
              />
              <button className="px-4 py-2 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors">
                Load
              </button>
            </div>
            <p className="text-xs text-muted">
              Supports public URLs, Google Drive, Hugging Face, Kaggle
            </p>
          </div>
        )}

        {source === "folder" && (
          <div className="space-y-3">
            <label className="text-sm font-medium">Image / Audio Folder</label>
            <div className="border-2 border-dashed border-border rounded-xl p-12 text-center hover:border-accent/40 transition-colors cursor-pointer">
              <Folder className="w-10 h-10 text-muted mx-auto mb-3" />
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
            className={`border-2 border-dashed rounded-xl p-12 text-center transition-colors cursor-pointer ${
              dragging
                ? "border-accent bg-accent/5"
                : "border-border hover:border-accent/40"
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
            <Upload className="w-10 h-10 text-muted mx-auto mb-3" />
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

      <section className="rounded-xl border border-border bg-surface">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <h2 className="text-sm font-medium">
            Available Datasets
          </h2>
          <span className="text-xs text-muted">
            {loaded.length} loaded, {samples.length} samples
          </span>
        </div>
        {allDatasets.length === 0 ? (
          <div className="p-8 text-center">
            <Database className="w-10 h-10 text-muted mx-auto mb-3" />
            <p className="text-sm text-muted">
              No datasets found. Upload a file or check the datasets directory.
            </p>
          </div>
        ) : (
          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {allDatasets.map((ds) => (
              <DatasetCard
                key={ds.id}
                dataset={ds}
                onLoad={handleLoad}
                loading={loadingId === ds.id}
              />
            ))}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border bg-surface">
        <div className="px-5 py-4 border-b border-border">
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
