import {
  getCalendarTaskClickAnchorRect,
  type CalendarTaskModalAnchorRect,
} from "./calendar-task-modal-position";
import { getCalendarTaskDisplayDateKey } from "./calendar-task-date-key";

export type CalendarTaskEditorSession = {
  taskId: string;
  occurrenceDateKey: string;
  anchorRect: CalendarTaskModalAnchorRect;
  capturedAt: number;
};

const CALENDAR_TASK_EDITOR_SESSION_MAX_AGE_MS = 30_000;

let lastCalendarTaskEditorSession: CalendarTaskEditorSession | null = null;

export function rememberCalendarTaskEditorSession(session: {
  taskId: string;
  occurrenceDateKey: string;
  anchorRect: CalendarTaskModalAnchorRect;
}) {
  lastCalendarTaskEditorSession = {
    ...session,
    capturedAt: performance.now(),
  };
}

export function peekCalendarTaskEditorSession(
  taskId: string,
): CalendarTaskEditorSession | null {
  if (
    !lastCalendarTaskEditorSession ||
    lastCalendarTaskEditorSession.taskId !== taskId
  ) {
    return null;
  }

  if (
    performance.now() - lastCalendarTaskEditorSession.capturedAt >
    CALENDAR_TASK_EDITOR_SESSION_MAX_AGE_MS
  ) {
    lastCalendarTaskEditorSession = null;
    return null;
  }

  return lastCalendarTaskEditorSession;
}

export function clearCalendarTaskEditorSession() {
  lastCalendarTaskEditorSession = null;
}

/** Calendar grid create or tracked draft — show Create in the task modal. */
export function isCalendarNewTaskModalDraft(
  taskId: string | null,
  taskName: string | null | undefined,
  trackedDraftId: string | null,
  trackedDraftIdRefValue: string | null = null,
) {
  if (!taskId) return false;
  if (
    taskId === trackedDraftId ||
    (trackedDraftIdRefValue !== null && taskId === trackedDraftIdRefValue)
  ) {
    return true;
  }
  if (taskName?.trim()) return false;
  return Boolean(peekCalendarTaskEditorSession(taskId)?.anchorRect);
}

export function openCalendarTaskEditorFromClick(
  event: { stopPropagation: () => void; currentTarget: HTMLElement },
  task: {
    id: string;
    dueDate?: string | null;
    calendarOccurrenceDateKey?: string;
  },
  day: Date,
  toDateKey: (date: Date) => string,
  options: {
    suppressTaskClickRef: { current: boolean };
    openTaskEditor: (taskId: string) => void;
    hideHoverPreview?: () => void;
  },
) {
  event.stopPropagation();

  if (options.suppressTaskClickRef.current) {
    options.suppressTaskClickRef.current = false;
    return;
  }

  options.hideHoverPreview?.();

  const occurrenceDateKey =
    getCalendarTaskDisplayDateKey(task) ?? toDateKey(day);
  rememberCalendarTaskEditorSession({
    taskId: task.id,
    occurrenceDateKey,
    anchorRect: getCalendarTaskClickAnchorRect(event.currentTarget),
  });
  options.openTaskEditor(task.id);
}