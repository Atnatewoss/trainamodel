"use client";

import { useState, useEffect, useMemo, useRef } from "react";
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
  ArrowUpRight,
  Link as LinkIcon,
  Download,
} from "@phosphor-icons/react";
import { formatTask } from "@/lib/model";
import { useToast } from "@/components/toast/provider";

type AddMethod = "upload" | "url" | "kaggle";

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
  const [addMethod, setAddMethod] = useState<AddMethod | null>(null);
  const [url, setUrl] = useState("");
  const [dragging, setDragging] = useState(false);
  const [samples, setSamples] = useState<DatasetInfo[]>([]);
  const [loaded, setLoaded] = useState<DatasetInfo[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [kaggleImporting, setKaggleImporting] = useState(false);
  const [kaggleError, setKaggleError] = useState<string | null>(null);
  const [urlLoading, setUrlLoading] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [taskFilter, setTaskFilter] = useState("all");
  const [sortFilter, setSortFilter] = useState("newest");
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
      setAddMethod(null);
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
      setAddMethod(null);
      toast(`Loaded "${ds.name}" from URL`, "success");
    } catch {
      setUrlError("Network error. Is the server running?");
    } finally {
      setUrlLoading(false);
    }
  }

  async function handleFileUpload(file: File) {
    setUploading(true);
    setUploadError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/datasets/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setUploadError(data.error || "Upload failed");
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
      setAddMethod(null);
      toast(`Loaded "${ds.name}" from file`, "success");
    } catch {
      setUploadError("Upload failed. Is the server running?");
    } finally {
      setUploading(false);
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
      </header>

      {/* Quick Start: Sample Datasets */}
      {samples.length > 0 && (
        <section className="rounded-lg border border-border bg-surface">
          <div className="px-4 py-3 border-b border-border">
            <h2 className="text-sm font-medium">Quick Start</h2>
            <p className="text-xs text-muted mt-0.5">
              Click a sample dataset to load it instantly.
            </p>
          </div>
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {samples.slice(0, 6).map((ds) => (
              <button
                key={ds.id}
                onClick={(e) => handleLoad(e, ds)}
                disabled={loadingId === ds.id}
                className={`text-left p-3 rounded-lg border transition-all ${
                  loadingId === ds.id
                    ? "border-accent bg-accent/5 cursor-wait"
                    : "border-border hover:border-accent/40 hover:bg-accent/5"
                }`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium capitalize truncate">{ds.name}</h3>
                  {loadingId === ds.id ? (
                    <Spinner className="w-3.5 h-3.5 text-accent animate-spin shrink-0" />
                  ) : (
                    <Play weight="fill" className="w-3.5 h-3.5 text-accent shrink-0" />
                  )}
                </div>
                <div className="flex items-center gap-2 mt-2 text-xs text-muted">
                  <span>{ds.rows?.toLocaleString() ?? "?"} rows</span>
                  {ds.task && <span>· {ds.task}</span>}
                </div>
              </button>
            ))}
          </div>
          {samples.length > 6 && (
            <div className="px-4 pb-4">
              <p className="text-xs text-muted">+{samples.length - 6} more samples below</p>
            </div>
          )}
        </section>
      )}

      {/* Add Data Section */}
      <section className="rounded-lg border border-border bg-surface">
        <div className="px-4 py-3 border-b border-border">
          <h2 className="text-sm font-medium">Add Data</h2>
        </div>
        <div className="p-4 space-y-3">
          {/* Method selector */}
          <div className="flex gap-2">
            {([
              { id: "upload" as const, label: "Upload File", icon: Upload },
              { id: "url" as const, label: "From URL", icon: LinkIcon },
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
                accept=".csv,.json,.jsonl,.parquet,.xlsx,.tsv,.png,.jpg,.jpeg,.webp,.gif,.wav,.mp3,.flac,.ogg,.zip,.tar,.gz,.tgz,.txt"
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
                  CSV, JSON, Parquet, images, audio, ZIP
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
                  onClick={() => handleUrlLoad()}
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
                Supports public URLs, Google Drive, Hugging Face datasets
              </p>

              {/* URL Recommendations */}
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
                <div className="grid grid-cols-1 gap-1.5 max-h-96 overflow-y-auto pr-1">
                  {[
                    // datasciencedojo
                    { url: "https://raw.githubusercontent.com/datasciencedojo/datasets/master/titanic.csv", name: "Titanic", task: "classification", desc: "datasciencedojo - 891 rows" },
                    { url: "https://raw.githubusercontent.com/datasciencedojo/datasets/master/insurance.csv", name: "Insurance", task: "regression", desc: "datasciencedojo - 1338 rows" },
                    { url: "https://raw.githubusercontent.com/datasciencedojo/datasets/master/grades.csv", name: "Student Grades", task: "regression", desc: "datasciencedojo - 96 rows" },
                    { url: "https://raw.githubusercontent.com/datasciencedojo/datasets/master/loan_prediction.csv", name: "Loan Prediction", task: "classification", desc: "datasciencedojo - 614 rows" },
                    { url: "https://raw.githubusercontent.com/datasciencedojo/datasets/master/mushroom.csv", name: "Mushroom", task: "classification", desc: "datasciencedojo - 8124 rows" },
                    { url: "https://raw.githubusercontent.com/datasciencedojo/datasets/master/german_credit.csv", name: "German Credit", task: "classification", desc: "datasciencedojo - 1000 rows" },
                    { url: "https://raw.githubusercontent.com/datasciencedojo/datasets/master/weather.csv", name: "Weather", task: "classification", desc: "datasciencedojo - 10K rows" },
                    // seaborn
                    { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/iris.csv", name: "Iris", task: "classification", desc: "seaborn - 150 rows" },
                    { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/tips.csv", name: "Restaurant Tips", task: "regression", desc: "seaborn - 244 rows" },
                    { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/diamonds.csv", name: "Diamonds", task: "regression", desc: "seaborn - 53940 rows" },
                    { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/flights.csv", name: "Flights", task: "regression", desc: "seaborn - 144 rows" },
                    { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/planets.csv", name: "Exoplanets", task: "regression", desc: "seaborn - 1035 rows" },
                    { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/titanic.csv", name: "Titanic (seaborn)", task: "classification", desc: "seaborn - 891 rows" },
                    { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/anscombe.csv", name: "Anscombe Quartet", task: "regression", desc: "seaborn - 44 rows" },
                    { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/brain_networks.csv", name: "Brain Networks", task: "classification", desc: "seaborn - 62 rows, fMRI" },
                    { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/fmri.csv", name: "fMRI", task: "classification", desc: "seaborn - 1024 rows" },
                    { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/ucberkeley_admissions.csv", name: "UCB Admissions", task: "classification", desc: "seaborn - 4526 rows" },
                    { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/attention.csv", name: "Attention", task: "regression", desc: "seaborn - 256 rows" },
                    { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/government.csv", name: "Government", task: "regression", desc: "seaborn - 300 rows" },
                    { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/dowjones.csv", name: "Dow Jones", task: "regression", desc: "seaborn - 124 rows, time series" },
                    { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/seaice.csv", name: "Sea Ice", task: "regression", desc: "seaborn - 12K rows, time series" },
                    // jbrownlee
                    { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/pima-indians-diabetes.data.csv", name: "Pima Diabetes", task: "classification", desc: "brownlee - 768 rows" },
                    { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/housing.csv", name: "Boston Housing", task: "regression", desc: "brownlee - 506 rows" },
                    { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/iris.csv", name: "Iris (brownlee)", task: "classification", desc: "brownlee - 150 rows, no header" },
                    { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/sonar.csv", name: "Sonar (Mines vs Rocks)", task: "classification", desc: "brownlee - 208 rows" },
                    { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/wine.csv", name: "Wine Quality", task: "classification", desc: "brownlee - 178 rows" },
                    { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/airline-passengers.csv", name: "Airline Passengers", task: "regression", desc: "brownlee - 144 rows, time series" },
                    { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/daily-min-temperatures.csv", name: "Daily Temperatures", task: "regression", desc: "brownlee - 3650 rows, time series" },
                    { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/monthly-sunspots.csv", name: "Monthly Sunspots", task: "regression", desc: "brownlee - 2820 rows, time series" },
                    { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/daily-temperatures.csv", name: "Daily Temps (NY)", task: "regression", desc: "brownlee - 3650 rows" },
                    { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/yearly-sunspots.csv", name: "Yearly Sunspots", task: "regression", desc: "brownlee - 309 rows" },
                    { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/births.csv", name: "US Births", task: "regression", desc: "brownlee - 400K rows" },
                    { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/shampoo.csv", name: "Shampoo Sales", task: "regression", desc: "brownlee - 36 rows, time series" },
                    { url: "https://raw.githubusercontent.com/jbrownlee/Datasets/master/solar.csv", name: "Solar Radiation", task: "regression", desc: "brownlee - 118K rows" },
                    // vega
                    { url: "https://raw.githubusercontent.com/vega/vega-datasets/main/data/cars.json", name: "Cars (Vega)", task: "regression", desc: "vega - 406 rows" },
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
                    // Our World in Data
                    { url: "https://raw.githubusercontent.com/owid/co2-data/master/owid-co2-data.csv", name: "OWID CO2 Emissions", task: "regression", desc: "Our World in Data - 50K+ rows" },
                    { url: "https://raw.githubusercontent.com/owid/energy-data/master/owid-energy-data.csv", name: "OWID Energy", task: "regression", desc: "Our World in Data - 22K rows" },
                    // FiveThirtyEight
                    { url: "https://raw.githubusercontent.com/fivethirtyeight/data/master/airline-safety/airline-safety.csv", name: "Airline Safety", task: "classification", desc: "FiveThirtyEight - 56 rows" },
                    { url: "https://raw.githubusercontent.com/fivethirtyeight/data/master/beer-data/beer-ratings.csv", name: "Beer Ratings", task: "regression", desc: "FiveThirtyEight - 150K rows" },
                    { url: "https://raw.githubusercontent.com/fivethirtyeight/data/master/bad-drivers/bad-drivers.csv", name: "Bad Drivers", task: "regression", desc: "FiveThirtyEight - 51 rows" },
                    { url: "https://raw.githubusercontent.com/fivethirtyeight/data/master/golf/golf.csv", name: "Golf Majors", task: "classification", desc: "FiveThirtyEight - 3K rows" },
                    { url: "https://raw.githubusercontent.com/fivethirtyeight/data/master/nfl-elo/nfl_games.csv", name: "NFL Games", task: "classification", desc: "FiveThirtyEight - 18K rows" },
                    // datasets
                    { url: "https://raw.githubusercontent.com/datasets/population/master/data/population.csv", name: "World Population", task: "regression", desc: "datasets - 13K rows" },
                    { url: "https://raw.githubusercontent.com/datasets/gdp/master/data/gdp.csv", name: "World GDP", task: "regression", desc: "datasets - 12K rows" },
                    { url: "https://raw.githubusercontent.com/datasets/covid-19/main/data/countries-aggregated.csv", name: "COVID-19 Global", task: "regression", desc: "datasets - 23K rows" },
                    { url: "https://raw.githubusercontent.com/datasets/unemployment/master/data/unemployment.csv", name: "US Unemployment", task: "regression", desc: "datasets - 10K rows" },
                    { url: "https://raw.githubusercontent.com/datasets/co2-fossil-by-country/master/data/fossil-fuel-co2-emissions-by-country.csv", name: "Fossil CO2", task: "regression", desc: "datasets - 20K rows" },
                    // UCI-style (via GitHub)
                    { url: "https://raw.githubusercontent.com/plotly/datasets/master/2010-alcohol-consumption-by-country.csv", name: "Alcohol Consumption", task: "regression", desc: "plotly - 193 rows" },
                    { url: "https://raw.githubusercontent.com/plotly/datasets/master/gapminderData.csv", name: "Gapminder", task: "regression", desc: "plotly - 1704 rows" },
                    { url: "https://raw.githubusercontent.com/plotly/datasets/master/2014_world_gdp_with_codes.csv", name: "World GDP Codes", task: "regression", desc: "plotly - 224 rows" },
                    { url: "https://raw.githubusercontent.com/plotly/datasets/master/imports-exports-85.csv", name: "Imports/Exports", task: "regression", desc: "plotly - 179 rows" },
                    { url: "https://raw.githubusercontent.com/plotly/datasets/master/midwest.csv", name: "Midwest Demographics", task: "regression", desc: "plotly - 437 rows" },
                    { url: "https://raw.githubusercontent.com/plotly/datasets/master/school_earnings.csv", name: "School Earnings", task: "regression", desc: "plotly - 172 rows" },
                    { url: "https://raw.githubusercontent.com/plotly/datasets/master/iris.csv", name: "Iris (plotly)", task: "classification", desc: "plotly - 150 rows" },
                    // kearthelme (Kaggle mirror datasets)
                    { url: "https://raw.githubusercontent.com/keerthikan/Spam SMS Detection Dataset/master/spam.csv", name: "SMS Spam", task: "classification", desc: "5572 rows, text" },
                    // Scikit-learn style (on GitHub)
                    { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/penguins.csv", name: "Penguins", task: "classification", desc: "seaborn - 344 rows" },
                    { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/mpg.csv", name: "MPG (Cars)", task: "regression", desc: "seaborn - 398 rows" },
                    { url: "https://raw.githubusercontent.com/mwaskom/seaborn-data/master/brain_networks.csv", name: "Brain Networks", task: "classification", desc: "seaborn - 62 rows" },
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

          {/* Kaggle method */}
          {addMethod === "kaggle" && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={url}
                  onChange={(e) => { setUrl(e.target.value); setKaggleError(null); }}
                  placeholder="e.g. zillow/zecon"
                  disabled={kaggleImporting}
                  className="flex-1 px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-colors disabled:opacity-50"
                />
                <button
                  onClick={() => handleKaggleImport()}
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

              {/* Kaggle Recommendations */}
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
                <div className="grid grid-cols-1 gap-1.5 max-h-96 overflow-y-auto pr-1">
                  {[
                    { id: "kaggle/titanic", name: "Titanic", task: "classification", desc: "Classic survival prediction" },
                    { id: "kaggle/house-prices-advanced-regression-techniques", name: "House Prices", task: "regression", desc: "Ames housing regression" },
                    { id: "uciml/iris", name: "Iris", task: "classification", desc: "Classic flower classification" },
                    { id: "uciml/wine-quality", name: "Wine Quality", task: "regression", desc: "Red wine quality scoring" },
                    { id: "kaggle/california-housing-prices", name: "California Housing", task: "regression", desc: "California district housing prices" },
                    { id: "kaggle/heart-disease-prediction", name: "Heart Disease", task: "classification", desc: "Heart disease risk prediction" },
                    { id: "kaggle/diabetes-prediction", name: "Diabetes Prediction", task: "classification", desc: "Pima diabetes prediction" },
                    { id: "kaggle/credit-card-fraud-detection", name: "Credit Card Fraud", task: "classification", desc: "Fraudulent transaction detection" },
                    { id: "kaggle/customer-churn-prediction", name: "Customer Churn", task: "classification", desc: "Telecom customer churn" },
                    { id: "kaggle/breast-cancer-wisconsin", name: "Breast Cancer", task: "classification", desc: "Wisconsin breast cancer diagnosis" },
                    { id: "kaggle/cat-vs-dog", name: "Cats vs Dogs", task: "image classification", desc: "Pet image classification" },
                    { id: "kaggle/flowers-classification", name: "Flowers", task: "image classification", desc: "5 flower species recognition" },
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
    </div>
  );
}
