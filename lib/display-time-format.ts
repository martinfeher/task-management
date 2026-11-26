import {
  readTimeFormatPreferenceFromStorage,
  type TimeFormatPreference,
} from "@/lib/time-format-preference";
import { normalizeDueTimeMinutes } from "@/lib/task-due-time";

function resolvePreference(
  preference?: TimeFormatPreference,
): TimeFormatPreference {
  if (preference) return preference;
  if (typeof window !== "undefined") {
    return readTimeFormatPreferenceFromStorage();
  }
  return "24h";
}

export function formatMinutesForDisplay(
  minutes: number | null,
  preference?: TimeFormatPreference,
): string | null {
  const normalized = normalizeDueTimeMinutes(minutes);
  if (normalized === null) return null;

  const pref = resolvePreference(preference);
  const hours24 = Math.floor(normalized / 60);
  const mins = normalized % 60;

  if (pref === "24h") {
    return `${String(hours24).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
  }

  const period = hours24 >= 12 ? "pm" : "am";
  const hours12 = hours24 % 12 || 12;
  if (mins === 0) {
    return `${hours12}${period}`;
  }

  return `${hours12}:${String(mins).padStart(2, "0")}${period}`;
}

export function formatDueTimeRangeForDisplay(
  dueTimeMinutes: number | null,
  dueDurationMinutes: number | null,
  preference?: TimeFormatPreference,
) {
  const pref = resolvePreference(preference);
  const start = formatMinutesForDisplay(dueTimeMinutes, pref);
  if (!start) return null;

  const duration =
    dueDurationMinutes != null && Number.isFinite(dueDurationMinutes)
      ? Math.round(dueDurationMinutes)
      : null;
  if (!duration || duration <= 0) return start;

  const startMinutes = normalizeDueTimeMinutes(dueTimeMinutes);
  if (startMinutes === null) return start;

  const end = formatMinutesForDisplay(startMinutes + duration, pref);
  if (!end) return start;

  if (pref === "12h") {
    const startPeriod = start.match(/(am|pm)$/)?.[1];
    const endPeriod = end.match(/(am|pm)$/)?.[1];
    const startWithoutPeriod = start.replace(/(am|pm)$/, "");
    if (startPeriod && startPeriod === endPeriod) {
      return `${startWithoutPeriod}–${end}`;
    }
  }

  return `${start}-${end}`;
}

export function formatHourLabelForDisplay(
  hour: number,
  preference?: TimeFormatPreference,
) {
  const normalized = ((hour % 24) + 24) % 24;
  const pref = resolvePreference(preference);

  if (pref === "24h") {
    return String(normalized);
  }

  const period = normalized >= 12 ? "pm" : "am";
  const hours12 = normalized % 12 || 12;
  return `${hours12}${period}`;
}

export function formatClockTimeFromDate(
  date: Date,
  preference?: TimeFormatPreference,
) {
  const minutes = date.getHours() * 60 + date.getMinutes();
  return (
    formatMinutesForDisplay(minutes, preference) ??
    `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`
  );
}

export function formatTimestampForDisplay(
  value: string | Date,
  preference?: TimeFormatPreference,
  options?: { includeSeconds?: boolean },
) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return typeof value === "string" ? value : "";
  }

  const pref = resolvePreference(preference);
  const datePart = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  }).format(date);

  const timePart = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    second: options?.includeSeconds ? "2-digit" : undefined,
    hour12: pref === "12h",
  }).format(date);

  return `${datePart} · ${timePart}`;
}