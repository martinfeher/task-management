import { formatTimestampForDisplay } from "@/lib/display-time-format";
import type { TimeFormatPreference } from "@/lib/time-format-preference";
import { startOfLocalDay, toDateKey } from "@/lib/task-due-date";
import type { TaskListItem } from "@/app/components/todo-app";

export type CompletedTasksDayGroup = {
  label: string;
  dayKey: string;
  tasks: TaskListItem[];
};

function completionInstant(task: TaskListItem): Date | null {
  const raw = task.updatedAt;
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatCompletedTaskTime(
  updatedAt: string | null | undefined,
): string | null {
  if (!updatedAt) return null;
  const date = new Date(updatedAt);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

/** Completion stamp for completed-section rows (date + time). */
export function formatCompletedTaskDateTime(
  updatedAt: string | null | undefined,
  preference?: TimeFormatPreference,
): string | null {
  if (!updatedAt) return null;
  const date = new Date(updatedAt);
  if (Number.isNaN(date.getTime())) return null;
  return formatTimestampForDisplay(date, preference);
}

function dayGroupLabel(day: Date, now: Date): string {
  const todayKey = toDateKey(startOfLocalDay(now));
  const dayKey = toDateKey(startOfLocalDay(day));
  if (dayKey === todayKey) return "Today";

  const yesterday = startOfLocalDay(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (dayKey === toDateKey(yesterday)) return "Yesterday";

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  })
    .format(day)
    .toUpperCase();
}

function compareTasksByCompletion(
  a: TaskListItem,
  b: TaskListItem,
  oldestFirst: boolean,
) {
  const aTime = completionInstant(a)?.getTime() ?? 0;
  const bTime = completionInstant(b)?.getTime() ?? 0;
  if (aTime !== bTime) {
    return oldestFirst ? aTime - bTime : bTime - aTime;
  }
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
}

export function groupCompletedTasksByDay(
  tasks: TaskListItem[],
  options: { oldestFirst: boolean; now?: Date },
): CompletedTasksDayGroup[] {
  const now = options.now ?? new Date();
  const oldestFirst = options.oldestFirst;
  const byDay = new Map<string, TaskListItem[]>();

  for (const task of tasks) {
    const instant = completionInstant(task);
    const dayKey = instant
      ? toDateKey(startOfLocalDay(instant))
      : "unknown";
    const bucket = byDay.get(dayKey);
    if (bucket) {
      bucket.push(task);
    } else {
      byDay.set(dayKey, [task]);
    }
  }

  const groups: CompletedTasksDayGroup[] = [];

  for (const [dayKey, dayTasks] of byDay.entries()) {
    const sortedTasks = [...dayTasks].sort((a, b) =>
      compareTasksByCompletion(a, b, oldestFirst),
    );
    const label =
      dayKey === "unknown"
        ? "Earlier"
        : dayGroupLabel(startOfLocalDay(new Date(`${dayKey}T12:00:00`)), now);

    groups.push({ label, dayKey, tasks: sortedTasks });
  }

  groups.sort((a, b) => {
    if (a.dayKey === "unknown") return 1;
    if (b.dayKey === "unknown") return -1;
    return oldestFirst
      ? a.dayKey.localeCompare(b.dayKey)
      : b.dayKey.localeCompare(a.dayKey);
  });

  return groups;
}

export function filterCompletedTasksByQuery(
  tasks: TaskListItem[],
  query: string,
) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return tasks;
  return tasks.filter((task) =>
    task.name.toLowerCase().includes(normalized),
  );
}