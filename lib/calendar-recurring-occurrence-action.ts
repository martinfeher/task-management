import type { TaskListItem } from "@/app/components/todo-app";
import type { CalendarTaskModalAnchorRect } from "@/lib/calendar-task-modal-position";

export type CalendarRecurringOccurrenceActionRequest = (
  task: TaskListItem,
  occurrenceDateKey: string,
  anchorElement: HTMLElement,
) => void;

export type CalendarRecurringOccurrenceActionContext = {
  task: TaskListItem;
  occurrenceDateKey: string;
  anchorRect: CalendarTaskModalAnchorRect;
};