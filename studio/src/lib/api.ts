/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * tam API client. Studio talks to the Python server through this boundary.
 */

import type {
  DatasetInfo,
  ModelDetail,
  ModelSplit,
  ModelSummary,
  RemoteHardware,
  RemoteJob,
  RemoteLimits,
  RemoteProvider,
} from "./types";
import { formatBytes, filenameFromPath } from "./model";

export function getApiBase(): string {
  return process.env.TAM_API_URL || "http://localhost:8000";
}

export const API_BASE = getApiBase();

async function apiFetch(path: string, options?: RequestInit) {
  let res: Response;
  try {
    res = await fetch(`${getApiBase()}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options?.headers,
      },
    });
  } catch {
    throw new Error(`Cannot reach the tam API at ${getApiBase()}. Start it with tam studio or tam server.`);
  }

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(error.detail || "API request failed");
  }

  return res.json();
}

function normalizeColumns(columns: unknown): DatasetInfo["columnDetails"] {
  if (!Array.isArray(columns)) return [];
  return columns
    .map((column) =>
      typeof column === "string"
        ? { name: column }
        : {
            name: (column as { name?: string })?.name || "",
            dtype: (column as { dtype?: string })?.dtype,
            nullable: (column as { nullable?: boolean })?.nullable,
            unique_count: (column as { unique_count?: number })?.unique_count,
          },
    )
    .filter((column) => Boolean(column.name));
}

function normalizeDataset(raw: any): DatasetInfo {
  const sourcePath = raw.source_path || raw.path || "";
  const sizeBytes = Number(raw.size_bytes || 0);
  const columnDetails = normalizeColumns(raw.columns);
  return {
    id: raw.id,
    name: raw.name || raw.id,
    filename: raw.filename || filenameFromPath(sourcePath),
    rows: raw.num_rows ?? raw.rows ?? null,
    task: raw.task_type ?? raw.task ?? null,
    size: raw.size || formatBytes(sizeBytes),
    sizeBytes,
    columns: columnDetails.map((column) => column.name),
    columnDetails,
    createdAt: raw.created_at || "",
    sourcePath,
    path: sourcePath,
    num_rows: raw.num_rows ?? raw.rows ?? null,
    size_bytes: sizeBytes,
    files: raw.files || [],
  };
}

function normalizeSplit(split: any): ModelSplit {
  return {
    total: split?.total,
    train: split?.train,
    val: split?.val,
    test: split?.test,
    val_fraction: split?.val_fraction,
    test_fraction: split?.test_fraction,
  };
}

function normalizeModelSummary(raw: any): ModelSummary {
  const sizeMb =
    typeof raw.size_mb === "number"
      ? raw.size_mb
      : typeof raw.size_bytes === "number"
        ? raw.size_bytes / (1024 * 1024)
        : null;

  return {
    id: raw.id,
    name: raw.name || raw.dataset_name || raw.id,
    task: raw.task_type || raw.task || "unknown",
    modelClass: raw.model_class || "",
    optimizer: raw.optimizer || "",
    epochs: raw.epochs ?? 0,
    createdAt: raw.created_at || "",
    targetColumn: raw.target_column || "",
    test: raw.test || {},
    split: normalizeSplit(raw.split),
    numFeatures: raw.num_features ?? 0,
    numClasses: raw.num_classes ?? 0,
    sizeMb,
    numParams: typeof raw.num_params === "number" ? raw.num_params : null,
    hasPlot: Boolean(raw.has_plot),
    hasModel: Boolean(raw.has_model ?? raw.hasModel),
    datasetId: raw.dataset_id || raw.datasetId || "",
    hfModelId: raw.hf_model_id || raw.hfModelId || null,
    tamCompatible:
      raw.tam_compatible ?? raw.tamCompatible ?? !(raw.hf_model_id || raw.hfModelId),
    initMode: raw.init_mode || "scratch",
    baseModelId: raw.base_model_id || raw.baseModelId || null,
  };
}

function normalizeModelDetail(raw: any): ModelDetail {
  return {
    ...normalizeModelSummary(raw),
    datasetName: raw.dataset_name || raw.name || raw.id,
    datasetId: raw.dataset_id || "",
    device: raw.device || "",
    batchSize: raw.batch_size ?? 0,
    lr: raw.lr ?? 0,
    optimizerKwargs: raw.optimizer_kwargs || {},
    labelMap: raw.label_map || null,
    history: raw.history || {},
    modelPath: raw.model_path || `~/.tam/models/${raw.id}`,
  };
}

export const datasets = {
  list: async () => {
    const data = await apiFetch("/datasets");
    return {
      datasets: ((data.datasets || []) as any[]).map(normalizeDataset),
    };
  },

  get: async (id: string) => normalizeDataset(await apiFetch(`/datasets/${id}`)),

  delete: (id: string) =>
    apiFetch(`/datasets/${id}`, { method: "DELETE" }),

  upload: async (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch(`${API_BASE}/datasets/upload`, {
      method: "POST",
      body: formData,
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(error.detail || "Upload failed");
    }
    const data = await res.json();
    return { dataset: normalizeDataset(data.dataset) };
  },

  importUrl: async (url: string) => {
    const data = await apiFetch("/datasets/url", {
      method: "POST",
      body: JSON.stringify({ url }),
    });
    return { dataset: normalizeDataset(data.dataset) };
  },

  importKaggle: async (identifier: string) => {
    const data = await apiFetch("/datasets/kaggle", {
      method: "POST",
      body: JSON.stringify({ identifier }),
    });
    return { dataset: normalizeDataset(data.dataset) };
  },

  importHuggingFace: async (repoId: string, filePath?: string, revision?: string) => {
    const data = await apiFetch("/datasets/huggingface", {
      method: "POST",
      body: JSON.stringify({ repo_id: repoId, file_path: filePath || null, revision: revision || null }),
    });
    return { dataset: normalizeDataset(data.dataset) };
  },

  importHuggingFaceJob: (repoId: string, filePath?: string, revision?: string) =>
    apiFetch("/datasets/huggingface/jobs", {
      method: "POST",
      body: JSON.stringify({ repo_id: repoId, file_path: filePath || null, revision: revision || null }),
    }),

  huggingFaceJob: (jobId: string) =>
    apiFetch(`/datasets/huggingface/jobs/${jobId}`),
};

export const training = {
  list: () => apiFetch("/training"),

  get: (id: string) => apiFetch(`/training/${id}`),

  start: (config: {
    dataset_id: string;
    source?: string;
    name?: string;
    task?: string;
    epochs?: number;
    batch_size?: number;
    lr?: number;
    optimizer?: string;
    optimizer_kwargs?: Record<string, any>;
    val_split?: number;
    test_split?: number;
    device?: string;
    target?: string;
    init_mode?: "scratch" | "finetune";
    base_model_id?: string | null;
    freeze_backbone?: boolean;
  }) =>
    apiFetch("/training", {
      method: "POST",
      body: JSON.stringify(config),
    }),

  delete: (id: string) =>
    apiFetch(`/training/${id}`, { method: "DELETE" }),
};

export const models = {
  list: async () => {
    const data = await apiFetch("/models");
    return {
      models: ((data.models || []) as any[]).map(normalizeModelSummary),
    };
  },

  get: async (id: string) =>
    normalizeModelDetail(await apiFetch(`/models/${id}`)),

  predict: (id: string, inputs: Record<string, any>) =>
    apiFetch(`/models/${id}/predict`, {
      method: "POST",
      body: JSON.stringify(inputs),
    }),

  delete: (id: string) =>
    apiFetch(`/models/${id}`, { method: "DELETE" }),

  getPlotUrl: (id: string) => `${API_BASE}/models/${id}/plot`,

  importHuggingFace: (modelId: string) =>
    apiFetch("/models/hf", {
      method: "POST",
      body: JSON.stringify({ model_id: modelId }),
    }),

  huggingFaceJob: (jobId: string) =>
    apiFetch(`/models/hf/jobs/${jobId}`),
};

export const health = {
  check: () => apiFetch("/health"),
};

export const settings = {
  providerCredentials: () =>
    apiFetch("/settings/providers") as Promise<{
      providers: { provider: string; label: string; configured: boolean; source: string | null; hint?: string }[];
    }>,
  saveProviderToken: (provider: string, token: string) =>
    apiFetch(`/settings/providers/${provider}/token`, {
      method: "PUT",
      body: JSON.stringify({ token }),
    }),
  removeProviderToken: (provider: string) =>
    apiFetch(`/settings/providers/${provider}/token`, { method: "DELETE" }),
};

export const remote = {
  providers: () =>
    apiFetch("/remote/providers") as Promise<{
      providers: RemoteProvider[];
      limits: RemoteLimits;
    }>,

  hardware: (provider: string) =>
    apiFetch(`/remote/providers/${provider}/hardware`) as Promise<{ hardware: RemoteHardware[] }>,

  submit: (body: Record<string, unknown>) =>
    apiFetch("/remote/jobs", { method: "POST", body: JSON.stringify(body) }) as Promise<RemoteJob>,

  jobs: () => apiFetch("/remote/jobs") as Promise<{ jobs: RemoteJob[] }>,

  get: (id: string) => apiFetch(`/remote/jobs/${id}`) as Promise<RemoteJob>,

  cancel: (id: string) =>
    apiFetch(`/remote/jobs/${id}/cancel`, { method: "POST" }) as Promise<RemoteJob>,

  logs: (id: string) => apiFetch(`/remote/jobs/${id}/logs`) as Promise<{ logs: string }>,
};
