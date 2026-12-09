import { getTaskDueDateKey } from "@/lib/calendar-task-date-key";
import { getTodayDateKey, isDueDateToday } from "@/lib/task-due-date";
import { normalizeDueTimeMinutes } from "@/lib/task-due-time";

export type TodayViewTaskLike = {
  completed: boolean;
  dueDate: string | null;
  dueTimeMinutes?: number | null;
};

export function isOverdueTaskForTodayView(
  dueDate: string | null,
  todayKey: string = getTodayDateKey(),
): boolean {
  const dueKey = getTaskDueDateKey(dueDate);
  return dueKey !== null && dueKey < todayKey;
}

export function compareTasksForTodayOverdueSection<
  T extends TodayViewTaskLike,
>(a: T, b: T): number {
  const aKey = getTaskDueDateKey(a.dueDate) ?? "";
  const bKey = getTaskDueDateKey(b.dueDate) ?? "";
  const keyCmp = aKey.localeCompare(bKey);
  if (keyCmp !== 0) return keyCmp;

  const aTime = normalizeDueTimeMinutes(a.dueTimeMinutes ?? null);
  const bTime = normalizeDueTimeMinutes(b.dueTimeMinutes ?? null);
  if (aTime === bTime) return 0;
  if (aTime === null) return 1;
  if (bTime === null) return -1;
  return aTime - bTime;
}

/** Today-due section: timed tasks first (ascending), then all-day tasks. */
export function compareTasksForTodayDaySection<
  T extends TodayViewTaskLike,
>(a: T, b: T): number {
  const aTime = normalizeDueTimeMinutes(a.dueTimeMinutes ?? null);
  const bTime = normalizeDueTimeMinutes(b.dueTimeMinutes ?? null);

  if (aTime !== null && bTime !== null) {
    return aTime - bTime;
  }
  if (aTime !== null) return -1;
  if (bTime !== null) return 1;
  return 0;
}

export function splitTasksForTodayView<T extends TodayViewTaskLike>(
  tasks: readonly T[],
  todayKey: string = getTodayDateKey(),
): { overdue: T[]; today: T[] } {
  const overdue: T[] = [];
  const today: T[] = [];

  for (const task of tasks) {
    if (task.completed) continue;

    if (isDueDateToday(task.dueDate)) {
      today.push(task);
      continue;
    }

    if (isOverdueTaskForTodayView(task.dueDate, todayKey)) {
      overdue.push(task);
    }
  }

  overdue.sort(compareTasksForTodayOverdueSection);
  today.sort(compareTasksForTodayDaySection);
  return { overdue, today };
}

export function isTimedTaskForTodayDaySection(task: TodayViewTaskLike): boolean {
  return normalizeDueTimeMinutes(task.dueTimeMinutes ?? null) !== null;
}

/** Split today-due tasks into scheduled-time rows vs all-day / no-time rows (order preserved). */
export function splitTodayDaySectionTasks<T extends TodayViewTaskLike>(
  tasks: readonly T[],
): { timed: T[]; anytime: T[] } {
  const timed: T[] = [];
  const anytime: T[] = [];
  for (const task of tasks) {
    if (isTimedTaskForTodayDaySection(task)) {
      timed.push(task);
    } else {
      anytime.push(task);
    }
  }
  return { timed, anytime };
}

type TodayViewListRef = { id: string; name: string };

export function buildTodayViewSectionsFromLists<
  TTask extends TodayViewTaskLike,
  TItem extends TodayViewTaskLike,
>(
  lists: TodayViewListRef[],
  tasksByList: Record<string, TTask[]>,
  mapItem: (task: TTask, listId: string, listName: string) => TItem,
): { overdue: TItem[]; today: TItem[] } {
  const items = lists.flatMap((list) =>
    (tasksByList[list.id] ?? []).map((task) =>
      mapItem(task, list.id, list.name),
    ),
  );

  return splitTasksForTodayView(items);
}