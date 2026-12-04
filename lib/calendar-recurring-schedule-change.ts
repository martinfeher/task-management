import type { TaskListItem } from "@/app/components/todo-app";
import { getCalendarTaskDisplayDateKey } from "@/lib/calendar-task-date-key";
import type { CalendarDropSlot } from "@/lib/calendar-time-grid";
import {
  getCalendarTaskClickAnchorRect,
  type CalendarTaskModalAnchorRect,
} from "@/lib/calendar-task-modal-position";
import {
  normalizeDueDurationMinutes,
  normalizeDueTimeMinutes,
  type TaskDueTime,
} from "@/lib/task-due-time";
import { parseRecurrenceRule } from "@/lib/task-recurrence";

const DEFAULT_CALENDAR_TASK_DURATION_MINUTES = 60;

export function resolveCalendarTaskDurationMinutes(task: {
  dueDurationMinutes?: number | null;
}): number {
  const stored = normalizeDueDurationMinutes(task.dueDurationMinutes);
  if (stored !== null && stored > 0) {
    return stored;
  }

  return DEFAULT_CALENDAR_TASK_DURATION_MINUTES;
}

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
  nextDueTime?: TaskDueTime | null,
) {
  const rule = parseRecurrenceRule(task.recurrenceRule);
  if (!rule) return false;

  const dateChanged = targetSlot.dateKey !== sourceDateKey;
  const startChanged = targetSlot.dueTimeMinutes !== sourceTimeMinutes;
  const durationChanged =
    nextDueTime !== undefined &&
    nextDueTime !== null &&
    normalizeDueDurationMinutes(nextDueTime.dueDurationMinutes) !==
      resolveCalendarTaskDurationMinutes(task);

  return dateChanged || startChanged || durationChanged;
}

export function tryPromptRecurringDueTimeChange(options: {
  task: TaskListItem;
  sourceDateKey: string;
  nextDueTime: TaskDueTime;
  anchorElement: HTMLElement;
  onRecurringScheduleChange?: (
    request: CalendarRecurringScheduleChangeRequest,
  ) => boolean;
}): boolean {
  const {
    task,
    sourceDateKey,
    nextDueTime,
    anchorElement,
    onRecurringScheduleChange,
  } = options;

  if (!onRecurringScheduleChange) return false;

  const resolvedSourceDateKey =
    getCalendarTaskDisplayDateKey(task) ?? sourceDateKey;
  const sourceTimeMinutes = normalizeDueTimeMinutes(task.dueTimeMinutes);
  const targetSlot: CalendarDropSlot = {
    dateKey: resolvedSourceDateKey,
    dueTimeMinutes: nextDueTime.dueTimeMinutes,
  };

  if (
    !shouldPromptRecurringScheduleChange(
      task,
      resolvedSourceDateKey,
      sourceTimeMinutes,
      targetSlot,
      nextDueTime,
    )
  ) {
    return false;
  }

  return onRecurringScheduleChange({
    task,
    sourceDateKey: resolvedSourceDateKey,
    sourceTimeMinutes,
    targetSlot,
    nextDueTime,
    anchorRect: getCalendarTaskClickAnchorRect(anchorElement),
  });
}