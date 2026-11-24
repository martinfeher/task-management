export type DetailPdfOpenDestination = "modal" | "tab";

const STORAGE_KEY = "todolist:detail-pdf-open-destination";

export function readDetailPdfOpenDestination(): DetailPdfOpenDestination {
  if (typeof window === "undefined") return "modal";

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === "tab" || raw === "modal") return raw;
  } catch {
    // ignore
  }

  return "modal";
}

export function writeDetailPdfOpenDestination(
  destination: DetailPdfOpenDestination,
) {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(STORAGE_KEY, destination);
  } catch {
    // ignore
  }
}