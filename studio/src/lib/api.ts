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
};

// Training API
export const training = {
  listModels: () => apiFetch("/training"),

  getModel: (id: string) => apiFetch(`/training/${id}`),

  deleteModel: (id: string) =>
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
};

// Health check
export const health = {
  check: () => apiFetch("/health"),
};
