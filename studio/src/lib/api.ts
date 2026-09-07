/**
 * TAM API Client - Studio talks to Python through this boundary
 */

const API_BASE = process.env.TAM_API_URL || "http://localhost:8000";

async function apiFetch(path: string, options?: RequestInit) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(error.detail || "API request failed");
  }

  return res.json();
}

// Datasets API
export const datasets = {
  list: () => apiFetch("/datasets"),

  get: (id: string) => apiFetch(`/datasets/${id}`),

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
    return res.json();
  },

  importUrl: (url: string) =>
    apiFetch("/datasets/url", {
      method: "POST",
      body: JSON.stringify({ url }),
    }),

  importKaggle: (identifier: string) =>
    apiFetch("/datasets/kaggle", {
      method: "POST",
      body: JSON.stringify({ identifier }),
    }),
};

// Training API
export const training = {
  list: () => apiFetch("/training"),

  get: (id: string) => apiFetch(`/training/${id}`),

  start: (config: {
    dataset_id: string;
    task?: string;
    epochs?: number;
    batch_size?: number;
    lr?: number;
    optimizer?: string;
    optimizer_kwargs?: Record<string, any>;
    val_split?: number;
    test_split?: number;
    device?: string;
  }) =>
    apiFetch("/training", {
      method: "POST",
      body: JSON.stringify(config),
    }),

  delete: (id: string) =>
    apiFetch(`/training/${id}`, { method: "DELETE" }),
};

// Models API
export const models = {
  list: () => apiFetch("/models"),

  get: (id: string) => apiFetch(`/models/${id}`),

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
};

// Health check
export const health = {
  check: () => apiFetch("/health"),
};
