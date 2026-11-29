import type { CalendarTaskModalAnchorRect } from "./calendar-task-modal-position";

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