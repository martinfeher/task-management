import { formatShortDayMonth, formatShortDayMonthYear } from "@/lib/date-format";
import { formatClockTimeFromDate } from "@/lib/display-time-format";
import type { TimeFormatPreference } from "@/lib/time-format-preference";

/**
 * Helpers for the "All" view: incomplete tasks and notes ordered by the last
 * time their title or content changed (`contentUpdatedAt`), grouped under quiet date
 * headings.
 */

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const SHORT_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const LONG_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

type RecentEditCandidate = {
  name: string;
  completed: boolean;
  isNote: boolean;
  hasDetails?: boolean;
  parentId?: string | null;
  contentUpdatedAt?: string | null;
  updatedAt?: string | null;
};

/** Milliseconds of the last title / content edit; unknown (just created) sorts first. */
export function getContentEditedAtMs(task: RecentEditCandidate): number {
  const raw = task.contentUpdatedAt ?? null;
  if (!raw) return Number.POSITIVE_INFINITY;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
}

/** Whether an item belongs in the "All" (recent edits) view; tasks and notes alike. */
export function isRecentEditCandidate(task: RecentEditCandidate) {
  if (task.parentId) return false;
  if (task.completed) return false;
  if (!task.name.trim() && !task.hasDetails) return false;
  return true;
}

/** Newest edit first; ties keep a stable order by name. */
export function compareByContentEditedDesc(
  a: RecentEditCandidate,
  b: RecentEditCandidate,
) {
  const aMs = getContentEditedAtMs(a);
  const bMs = getContentEditedAtMs(b);
  if (aMs !== bMs) return aMs > bMs ? -1 : 1;
  return a.name.localeCompare(b.name);
}

function startOfLocalDay(ms: number) {
  const date = new Date(ms);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/** Quiet group heading: Today, Yesterday, Earlier this week, This month, then month names. */
export function getRecentEditGroupLabel(
  editedAtMs: number,
  now: number = Date.now(),
) {
  if (!Number.isFinite(editedAtMs)) return "Today";

  const today = startOfLocalDay(now);
  if (editedAtMs >= today) return "Today";
  if (editedAtMs >= today - DAY_MS) return "Yesterday";
  if (editedAtMs >= today - 6 * DAY_MS) return "Earlier this week";

  const edited = new Date(editedAtMs);
  const current = new Date(now);
  if (
    edited.getFullYear() === current.getFullYear() &&
    edited.getMonth() === current.getMonth()
  ) {
    return "Earlier this month";
  }

  const month = LONG_MONTHS[edited.getMonth()];
  return edited.getFullYear() === current.getFullYear()
    ? month
    : `${month} ${edited.getFullYear()}`;
}

/** Time portion only: "just now", "12 min ago", "14:05", "Mon", "4 Aug". */
export function formatRecentEditTimeDetail(
  editedAtMs: number,
  now: number = Date.now(),
  preference?: TimeFormatPreference,
) {
  if (!Number.isFinite(editedAtMs)) return "just now";

  const elapsed = Math.max(0, now - editedAtMs);
  if (elapsed < MINUTE_MS) return "just now";
  if (elapsed < 60 * MINUTE_MS) {
    return `${Math.floor(elapsed / MINUTE_MS)} min ago`;
  }

  const edited = new Date(editedAtMs);
  const today = startOfLocalDay(now);
  if (editedAtMs >= today - DAY_MS) {
    return formatClockTimeFromDate(edited, preference);
  }
  if (editedAtMs >= today - 6 * DAY_MS) {
    return SHORT_WEEKDAYS[edited.getDay()];
  }
  return edited.getFullYear() === new Date(now).getFullYear()
    ? formatShortDayMonth(edited)
    : formatShortDayMonthYear(edited);
}

/** "edited just now", "edited 12 min ago", "edited 14:05", "edited Mon", "edited 4 Aug". */
export function formatRecentEditTime(
  editedAtMs: number,
  now: number = Date.now(),
  preference?: TimeFormatPreference,
) {
  return `edited ${formatRecentEditTimeDetail(editedAtMs, now, preference)}`;
}
