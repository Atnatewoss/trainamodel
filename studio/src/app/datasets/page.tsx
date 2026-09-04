"use client";

import { useState } from "react";
import {
  Upload,
  FileCsv,
  FileJs,
  FileImage,
  FileAudio,
  Folder,
  Link,
  X,
  CheckCircle,
  ArrowUpRight,
} from "@phosphor-icons/react";

type DatasetSource = "file" | "url" | "folder";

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
  const [source, setSource] = useState<DatasetSource>("file");
  const [url, setUrl] = useState("");
  const [dragging, setDragging] = useState(false);

  return (
    <div className="p-6 lg:p-8 max-w-6xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Datasets</h1>
        <p className="text-muted text-sm mt-1">
          Load your data. Any format, any source.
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

      <section className="rounded-xl border border-border bg-surface">
        <div className="px-5 py-4 border-b border-border">
          <h2 className="text-sm font-medium">Loaded Datasets</h2>
        </div>
        <div className="p-8 text-center">
          <p className="text-sm text-muted">
            No datasets loaded yet. Upload a file to get started.
          </p>
        </div>
      </section>
    </div>
  );
}
