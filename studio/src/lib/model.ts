export function formatTask(task: string | undefined | null): string {
  if (!task) return "";
  return task
    .split("_")
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ");
}