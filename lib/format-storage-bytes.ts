export function formatStorageBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";

  const units = ["B", "KB", "MB", "GB", "TB"] as const;
  let value = bytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const fractionDigits =
    unitIndex === 0 ? 0 : value < 10 ? 1 : value < 100 ? 1 : 0;

  return `${value.toFixed(fractionDigits)} ${units[unitIndex]}`;
}

export function permanentDeleteFreesLabel(bytes: number) {
  if (bytes <= 0) return "No stored content";
  return `Frees ${formatStorageBytes(bytes)} if deleted`;
}