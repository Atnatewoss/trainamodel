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
import { useToast } from "@/components/toast/provider";

type DatasetSource = "kaggle" | "synthetic" | "file" | "url" | "folder";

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
  const { toast } = useToast();
  const [source, setSource] = useState<DatasetSource>("file");
  const [url, setUrl] = useState("");
  const [dragging, setDragging] = useState(false);
  const [samples, setSamples] = useState<DatasetInfo[]>([]);
  const [loaded, setLoaded] = useState<DatasetInfo[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [kaggleImporting, setKaggleImporting] = useState(false);
  const [kaggleError, setKaggleError] = useState<string | null>(null);
  const [urlLoading, setUrlLoading] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [taskFilter, setTaskFilter] = useState("all");
  const [sortFilter, setSortFilter] = useState("newest");
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [recSearch, setRecSearch] = useState("");
  const [recTaskFilter, setRecTaskFilter] = useState("all");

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
      toast(`Loaded "${dataset.name}"`, "success");
    }, 1500);
  }

  async function handleKaggleImport(overrideId?: string) {
    const identifier = overrideId || url.trim();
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
      toast(`Imported "${ds.name}" from Kaggle`, "success");
    } catch {
      setKaggleError("Network error. Is the server running?");
    } finally {
      setKaggleImporting(false);
    }
  }

  async function handleUrlLoad(overrideUrl?: string) {
    const datasetUrl = overrideUrl || url.trim();
    if (!datasetUrl) return;
    setUrlLoading(true);
    setUrlError(null);
    try {
      const res = await fetch("/api/datasets/url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: datasetUrl }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setUrlError(data.error || "Download failed");
        return;
      }
      const ds = data.dataset;
      const newDataset: DatasetInfo = {
        id: ds.id,
        name: ds.name,
        filename: ds.filename,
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
      toast(`Loaded "${ds.name}" from URL`, "success");
    } catch {
      setUrlError("Network error. Is the server running?");
    } finally {
      setUrlLoading(false);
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
            
            <div className="p-4 space-y-4 bg-background max-h-[70vh] overflow-y-auto">
              <div className="flex gap-1 p-1 bg-surface-raised rounded-lg w-fit">
                {(["kaggle", "synthetic", "file", "url", "folder"] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setSource(s)}
                    className={`px-4 py-1.5 rounded-md text-xs font-medium transition-colors capitalize ${
                      source === s
                        ? "bg-surface text-foreground shadow-sm"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    {s === "url" ? "URL" : s === "kaggle" ? "Kaggle" : s === "synthetic" ? "Synthetic" : s === "folder" ? "Folder" : "File"}
                  </button>
                ))}
              </div>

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
                        onClick={() => handleKaggleImport()}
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
                    <div className="rounded-lg border border-accent/30 bg-accent/5 p-3 space-y-1.5">
                      <p className="text-xs font-medium text-accent">Free API token (30 seconds)</p>
                      <ol className="text-[11px] text-muted space-y-0.5 list-decimal list-inside">
                        <li>Go to <a href="https://www.kaggle.com/settings" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">kaggle.com/settings</a></li>
                        <li>Click <span className="font-medium text-foreground">Create New API Token</span> (downloads kaggle.json)</li>
                        <li>Move it to <code className="font-mono bg-surface-raised px-1 rounded">~/.kaggle/kaggle.json</code></li>
                      </ol>
                      <p className="text-[10px] text-muted">Rate limit: ~1000 requests/hour. Token is free, never expires.</p>
                    </div>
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
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <MagnifyingGlass className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="search"
                          value={recSearch}
                          onChange={(e) => setRecSearch(e.target.value)}
                          placeholder="Search datasets..."
                          className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-border bg-background text-foreground text-xs placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-colors"
                        />
                      </div>
                      <div className="flex gap-1">
                        {["all", "classification", "regression", "image classification"].map((t) => (
                          <button
                            key={t}
                            onClick={() => setRecTaskFilter(t)}
                            className={`px-2 py-1 rounded-md text-[10px] font-medium transition-colors ${
                              recTaskFilter === t
                                ? "bg-accent/10 text-accent"
                                : "text-muted hover:text-foreground"
                            }`}
                          >
                            {t === "all" ? "All" : t === "image classification" ? "Image" : t.charAt(0).toUpperCase() + t.slice(1)}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 max-h-80 overflow-y-auto pr-1">
                      {[
                        { id: "kaggle/titanic", name: "Titanic", task: "classification", desc: "Classic survival prediction" },
                        { id: "kaggle/house-prices-advanced-regression-techniques", name: "House Prices", task: "regression", desc: "Ames housing regression" },
                        { id: "kaggle/cdigit-digit-recognizer", name: "MNIST Digits", task: "image classification", desc: "Handwritten digit recognition" },
                        { id: "uciml/iris", name: "Iris", task: "classification", desc: "Classic flower classification" },
                        { id: "uciml/wine-quality", name: "Wine Quality", task: "regression", desc: "Red wine quality scoring" },
                        { id: "c/titanic", name: "Titanic (Competition)", task: "classification", desc: "Kaggle starter competition" },
                        { id: "c/nyc-taxi-trip-duration", name: "NYC Taxi Trip", task: "regression", desc: "NYC taxi trip duration prediction" },
                        { id: "c/new-york-city-taxi-fare-prediction", name: "NYC Taxi Fare", task: "regression", desc: "NYC taxi fare prediction" },
                        { id: "c/house-prices-advanced-regression-techniques", name: "House Prices Advanced", task: "regression", desc: "Advanced regression methods" },
                        { id: "kaggle/digit-recognizer", name: "Digit Recognizer", task: "image classification", desc: "MNIST digit classification" },
                        { id: "kaggle/boston-housing", name: "Boston Housing", task: "regression", desc: "Boston housing median prices" },
                        { id: "kaggle/california-housing-prices", name: "California Housing", task: "regression", desc: "California district housing prices" },
                        { id: "kaggle/heart-disease-prediction", name: "Heart Disease", task: "classification", desc: "Heart disease risk prediction" },
                        { id: "kaggle/diabetes-prediction", name: "Diabetes Prediction", task: "classification", desc: "Pima diabetes prediction" },
                        { id: "kaggle/credit-card-fraud-detection", name: "Credit Card Fraud", task: "classification", desc: "Fraudulent transaction detection" },
                        { id: "kaggle/employee-attrition-prediction", name: "Employee Attrition", task: "classification", desc: "HR employee churn prediction" },
                        { id: "kaggle/customer-churn-prediction", name: "Customer Churn", task: "classification", desc: "Telecom customer churn" },
                        { id: "kaggle/loan-approval-prediction", name: "Loan Approval", task: "classification", desc: "Bank loan approval" },
                        { id: "kaggle/weather-dataset", name: "Weather Data", task: "regression", desc: "Historical weather observations" },
                        { id: "kaggle/superstore-dataset", name: "Superstore Sales", task: "regression", desc: "Retail sales forecasting" },
                        { id: "kaggle/airline-passenger-satisfaction", name: "Airline Satisfaction", task: "classification", desc: "Airline passenger satisfaction" },
                        { id: "kaggle/mall-customers", name: "Mall Customers", task: "classification", desc: "Customer segmentation data" },
                        { id: "kaggle/used-car-prices", name: "Used Car Prices", task: "regression", desc: "Second-hand car valuation" },
                        { id: "kaggle/fuel-consumption-ratings", name: "Fuel Consumption", task: "regression", desc: "Vehicle fuel efficiency" },
                        { id: "kaggle/breast-cancer-wisconsin", name: "Breast Cancer", task: "classification", desc: "Wisconsin breast cancer diagnosis" },
                        { id: "kaggle/wine-quality-red", name: "Wine Quality Red", task: "regression", desc: "Red wine quality ratings" },
                        { id: "kaggle/wine-quality-white", name: "Wine Quality White", task: "regression", desc: "White wine quality ratings" },
                        { id: "kaggle/spotify-tracks", name: "Spotify Tracks", task: "classification", desc: "Music track features and genres" },
                        { id: "kaggle/netflix-movies", name: "Netflix Movies", task: "regression", desc: "Netflix title metadata" },
                        { id: "kaggle/imdb-movies", name: "IMDB Movies", task: "regression", desc: "Movie ratings and metadata" },
                        { id: "kaggle/cars-price-prediction", name: "Car Prices", task: "regression", desc: "Automobile pricing data" },
                        { id: "kaggle/student-performance", name: "Student Performance", task: "regression", desc: "Student exam performance" },
                        { id: "kaggle/salary-prediction", name: "Salary Prediction", task: "regression", desc: "Salary estimation data" },
                        { id: "kaggle/tmdb-movies", name: "TMDB Movies", task: "regression", desc: "Movie revenue prediction" },
                        { id: "kaggle/zillow-zecon", name: "Zillow Zecon", task: "regression", desc: "Zillow housing value data" },
                        { id: "kaggle/youtube-channels", name: "YouTube Channels", task: "classification", desc: "YouTube channel statistics" },
                        { id: "kaggle/steam-games", name: "Steam Games", task: "regression", desc: "Steam game metadata" },
                        { id: "kaggle/amazon-products", name: "Amazon Products", task: "classification", desc: "Product category classification" },
                        { id: "kaggle/play-store-apps", name: "Play Store Apps", task: "regression", desc: "Android app ratings" },
                        { id: "kaggle/avocado-prices", name: "Avocado Prices", task: "regression", desc: "Avocado retail pricing" },
                        { id: "kaggle/co2-emissions", name: "CO2 Emissions", task: "regression", desc: "Vehicle carbon emissions" },
                        { id: "kaggle/suicide-rates", name: "Suicide Rates", task: "regression", desc: "Global suicide statistics" },
                        { id: "kaggle/world-happiness", name: "World Happiness", task: "regression", desc: "Happiness report scores" },
                        { id: "kaggle/gdp-world-data", name: "GDP World Data", task: "regression", desc: "Country GDP indicators" },
                        { id: "kaggle/ipl-auction-data", name: "IPL Auction", task: "regression", desc: "Cricket player auction data" },
                        { id: "kaggle/fifa-players", name: "FIFA Players", task: "regression", desc: "FIFA player ratings" },
                        { id: "kaggle/pokemon", name: "Pokemon", task: "classification", desc: "Pokemon stats and types" },
                        { id: "kaggle/tesla-stock", name: "Tesla Stock", task: "regression", desc: "TSLA historical prices" },
                        { id: "kaggle/bitcoin-prices", name: "Bitcoin Prices", task: "regression", desc: "BTC historical data" },
                        { id: "kaggle/ethereum-prices", name: "Ethereum Prices", task: "regression", desc: "ETH historical data" },
                        { id: "kaggle/stock-market-data", name: "Stock Market", task: "regression", desc: "S&P 500 historical" },
                        { id: "kaggle/energy-consumption", name: "Energy Consumption", task: "regression", desc: "Electricity usage data" },
                        { id: "kaggle/electricity-prices", name: "Electricity Prices", task: "regression", desc: "Power pricing forecast" },
                        { id: "kaggle/weather-forecast", name: "Weather Forecast", task: "regression", desc: "Multi-day weather prediction" },
                        { id: "kaggle/air-quality", name: "Air Quality", task: "regression", desc: "Pollution measurement data" },
                        { id: "kaggle/water-quality", name: "Water Quality", task: "classification", desc: "Drinking water potability" },
                        { id: "kaggle/flood-prediction", name: "Flood Prediction", task: "classification", desc: "Flood risk assessment" },
                        { id: "kaggle/forest-cover", name: "Forest Cover", task: "classification", desc: "Forest cover type prediction" },
                        { id: "kaggle/obesity-levels", name: "Obesity Levels", task: "classification", desc: "Obesity estimation based on habits" },
                        { id: "kaggle/lung-cancer", name: "Lung Cancer", task: "classification", desc: "Lung cancer risk factors" },
                        { id: "kaggle/kidney-disease", name: "Kidney Disease", task: "classification", desc: "Chronic kidney disease detection" },
                        { id: "kaggle/liver-disease", name: "Liver Disease", task: "classification", desc: "Indian patient liver data" },
                        { id: "kaggle/hypertension-dataset", name: "Hypertension", task: "classification", desc: "High blood pressure detection" },
                        { id: "kaggle/autism-screening", name: "Autism Screening", task: "classification", desc: "ASD screening data" },
                        { id: "kaggle/depression-dataset", name: "Depression", task: "classification", desc: "Student depression survey" },
                        { id: "kaggle/sleep-health", name: "Sleep Health", task: "classification", desc: "Sleep lifestyle factors" },
                        { id: "kaggle/obesity-prediction", name: "Obesity Prediction", task: "classification", desc: "BMI estimation from features" },
                        { id: "kaggle/diabetes-dataset", name: "Diabetes Dataset", task: "classification", desc: "Diabetes binary classification" },
                        { id: "kaggle/thyroid-detection", name: "Thyroid Detection", task: "classification", desc: "Hyperthyroid diagnosis" },
                        { id: "kaggle/cervical-cancer", name: "Cervical Cancer", task: "classification", desc: "Risk factor classification" },
                        { id: "kaggle/breast-cancer-coimbra", name: "Breast Cancer Coimbra", task: "classification", desc: "Diagnostic classification" },
                        { id: "kaggle/parkinsons-disease", name: "Parkinsons Disease", task: "classification", desc: "Voice recording diagnosis" },
                        { id: "kaggle/alzheimers-dataset", name: "Alzheimers MRI", task: "image classification", desc: "Brain MRI classification" },
                        { id: "kaggle/pneumonia-xray", name: "Pneumonia X-Ray", task: "image classification", desc: "Chest X-ray detection" },
                        { id: "kaggle/skin-cancer-mnist", name: "Skin Cancer HAM10000", task: "image classification", desc: "Dermatoscopic lesion images" },
                        { id: "kaggle/cat-vs-dog", name: "Cats vs Dogs", task: "image classification", desc: "Pet image classification" },
                        { id: "kaggle/flowers-classification", name: "Flowers", task: "image classification", desc: "5 flower species recognition" },
                        { id: "kaggle/food-101", name: "Food-101", task: "image classification", desc: "101 food categories" },
                        { id: "kaggle/cifar10-images", name: "CIFAR-10 Images", task: "image classification", desc: "10 class object recognition" },
                        { id: "kaggle/cifar100-images", name: "CIFAR-100 Images", task: "image classification", desc: "100 class object recognition" },
                        { id: "kaggle/rock-paper-scissors", name: "Rock Paper Scissors", task: "image classification", desc: "Hand gesture recognition" },
                        { id: "kaggle/traffic-signs", name: "Traffic Signs", task: "image classification", desc: "German road sign recognition" },
                        { id: "kaggle/emotion-detection", name: "Facial Emotions", task: "image classification", desc: "7 emotion facial expression" },
                        { id: "kaggle/phase地面-quality-detection", name: "Plant Disease", task: "image classification", desc: "Crop leaf disease detection" },
                        { id: "kaggle/malaria-detection", name: "Malaria Cells", task: "image classification", desc: "Cell image parasitized/uninfected" },
                        { id: "kaggle/x-ray-fracture", name: "X-Ray Fracture", task: "image classification", desc: "Bone fracture detection" },
                        { id: "kaggle/fashion-mnist", name: "Fashion MNIST", task: "image classification", desc: "Clothing item classification" },
                        { id: "kaggle/emnist-digits", name: "EMNIST Digits", task: "image classification", desc: "Extended MNIST handwritten digits" },
                        { id: "kaggle/stanford-cars", name: "Stanford Cars", task: "image classification", desc: "196 car model recognition" },
                        { id: "kaggle/utkface", name: "UTKFace", task: "image classification", desc: "Age, gender, ethnicity face data" },
                        { id: "kaggle/human-action-recognition", name: "Human Action", task: "image classification", desc: "Activity recognition images" },
                        { id: "kaggle/gender-recognition", name: "Gender Recognition", task: "image classification", desc: "Face-based gender classification" },
                        { id: "kaggle/covid19-xray", name: "COVID-19 X-Ray", task: "image classification", desc: "COVID vs normal chest X-rays" },
                        { id: "kaggle/chest-xray-pneumonia", name: "Chest X-Ray Pneumonia", task: "image classification", desc: "Pneumonia detection X-rays" },
                        { id: "kaggle/breast-cancer-classification", name: "Breast Cancer Histology", task: "image classification", desc: "Histopathology image classification" },
                        { id: "kaggle/histopathologic-cancer", name: "Histopathologic Cancer", task: "image classification", desc: "Lymph node cancer detection" },
                        { id: "kaggle/satellite-image-classification", name: "Satellite Images", task: "image classification", desc: "Land use classification" },
                        { id: "kaggle/aerial-cctv-scenes", name: "Aerial Scenes", task: "image classification", desc: "Aerial imagery recognition" },
                        { id: "kaggle/underwater-objects", name: "Underwater Objects", task: "image classification", desc: "Underwater detection" },
                        { id: "kaggle/weapon-detection", name: "Weapon Detection", task: "image classification", desc: "Firearm detection in images" },
                        { id: "kaggle/waste-classification", name: "Waste Classification", task: "image classification", desc: "Organic vs recyclable waste" },
                        { id: "kaggle/rice-disease", name: "Rice Disease", task: "image classification", desc: "Paddy leaf disease" },
                        { id: "kaggle/cotton-disease", name: "Cotton Disease", task: "image classification", desc: "Plant disease detection" },
                        { id: "kaggle/grape-disease", name: "Grape Disease", task: "image classification", desc: "Grape leaf health" },
                        { id: "kaggle/tomato-disease", name: "Tomato Disease", task: "image classification", desc: "Tomato leaf health" },
                        { id: "kaggle/corn-disease", name: "Corn Disease", task: "image classification", desc: "Maize leaf lesions" },
                        { id: "kaggle/potato-disease", name: "Potato Disease", task: "image classification", desc: "Potato leaf health" },
                        { id: "kaggle/apple-disease", name: "Apple Disease", task: "image classification", desc: "Apple scab and rust" },
                        { id: "kaggle/cherry-disease", name: "Cherry Disease", task: "image classification", desc: "Cherry leaf spots" },
                        { id: "kaggle/peach-disease", name: "Peach Disease", task: "image classification", desc: "Bacterial spot detection" },
                        { id: "kaggle/strawberry-disease", name: "Strawberry Disease", task: "image classification", desc: "Leaf scorch detection" },
                        { id: "kaggle/wheat-disease", name: "Wheat Disease", task: "image classification", desc: "Wheat rust detection" },
                        { id: "kaggle/cassava-disease", name: "Cassava Disease", task: "image classification", desc: "Leaf disease classification" },
                        { id: "kaggle/coffee-leaf-disease", name: "Coffee Leaf Disease", task: "image classification", desc: "Coffee rust detection" },
                        { id: "kaggle/bean-leaf-disease", name: "Bean Leaf Disease", task: "image classification", desc: "Bean rust classification" },
                        { id: "kaggle/pepper-bell-disease", name: "Pepper Bell Disease", task: "image classification", desc: "Pepper leaf health" },
                        { id: "kaggle/squash-disease", name: "Squash Disease", task: "image classification", desc: "Powdery mildew detection" },
                        { id: "kaggle/citrus-disease", name: "Citrus Disease", task: "image classification", desc: "Citrus canker detection" },
                        { id: "kaggle/mango-disease", name: "Mango Disease", task: "image classification", desc: "Anthracnose detection" },
                        { id: "kaggle/banana-disease", name: "Banana Disease", task: "image classification", desc: "Panama disease detection" },
                        { id: "kaggle/sugarcane-disease", name: "Sugarcane Disease", task: "image classification", desc: "Red rot detection" },
                        { id: "kaggle/sunflower-disease", name: "Sunflower Disease", task: "image classification", desc: "Downy mildew detection" },
                        { id: "kaggle/rice-disease-paddy", name: "Rice Paddy Disease", task: "image classification", desc: "Blast and blight detection" },
                      ].filter((ds) => {
                        const q = recSearch.trim().toLowerCase();
                        if (recTaskFilter !== "all" && ds.task !== recTaskFilter) return false;
                        if (!q) return true;
                        return [ds.name, ds.desc, ds.task].some(v => v.toLowerCase().includes(q));
                      }).map((ds) => (
                        <button
                          key={ds.id}
                          onClick={() => { setUrl(ds.id); setKaggleError(null); handleKaggleImport(ds.id); }}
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

              {source === "synthetic" && (
                <div className="space-y-3">
                  <p className="text-sm font-medium">Sample Datasets</p>
                  <p className="text-xs text-muted">
                    Quick-start datasets already bundled with TAM. Click to load instantly.
                  </p>
                  {samples.length === 0 ? (
                    <p className="text-xs text-muted py-4 text-center">No sample datasets found in the datasets/ directory.</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-1.5 max-h-80 overflow-y-auto pr-1">
                      {samples.map((ds) => (
                        <button
                          key={ds.id}
                          onClick={(e) => { handleLoad(e, ds); setUploadModalOpen(false); }}
                          disabled={loadingId === ds.id}
                          className={`flex items-center justify-between p-2 rounded-lg border text-left transition-colors ${
                            loadingId === ds.id
                              ? "border-accent bg-accent/5 cursor-wait"
                              : "border-border hover:border-accent/30 hover:bg-surface-raised"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium truncate">{ds.name}</p>
                            <p className="text-[10px] text-muted truncate">{ds.filename} &middot; {ds.rows?.toLocaleString() ?? "?"} rows &middot; {ds.size}</p>
                          </div>
                          <span className="shrink-0 text-[10px] text-muted bg-surface-raised px-1.5 py-0.5 rounded border border-border ml-2 font-mono">
                            {ds.task || "sample"}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {source === "url" && (
                <div className="space-y-4">
                  <div className="space-y-3">
                    <label className="text-sm font-medium">Dataset URL</label>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={url}
                        onChange={(e) => { setUrl(e.target.value); setUrlError(null); }}
                        placeholder="https://example.com/dataset.csv"
                        disabled={urlLoading}
                        className="flex-1 px-3 py-1.5 rounded-lg border border-border bg-background text-foreground text-sm placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-colors disabled:opacity-50"
                      />
                      <button
                        onClick={() => handleUrlLoad()}
                        disabled={urlLoading || !url.trim()}
                        className="px-3 py-1.5 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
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
                      Supports public URLs, Google Drive, Hugging Face datasets
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium text-muted">Free Datasets (no auth needed)</p>
                      <a
                        href="https://github.com/awesomedata/awesome-public-datasets"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-[11px] text-accent hover:underline"
                      >
                        More sources
                        <ArrowUpRight className="w-3 h-3" />
                      </a>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <MagnifyingGlass className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="search"
                          value={recSearch}
                          onChange={(e) => setRecSearch(e.target.value)}
                          placeholder="Search datasets..."
                          className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-border bg-background text-foreground text-xs placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-colors"
                        />
                      </div>
                      <div className="flex gap-1">
                        {["all", "classification", "regression"].map((t) => (
                          <button
                            key={t}
                            onClick={() => setRecTaskFilter(t)}
                            className={`px-2 py-1 rounded-md text-[10px] font-medium transition-colors ${
                              recTaskFilter === t
                                ? "bg-accent/10 text-accent"
                                : "text-muted hover:text-foreground"
                            }`}
                          >
                            {t === "all" ? "All" : t.charAt(0).toUpperCase() + t.slice(1)}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 max-h-80 overflow-y-auto pr-1">
                      {[
                        { url: "https://raw.githubusercontent.com/datasciencedojo/datasets/master/titanic.csv", name: "Titanic", task: "classification", desc: "datasciencedojo - 891 rows" },
                        { url: "https://raw.githubusercontent.com/datasciencedojo/datasets/master/insurance.csv", name: "Insurance", task: "regression", desc: "datasciencedojo - 1338 rows" },
                        { url: "https://raw.githubusercontent.com/datasciencedojo/datasets/master/grades.csv", name: "Student Grades", task: "regression", desc: "datasciencedojo - 96 rows" },
                        { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/iris.csv", name: "Iris", task: "classification", desc: "seaborn - 150 rows, 4 features" },
                        { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/tips.csv", name: "Restaurant Tips", task: "regression", desc: "seaborn - 244 rows" },
                        { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/flights.csv", name: "Flights", task: "regression", desc: "seaborn - 144 rows, monthly" },
                        { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/planets.csv", name: "Exoplanets", task: "regression", desc: "seaborn - 1035 rows" },
                        { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/titanic.csv", name: "Titanic (seaborn)", task: "classification", desc: "seaborn - 891 rows" },
                        { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/diamonds.csv", name: "Diamonds", task: "regression", desc: "seaborn - 53940 rows" },
                        { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/anscombe.csv", name: "Anscombe Quartet", task: "regression", desc: "seaborn - 44 rows, stats demo" },
                        { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/brain_networks.csv", name: "Brain Networks", task: "classification", desc: "seaborn - 62 rows, fMRI" },
                        { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/fmri.csv", name: "fMRI", task: "classification", desc: "seaborn - 1024 rows" },
                        { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/ucberkeley_admissions.csv", name: "UCB Admissions", task: "classification", desc: "seaborn - 4526 rows" },
                        { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/attention.csv", name: "Attention", task: "regression", desc: "seaborn - 256 rows" },
                        { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/iris.csv", name: "Iris (ML repos)", task: "classification", desc: "brownlee - 150 rows, no header" },
                        { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/pima-indians-diabetes.data.csv", name: "Pima Diabetes", task: "classification", desc: "brownlee - 768 rows" },
                        { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/housing.csv", name: "Boston Housing", task: "regression", desc: "brownlee - 506 rows" },
                        { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/sonar.csv", name: "Sonar (Mines vs Rocks)", task: "classification", desc: "brownlee - 208 rows" },
                        { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/wine.csv", name: "Wine Quality", task: "classification", desc: "brownlee - 178 rows" },
                        { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/airline-passengers.csv", name: "Airline Passengers", task: "regression", desc: "brownlee - 144 rows, time series" },
                        { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/daily-min-temperatures.csv", name: "Daily Temperatures", task: "regression", desc: "brownlee - 3650 rows, time series" },
                        { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/monthly-sunspots.csv", name: "Monthly Sunspots", task: "regression", desc: "brownlee - 2820 rows, time series" },
                        { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/daily-temperatures.csv", name: "Daily Temps (NY)", task: "regression", desc: "brownlee - 3650 rows" },
                        { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/yearly-sunspots.csv", name: "Yearly Sunspots", task: "regression", desc: "brownlee - 309 rows" },
                        { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/births.csv", name: "US Births", task: "regression", desc: "brownlee - 400K rows" },
                        { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/cars.json", name: "Cars (Vega)", task: "regression", desc: "vega - 406 rows, classic" },
                        { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/stocks.csv", name: "Stock Prices", task: "regression", desc: "vega - 1074 rows" },
                        { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/airports.csv", name: "US Airports", task: "classification", desc: "vega - 3376 rows" },
                        { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/zipcodes.csv", name: "US Zipcodes", task: "regression", desc: "vega - 46K rows" },
                        { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/wheat.json", name: "Wheat Production", task: "regression", desc: "vega - 200 years" },
                        { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/population.json", name: "World Population", task: "regression", desc: "vega - 249 rows" },
                        { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/movies.json", name: "Movies (Vega)", task: "regression", desc: "vega - 3201 rows" },
                        { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/barley.json", name: "Barley Yields", task: "regression", desc: "vega - 120 rows" },
                        { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/crimea.json", name: "Crimea War Data", task: "regression", desc: "vega - 114 rows, historical" },
                        { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/driving.json", name: "Driving vs Fuel", task: "regression", desc: "vega - 96 rows" },
                        { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/gas.json", name: "Gas Prices", task: "regression", desc: "vega - 118 rows" },
                        { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/ohlc.json", name: "OHLC Stock Data", task: "regression", desc: "vega - 100 rows" },
                        { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/co2-concentration.csv", name: "CO2 Concentration", task: "regression", desc: "vega - 738 rows" },
                        { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/seattle-weather.csv", name: "Seattle Weather", task: "regression", desc: "vega - 1461 rows" },
                        { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/us-employment.csv", name: "US Employment", task: "regression", desc: "vega - 1252 rows" },
                        { url: "https://raw.githubusercontent.com/owid/owid-datasets/master/datasets/Literacy%20rate%20-%20Our%20World%20in%20Data/Literacy%20rate%20-%20Our%20World%20in%20Data.csv", name: "Global Literacy Rates", task: "regression", desc: "Our World in Data - 5808 rows" },
                        { url: "https://raw.githubusercontent.com/owid/co2-data/master/owid-co2-data.csv", name: "OWID CO2 Emissions", task: "regression", desc: "Our World in Data - 50K+ rows" },
                        { url: "https://raw.githubusercontent.com/owid/energy-data/master/owid-energy-data.csv", name: "OWID Energy", task: "regression", desc: "Our World in Data - 22K rows" },
                        { url: "https://raw.githubusercontent.com/owid/owid-datasets/master/datasets/Income%20per%20capita%20-%20Our%20World%20in%20Data/Income%20per%20capita%20-%20Our%20World%20in%20Data.csv", name: "GDP Per Capita", task: "regression", desc: "Our World in Data - 18K rows" },
                        { url: "https://raw.githubusercontent.com/owid/owid-datasets/master/datasets/Life%20expectancy%20-%20Our%20World%20in%20Data/Life%20expectancy%20-%20Our%20World%20in%20Data.csv", name: "Life Expectancy", task: "regression", desc: "Our World in Data - 10K rows" },
                        { url: "https://raw.githubusercontent.com/owid/owid-datasets/master/datasets/Child%20mortality%20-%20Our%20World%20in%20Data/Child%20mortality%20-%20Our%20World%20in%20Data.csv", name: "Child Mortality", task: "regression", desc: "Our World in Data - 7K rows" },
                        { url: "https://raw.githubusercontent.com/owid/owid-datasets/master/datasets/Internet%20usage%20-%20Our%20World%20in%20Data/Internet%20usage%20-%20Our%20World%20in%20Data.csv", name: "Internet Usage", task: "regression", desc: "Our World in Data - 4K rows" },
                        { url: "https://raw.githubusercontent.com/owid/owid-datasets/master/datasets/Human%20Development%20Index%20-%20Our%20World%20in%20Data/Human%20Development%20Index%20-%20Our%20World%20in%20Data.csv", name: "HDI", task: "regression", desc: "Our World in Data - 3K rows" },
                        { url: "https://raw.githubusercontent.com/datasets/gdp/master/data/gdp.csv", name: "World GDP", task: "regression", desc: "datasets/gdp - 12K rows" },
                        { url: "https://raw.githubusercontent.com/datasets/covid-19/main/data/countries-aggregated.csv", name: "COVID-19 Global", task: "regression", desc: "datasets - 23K rows" },
                        { url: "https://raw.githubusercontent.com/datasets/unemployment/master/data/unemployment.csv", name: "US Unemployment Rate", task: "regression", desc: "datasets - 10K rows" },
                        { url: "https://raw.githubusercontent.com/datasets/population/master/data/population.csv", name: "World Population", task: "regression", desc: "datasets - 13K rows" },
                        { url: "https://raw.githubusercontent.com/datasets/co2-fossil-by-country/master/data/fossil-fuel-co2-emissions-by-country.csv", name: "Fossil CO2", task: "regression", desc: "datasets - 20K rows" },
                        { url: "https://raw.githubusercontent.com/fivethirtyeight/data/master/airline-safety/airline-safety.csv", name: "Airline Safety", task: "classification", desc: "FiveThirtyEight - 56 rows" },
                        { url: "https://raw.githubusercontent.com/fivethirtyeight/data/master/beer-data/beer-ratings.csv", name: "Beer Ratings", task: "regression", desc: "FiveThirtyEight - 150K rows" },
                        { url: "https://raw.githubusercontent.com/fivethirtyeight/data/master/bad-drivers/bad-drivers.csv", name: "Bad Drivers", task: "regression", desc: "FiveThirtyEight - 51 rows" },
                        { url: "https://raw.githubusercontent.com/fivethirtyeight/data/master/golf/golf.csv", name: "Golf Majors", task: "classification", desc: "FiveThirtyEight - 3K rows" },
                        { url: "https://raw.githubusercontent.com/fivethirtyeight/data/master/nfl-elo/nfl_games.csv", name: "NFL Games", task: "classification", desc: "FiveThirtyEight - 18K rows" },
                        { url: "https://raw.githubusercontent.com/CSSEGISandData/COVID-19/master/csse_covid_19_data/csse_covid_19_time_series/time_series_covid19_confirmed_global.csv", name: "COVID-19 Time Series", task: "regression", desc: "JHU CSSE - daily confirmed" },
                        { url: "https://raw.githubusercontent.com/CSSEGISandData/COVID-19/master/csse_covid_19_data/csse_covid_19_time_series/time_series_covid19_deaths_global.csv", name: "COVID-19 Deaths", task: "regression", desc: "JHU CSSE - daily deaths" },
                        { url: "https://raw.githubusercontent.com/datasets-br/covid-19/main/data/cases-brazil-states.csv", name: "COVID-19 Brazil", task: "regression", desc: "Brazil states daily" },
                      ].filter((ds) => {
                        const q = recSearch.trim().toLowerCase();
                        if (recTaskFilter !== "all" && ds.task !== recTaskFilter) return false;
                        if (!q) return true;
                        return [ds.name, ds.desc, ds.task].some(v => v.toLowerCase().includes(q));
                      }).map((ds) => (
                        <button
                          key={ds.url}
                          onClick={() => { setUrl(ds.url); setUrlError(null); handleUrlLoad(ds.url); }}
                          className={`flex items-center justify-between p-2 rounded-lg border text-left transition-colors ${
                            url === ds.url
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
