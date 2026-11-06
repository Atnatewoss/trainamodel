export function formatTask(task: string | undefined | null): string {
  if (!task) return "";
  return task
    .split(/[_-]/)
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ");
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return "?";
  if (bytes === 0) return "0 B";
  if (bytes < 0) return "?";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "?";
  return value.toLocaleString();
}

export function filenameFromPath(path: string | undefined | null): string {
  if (!path) return "";
  return path.split(/[\\/]/).pop() || path;
}

export function testMetric(test: Record<string, number | null> | undefined) {
  if (!test) return { label: "Test metric", value: "-" };
  if (typeof test.accuracy === "number") {
    return { label: "Accuracy", value: `${(test.accuracy * 100).toFixed(1)}%` };
  }
  if (typeof test.mse === "number") {
    return { label: "MSE", value: test.mse.toFixed(2) };
  }
  if (typeof test.loss === "number") {
    return { label: "Loss", value: test.loss.toFixed(4) };
  }
  return { label: "Test metric", value: "-" };
}
