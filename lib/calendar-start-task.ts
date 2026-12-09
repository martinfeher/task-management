import type { CalendarTaskModalAnchorRect } from "@/lib/calendar-task-modal-position";

export type CalendarStartTaskOptions = {
  date: Date;
  dueTimeMinutes?: number | null;
  dueDurationMinutes?: number | null;
  anchorRect?: CalendarTaskModalAnchorRect | null;
};

export type StartCalendarTaskRequest = {
  dueDate: string;
  listId: string;
  dueTimeMinutes?: number | null;
  dueDurationMinutes?: number | null;
};

export function toCalendarDueDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
