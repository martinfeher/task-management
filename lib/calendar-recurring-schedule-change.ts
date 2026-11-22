import type { TaskListItem } from "@/app/components/todo-app";
import type { CalendarDropSlot } from "@/lib/calendar-time-grid";
import type { CalendarTaskModalAnchorRect } from "@/lib/calendar-task-modal-position";
import type { TaskDueTime } from "@/lib/task-due-time";
import { parseRecurrenceRule } from "@/lib/task-recurrence";

export type CalendarRecurringScheduleChangeRequest = {
  task: TaskListItem;
  sourceDateKey: string;
  sourceTimeMinutes: number | null;
  targetSlot: CalendarDropSlot;
  nextDueTime: TaskDueTime | null;
  anchorRect: CalendarTaskModalAnchorRect;
};

export function shouldPromptRecurringScheduleChange(
  task: TaskListItem,
  sourceDateKey: string,
  sourceTimeMinutes: number | null,
  targetSlot: CalendarDropSlot,
) {
  const rule = parseRecurrenceRule(task.recurrenceRule);
  if (!rule) return false;

  const dateChanged = targetSlot.dateKey !== sourceDateKey;
  const timeChanged =
    dateChanged || targetSlot.dueTimeMinutes !== sourceTimeMinutes;

  return timeChanged;
}