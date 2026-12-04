import { startOfLocalDay, toDateKey } from "@/lib/task-due-date";

export function getTaskDueDateKey(dueDate: string | null | undefined) {
  if (!dueDate) return null;

  const date = new Date(dueDate);
  if (Number.isNaN(date.getTime())) return null;

  return toDateKey(startOfLocalDay(date));
}

export function getCalendarTaskDisplayDateKey(task: {
  dueDate?: string | null;
  calendarOccurrenceDateKey?: string;
}) {
  if (
    "calendarOccurrenceDateKey" in task &&
    typeof task.calendarOccurrenceDateKey === "string"
  ) {
    return task.calendarOccurrenceDateKey;
  }

  return getTaskDueDateKey(task.dueDate ?? null);
}