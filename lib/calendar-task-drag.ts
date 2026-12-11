import {
  useCallback,
  useEffect,
  useState,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { calendarTaskItemClassName } from "@/lib/calendar-layout";
import { resolveCalendarSlotFromPoint } from "@/lib/calendar-drag";
import type {
  CalendarDropSlot,
  CalendarGridMetrics,
} from "@/lib/calendar-time-grid";
import {
  getCalendarTaskDisplayDateKey,
  getTaskDueDateKey,
} from "@/lib/calendar-task-date-key";
import { getDefaultTaskDurationMinutes } from "@/app/components/calendar-timed-task-block";
import {
  normalizeDueDurationMinutes,
  normalizeDueTimeMinutes,
  normalizeDueTimeZone,
  type TaskDueTime,
} from "@/lib/task-due-time";
import type { TaskListItem } from "@/app/components/todo-app";
import {
  shouldPromptRecurringScheduleChange,
  type CalendarRecurringScheduleChangeRequest,
} from "@/lib/calendar-recurring-schedule-change";
import { parseRecurrenceRule } from "@/lib/task-recurrence";
import { getCalendarTaskClickAnchorRect } from "@/lib/calendar-task-modal-position";
import {
  buildCalendarTaskMoveSnapshot,
  type CalendarTaskMoveSnapshot,
} from "@/lib/calendar-task-move-undo";

export const CALENDAR_TASK_DRAG_THRESHOLD_PX = 2;
export const CALENDAR_ALL_DAY_TO_TIMED_DEFAULT_DURATION_MINUTES = 60;
export const CALENDAR_TASK_DRAGGING_CLASS = "calendar-task-dragging";
/** Keeps +0.5px drag title/time through drop settle (after pointer-up). */
export const CALENDAR_TASK_DRAG_TYPOGRAPHY_CLASS =
  "calendar-task-drag-typography";
/** After drop: lock title/time size (no font transition) until hold ends. */
export const CALENDAR_TASK_DROP_FONT_HOLD_CLASS =
  "calendar-task-drop-font-hold";
/** Keeps +0.5px title/time after drop until the pointer leaves the task. */
export const CALENDAR_TASK_POST_DROP_HOVER_FONT_CLASS =
  "calendar-task-post-drop-hover-font";
export const CALENDAR_TASK_DRAG_CURSOR = "move";

/**
 * Survives CalendarTimedTaskBlock remount after drag (source hide → drop remount).
 * Keeps title/time at hover (+0.5px) until the pointer leaves the dropped task.
 */
export function useCalendarTaskPostDropHoverFont() {
  const [postDropHoverFontTaskId, setPostDropHoverFontTaskId] = useState<
    string | null
  >(null);

  const markPostDropHoverFont = useCallback((taskId: string) => {
    setPostDropHoverFontTaskId(taskId);
  }, []);

  const clearPostDropHoverFont = useCallback((taskId?: string) => {
    setPostDropHoverFontTaskId((current) => {
      if (current == null) return null;
      if (taskId != null && current !== taskId) return current;
      return null;
    });
  }, []);

  return {
    postDropHoverFontTaskId,
    markPostDropHoverFont,
    clearPostDropHoverFont,
  };
}

/** Hides the dropped task in the all-day row while cross-date timed drop settles. */
export function useCalendarTaskDropRevealMask() {
  const [maskedAllDayTaskId, setMaskedAllDayTaskId] = useState<string | null>(
    null,
  );

  const markTaskJustDropped = useCallback((taskId: string) => {
    setMaskedAllDayTaskId(taskId);
  }, []);

  const clearAllDayDropRevealMask = useCallback((taskId?: string) => {
    setMaskedAllDayTaskId((current) => {
      if (current == null) return null;
      if (taskId != null && current !== taskId) return current;
      return null;
    });
  }, []);

  return {
    maskedAllDayTaskId,
    markTaskJustDropped,
    clearAllDayDropRevealMask,
  };
}

export function getCalendarTaskDragPreviewDuration(
  task: TaskListItem,
  sourceTimeMinutes: number | null,
) {
  if (sourceTimeMinutes === null) {
    return CALENDAR_ALL_DAY_TO_TIMED_DEFAULT_DURATION_MINUTES;
  }

  return getDefaultTaskDurationMinutes(task);
}

export function getCalendarTaskDragSurface(taskButton: HTMLElement) {
  return (
    taskButton.closest<HTMLElement>("[data-calendar-timed-task-block]") ??
    taskButton
  );
}

export type CalendarTaskDragState = {
  taskId: string;
  sourceDateKey: string;
  sourceTimeMinutes: number | null;
  pointerId: number;
  captureTarget: HTMLElement;
};

export type CalendarTaskDragPreviewState = {
  taskId: string;
  sourceDateKey: string;
  sourceTimeMinutes: number | null;
};

export type CalendarTaskDropSettleState = {
  taskId: string;
  sourceDateKey: string;
  sourceTimeMinutes: number | null;
  targetDateKey: string;
  targetTimeMinutes: number | null;
};

export type CalendarTaskDragEndPayload = {
  targetSlot: CalendarDropSlot;
  dragState: CalendarTaskDragState;
};

export type CalendarTaskDragEndOptions = {
  deferRecurringSchedulePrompt?: boolean;
};

export function shouldCommitCalendarTaskDropPreview(
  didMove: boolean,
  payload: CalendarTaskDragEndPayload | null,
  options?: CalendarTaskDragEndOptions,
): payload is CalendarTaskDragEndPayload {
  return Boolean(didMove && payload && !options?.deferRecurringSchedulePrompt);
}

export function getCalendarTaskDragPreviewState(
  draggingTaskPreview: CalendarTaskDragPreviewState | null,
  dropSettle: CalendarTaskDropSettleState | null,
): CalendarTaskDragPreviewState | null {
  if (draggingTaskPreview) return draggingTaskPreview;
  if (!dropSettle) return null;

  return {
    taskId: dropSettle.taskId,
    sourceDateKey: dropSettle.sourceDateKey,
    sourceTimeMinutes: dropSettle.sourceTimeMinutes,
  };
}

export function getCalendarDropSlotForRender(
  dropTargetSlot: CalendarDropSlot | null,
  dropSettle: CalendarTaskDropSettleState | null,
): CalendarDropSlot | null {
  if (dropTargetSlot) return dropTargetSlot;

  if (!dropSettle) return null;

  return {
    dateKey: dropSettle.targetDateKey,
    dueTimeMinutes: dropSettle.targetTimeMinutes,
  };
}

export function useCalendarTaskDropSettle(
  tasks: TaskListItem[],
  onSettled?: (taskId: string) => void,
) {
  const [dropSettle, setDropSettle] = useState<CalendarTaskDropSettleState | null>(
    null,
  );

  const beginDropSettle = useCallback((state: CalendarTaskDropSettleState) => {
    setDropSettle(state);
  }, []);

  const clearDropSettle = useCallback(() => {
    setDropSettle(null);
  }, []);

  useEffect(() => {
    if (!dropSettle) return;

    const task = tasks.find((item) => item.id === dropSettle.taskId);
    if (!task) {
      setDropSettle(null);
      onSettled?.(dropSettle.taskId);
      return;
    }

    const taskDateKey = getCalendarTaskDisplayDateKey(task);
    const taskTimeMinutes = normalizeDueTimeMinutes(task.dueTimeMinutes);

    if (
      taskDateKey === dropSettle.targetDateKey &&
      taskTimeMinutes === dropSettle.targetTimeMinutes
    ) {
      const settledTaskId = dropSettle.taskId;
      setDropSettle(null);
      onSettled?.(settledTaskId);
    }
  }, [dropSettle, onSettled, tasks]);

  return { dropSettle, beginDropSettle, clearDropSettle };
}

export { getCalendarTaskDisplayDateKey, getTaskDueDateKey } from "@/lib/calendar-task-date-key";

export function isCalendarTaskAtDragSource(
  task: Pick<TaskListItem, "dueDate" | "dueTimeMinutes"> & {
    calendarOccurrenceDateKey?: string;
  },
  dragPreview: CalendarTaskDragPreviewState,
) {
  const taskDateKey = getCalendarTaskDisplayDateKey(task);
  if (taskDateKey !== dragPreview.sourceDateKey) return false;

  return (
    normalizeDueTimeMinutes(task.dueTimeMinutes) ===
    dragPreview.sourceTimeMinutes
  );
}

export function isCalendarTaskDragOccurrence(
  task: Pick<TaskListItem, "id" | "dueDate"> & {
    calendarOccurrenceDateKey?: string;
  },
  dragPreview: CalendarTaskDragPreviewState | null | undefined,
) {
  if (!dragPreview || dragPreview.taskId !== task.id) return false;
  return getCalendarTaskDisplayDateKey(task) === dragPreview.sourceDateKey;
}

export function shouldShowCalendarInternalDragSlotMarker(
  draggingTask: Pick<TaskListItem, "dueDate" | "dueTimeMinutes"> | null,
  draggingTaskPreview: CalendarTaskDragPreviewState | null,
  dropSettle: CalendarTaskDropSettleState | null = null,
) {
  if (dropSettle) return false;
  if (!draggingTask || !draggingTaskPreview) return true;

  return isCalendarTaskAtDragSource(draggingTask, draggingTaskPreview);
}

export function isCalendarAllDayDropSlot(
  slot: CalendarDropSlot | null,
  dateKey: string,
): boolean {
  return slot?.dateKey === dateKey && slot.dueTimeMinutes === null;
}

export function isCalendarDragOverDifferentSlot(
  activeDropSlot: CalendarDropSlot,
  source: CalendarTaskDragPreviewState,
): boolean {
  return (
    activeDropSlot.dateKey !== source.sourceDateKey ||
    activeDropSlot.dueTimeMinutes !== source.sourceTimeMinutes
  );
}

export function shouldShowCalendarAllDayInternalDropPreview(
  activeDropSlot: CalendarDropSlot | null,
  dateKey: string,
  draggingTask: Pick<TaskListItem, "id"> | null,
  draggingTaskPreview: CalendarTaskDragPreviewState | null,
  dropSettle: CalendarTaskDropSettleState | null = null,
): boolean {
  if (
    dropSettle &&
    dropSettle.sourceTimeMinutes !== null &&
    dropSettle.targetTimeMinutes !== null &&
    dropSettle.sourceDateKey !== dropSettle.targetDateKey
  ) {
    return false;
  }

  if (!draggingTask || !draggingTaskPreview || !activeDropSlot) return false;
  if (!isCalendarAllDayDropSlot(activeDropSlot, dateKey)) return false;

  return isCalendarDragOverDifferentSlot(activeDropSlot, draggingTaskPreview);
}

function isCrossDateTimedDropSettle(
  dropSettle: CalendarTaskDropSettleState | null,
  taskId: string,
): dropSettle is CalendarTaskDropSettleState {
  return (
    dropSettle != null &&
    dropSettle.taskId === taskId &&
    dropSettle.sourceTimeMinutes !== null &&
    dropSettle.targetTimeMinutes !== null &&
    dropSettle.sourceDateKey !== dropSettle.targetDateKey
  );
}

/** Hides timed tasks that briefly land in the all-day bucket after a cross-date drop. */
export function shouldHideCalendarAllDayOccurrenceDuringDropSettle(
  task: Pick<TaskListItem, "id" | "dueTimeMinutes"> & {
    calendarOccurrenceDateKey?: string;
    dueDate?: string | null;
  },
  dayDateKey: string,
  dropSettle: CalendarTaskDropSettleState | null,
  maskedAllDayTaskId: string | null = null,
): boolean {
  if (maskedAllDayTaskId === task.id) {
    const taskDateKey = getCalendarTaskDisplayDateKey(task);
    if (taskDateKey === dayDateKey && isCrossDateTimedDropSettle(dropSettle, task.id)) {
      return (
        dayDateKey === dropSettle.targetDateKey ||
        dayDateKey === dropSettle.sourceDateKey
      );
    }
    if (
      dropSettle == null &&
      taskDateKey === dayDateKey &&
      normalizeDueTimeMinutes(task.dueTimeMinutes) === null
    ) {
      return true;
    }
  }

  if (!isCrossDateTimedDropSettle(dropSettle, task.id)) return false;

  const taskDateKey = getCalendarTaskDisplayDateKey(task);
  if (taskDateKey !== dayDateKey) return false;

  return (
    dayDateKey === dropSettle.targetDateKey ||
    dayDateKey === dropSettle.sourceDateKey
  );
}

export function shouldShowCalendarAllDayExternalDropPreview(
  activeDropSlot: CalendarDropSlot | null,
  dateKey: string,
  externalDraggingTaskId: string | null,
  draggingTaskPreview: CalendarTaskDragPreviewState | null,
): boolean {
  if (!externalDraggingTaskId || draggingTaskPreview) return false;
  return isCalendarAllDayDropSlot(activeDropSlot, dateKey);
}

export function shouldHideCalendarAllDayTaskDuringInternalDrag(
  task: Pick<TaskListItem, "id" | "dueDate" | "dueTimeMinutes"> & {
    calendarOccurrenceDateKey?: string;
  },
  dayDateKey: string,
  draggingTaskPreview: CalendarTaskDragPreviewState | null,
  activeDropSlot: CalendarDropSlot | null,
): boolean {
  if (!draggingTaskPreview || draggingTaskPreview.taskId !== task.id) {
    return false;
  }

  if (!isCalendarTaskAtDragSource(task, draggingTaskPreview)) {
    return false;
  }

  if (!activeDropSlot) return false;

  if (getCalendarTaskDisplayDateKey(task) !== dayDateKey) return false;

  return isCalendarDragOverDifferentSlot(activeDropSlot, draggingTaskPreview);
}

export function shouldShowCalendarAllDaySourcePlaceholderDuringInternalDrag(
  task: Pick<TaskListItem, "id" | "dueDate" | "dueTimeMinutes"> & {
    calendarOccurrenceDateKey?: string;
  },
  dayDateKey: string,
  draggingTaskPreview: CalendarTaskDragPreviewState | null,
  activeDropSlot: CalendarDropSlot | null,
  dropSettle: CalendarTaskDropSettleState | null = null,
): boolean {
  if (isCrossDateTimedDropSettle(dropSettle, task.id)) {
    return false;
  }

  if (!draggingTaskPreview || draggingTaskPreview.taskId !== task.id) {
    return false;
  }

  if (!isCalendarTaskAtDragSource(task, draggingTaskPreview)) {
    return false;
  }

  if (getCalendarTaskDisplayDateKey(task) !== dayDateKey) {
    return false;
  }

  if (!activeDropSlot) {
    return false;
  }

  return isCalendarDragOverDifferentSlot(activeDropSlot, draggingTaskPreview);
}

/**
 * Keep the last resolved timed slot when hit-testing misses the grid
 * (column gaps, headers). Real all-day slots (`dueTimeMinutes: null`) are
 * kept as-is so timed → all-day previews and drops work.
 */
export function stabilizeCalendarTimedDropSlot(
  slot: CalendarDropSlot | null,
  lastTimedSlot: CalendarDropSlot | null,
): { slot: CalendarDropSlot | null; lastTimedSlot: CalendarDropSlot | null } {
  if (!slot) {
    return { slot: lastTimedSlot, lastTimedSlot };
  }

  if (slot.dueTimeMinutes !== null) {
    return { slot, lastTimedSlot: slot };
  }

  return { slot, lastTimedSlot };
}

export function getActiveCalendarDropSlot(
  internalSlot: CalendarDropSlot | null,
  externalDateKey: string | null,
  externalTimeMinutes: number | null,
): CalendarDropSlot | null {
  if (internalSlot) return internalSlot;

  if (!externalDateKey) return null;

  return {
    dateKey: externalDateKey,
    dueTimeMinutes: externalTimeMinutes,
  };
}

export function applyCalendarTaskDrop(
  dragState: CalendarTaskDragState,
  targetSlot: CalendarDropSlot,
  task: TaskListItem,
  onSetTaskDueDate?: (taskId: string, dateValue: string | null) => void,
  onSetTaskDueTime?: (taskId: string, dueTime: TaskDueTime) => void,
  onSetTaskDueDateAndTime?: (
    taskId: string,
    dateValue: string | null,
    dueTime: TaskDueTime,
  ) => void,
  onRecurringScheduleChange?: (
    request: CalendarRecurringScheduleChangeRequest,
  ) => boolean,
  dragSurface?: HTMLElement | null,
): boolean {
  const dateChanged = targetSlot.dateKey !== dragState.sourceDateKey;

  let nextDueTime: TaskDueTime | null = null;

  if (targetSlot.dueTimeMinutes !== null) {
    const timeChanged =
      dateChanged || targetSlot.dueTimeMinutes !== dragState.sourceTimeMinutes;

    if (timeChanged) {
      const dueDurationMinutes =
        dragState.sourceTimeMinutes === null
          ? normalizeDueDurationMinutes(task.dueDurationMinutes) ??
            CALENDAR_ALL_DAY_TO_TIMED_DEFAULT_DURATION_MINUTES
          : task.dueDurationMinutes;

      nextDueTime = {
        dueTimeMinutes: targetSlot.dueTimeMinutes,
        dueDurationMinutes,
        dueTimeZone: normalizeDueTimeZone(task.dueTimeZone),
      };
    }
  } else if (dragState.sourceTimeMinutes !== null) {
    nextDueTime = {
      dueTimeMinutes: null,
      dueDurationMinutes: null,
      dueTimeZone: normalizeDueTimeZone(task.dueTimeZone),
    };
  }

  const needsRecurringSchedulePrompt = shouldPromptRecurringScheduleChange(
    task,
    dragState.sourceDateKey,
    dragState.sourceTimeMinutes,
    targetSlot,
    nextDueTime,
  );
  const isRecurringTask = Boolean(parseRecurrenceRule(task.recurrenceRule));
  if (needsRecurringSchedulePrompt && isRecurringTask && dragSurface) {
    const anchorRect = getCalendarTaskClickAnchorRect(dragSurface);
    const scheduleRequest: CalendarRecurringScheduleChangeRequest = {
      task,
      sourceDateKey: dragState.sourceDateKey,
      sourceTimeMinutes: dragState.sourceTimeMinutes,
      targetSlot,
      nextDueTime,
      anchorRect,
    };
    const deferred = onRecurringScheduleChange?.(scheduleRequest) ?? false;
    if (deferred) {
      return true;
    }
    return true;
  }

  // When both the date and the time change together, apply them in a single
  // atomic update. Two separate requests (date, then time) can race on the
  // server — the date-change request resets the time fields, so if it
  // resolves after the time-change request the task briefly flashes back to
  // its old time/all-day slot before snapping to the right place.
  if (dateChanged && nextDueTime && onSetTaskDueDateAndTime) {
    onSetTaskDueDateAndTime(dragState.taskId, targetSlot.dateKey, nextDueTime);
    return false;
  }

  if (dateChanged && onSetTaskDueDate) {
    onSetTaskDueDate(dragState.taskId, targetSlot.dateKey);
  }

  if (nextDueTime && onSetTaskDueTime) {
    onSetTaskDueTime(dragState.taskId, nextDueTime);
  }

  return false;
}

type BindCalendarTaskDragOptions = {
  task: TaskListItem;
  sourceDateKey: string;
  hourStart: number;
  hourHeightPx: number;
  onSetTaskDueDate?: (taskId: string, dateValue: string | null) => void;
  onSetTaskDueTime?: (taskId: string, dueTime: TaskDueTime) => void;
  onSetTaskDueDateAndTime?: (
    taskId: string,
    dateValue: string | null,
    dueTime: TaskDueTime,
  ) => void;
  dragStateRef: MutableRefObject<CalendarTaskDragState | null>;
  suppressTaskClickRef: MutableRefObject<boolean>;
  setDropTargetSlot: (slot: CalendarDropSlot | null) => void;
  resizingTaskIdRef?: MutableRefObject<string | null>;
  onDragStart?: (point: { clientX: number; clientY: number }) => void;
  onDragMove?: (
    point: { clientX: number; clientY: number },
    slot: CalendarDropSlot | null,
  ) => void;
  onDragEnd?: (
    didMove: boolean,
    payload: CalendarTaskDragEndPayload | null,
    options?: CalendarTaskDragEndOptions,
  ) => void;
  onCalendarTaskMoved?: (snapshot: CalendarTaskMoveSnapshot) => void;
  onRecurringScheduleChange?: (
    request: CalendarRecurringScheduleChangeRequest,
  ) => boolean;
  /** Fired on pointer up when the gesture did not become a drag (click often does not fire after pointerdown). */
  onTaskTap?: (target: HTMLElement) => void;
};

export function bindCalendarTaskDrag(
  event: ReactPointerEvent<HTMLElement>,
  {
    task,
    sourceDateKey,
    hourStart,
    hourHeightPx,
    onSetTaskDueDate,
    onSetTaskDueTime,
    onSetTaskDueDateAndTime,
    dragStateRef,
    suppressTaskClickRef,
    setDropTargetSlot,
    resizingTaskIdRef,
    onDragStart,
    onDragMove,
    onDragEnd,
    onCalendarTaskMoved,
    onRecurringScheduleChange,
    onTaskTap,
  }: BindCalendarTaskDragOptions,
) {
  if (
    event.button !== 0 ||
    (!onSetTaskDueDate && !onSetTaskDueTime && !onSetTaskDueDateAndTime)
  ) {
    return;
  }

  if (resizingTaskIdRef?.current) {
    return;
  }

  const sourceTimeMinutes = normalizeDueTimeMinutes(task.dueTimeMinutes);
  const taskButton = event.currentTarget;
  const dragSurface = getCalendarTaskDragSurface(taskButton);
  const pointerId = event.pointerId;
  const startX = event.clientX;
  const startY = event.clientY;
  const grabOffsetY = startY - dragSurface.getBoundingClientRect().top;
  const timeGrid = dragSurface.closest<HTMLElement>("[data-calendar-time-grid]");
  const frozenGridMetrics: CalendarGridMetrics = {
    hourStart: Number(
      timeGrid?.getAttribute("data-hour-start") ?? String(hourStart),
    ),
    hourHeightPx: Number(
      timeGrid?.getAttribute("data-hour-height") ?? String(hourHeightPx),
    ),
    gridTopOffsetPx: Number(
      timeGrid?.getAttribute("data-grid-top-offset") ?? String(hourHeightPx),
    ),
  };
  let dragStarted = false;
  let lastTimedDropSlot: CalendarDropSlot | null =
    sourceTimeMinutes !== null
      ? { dateKey: sourceDateKey, dueTimeMinutes: sourceTimeMinutes }
      : null;

  function publishDropTargetSlot(slot: CalendarDropSlot | null) {
    const stabilized = stabilizeCalendarTimedDropSlot(slot, lastTimedDropSlot);
    lastTimedDropSlot = stabilized.lastTimedSlot;
    setDropTargetSlot(stabilized.slot);
    return stabilized.slot;
  }

  function resolveSlotFromDragPoint(clientX: number, clientY: number) {
    return resolveCalendarSlotFromPoint(
      clientX,
      clientY,
      frozenGridMetrics.hourStart,
      frozenGridMetrics.hourHeightPx,
      clientY - grabOffsetY,
      frozenGridMetrics,
    );
  }

  function clearPendingListeners() {
    document.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerup", onPointerUp);
    document.removeEventListener("pointercancel", onPointerUp);
  }

  function finishDrag(upEvent: PointerEvent) {
    document.body.style.cursor = "";
    document.body.style.userSelect = "";

    if (taskButton.hasPointerCapture(pointerId)) {
      try {
        taskButton.releasePointerCapture(pointerId);
      } catch {
        // Ignore if the element was already released or disconnected.
      }
    }

    const dragState = dragStateRef.current;
    const targetSlot = resolveSlotFromDragPoint(
      upEvent.clientX,
      upEvent.clientY,
    );

    let movedToDifferentSlot = false;

    if (dragState && targetSlot) {
      movedToDifferentSlot =
        targetSlot.dateKey !== dragState.sourceDateKey ||
        targetSlot.dueTimeMinutes !== dragState.sourceTimeMinutes;

      if (movedToDifferentSlot) {
        const dragEndPayload: CalendarTaskDragEndPayload = {
          targetSlot,
          dragState,
        };
        const deferredRecurringPrompt = applyCalendarTaskDrop(
          dragState,
          targetSlot,
          task,
          onSetTaskDueDate,
          onSetTaskDueTime,
          onSetTaskDueDateAndTime,
          onRecurringScheduleChange,
          dragSurface,
        );
        onDragEnd?.(true, dragEndPayload, {
          deferRecurringSchedulePrompt: deferredRecurringPrompt,
        });

        if (!deferredRecurringPrompt) {
          const moveSnapshot = buildCalendarTaskMoveSnapshot(
            dragState,
            targetSlot,
            task,
          );
          if (moveSnapshot) {
            onCalendarTaskMoved?.(moveSnapshot);
          }
        }
      }
    }

    dragStateRef.current = null;
    if (!movedToDifferentSlot) {
      // Pointer moved past the drag threshold but never changed slot (click
      // jitter). Treat as a tap so opening another calendar task still works —
      // otherwise onDragStart may have closed the editor and the click is lost.
      if (onTaskTap) {
        suppressTaskClickRef.current = true;
        onTaskTap(taskButton);
      } else {
        suppressTaskClickRef.current = false;
      }
      onDragEnd?.(false, null);
    } else {
      suppressTaskClickRef.current = true;
    }
    dragSurface.classList.remove(CALENDAR_TASK_DRAGGING_CLASS);
    lastTimedDropSlot = null;
    setDropTargetSlot(null);
  }

  function onPointerMove(moveEvent: PointerEvent) {
    if (moveEvent.pointerId !== pointerId) return;

    if (!dragStarted) {
      if (resizingTaskIdRef?.current) return;

      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (Math.hypot(dx, dy) < CALENDAR_TASK_DRAG_THRESHOLD_PX) return;

      dragStarted = true;
      clearPendingListeners();
      try {
        taskButton.setPointerCapture(pointerId);
      } catch {
        // Pointer capture is optional; document listeners still handle the drag.
      }
      onDragStart?.({
        clientX: moveEvent.clientX,
        clientY: moveEvent.clientY,
      });
      dragStateRef.current = {
        taskId: task.id,
        sourceDateKey,
        sourceTimeMinutes,
        pointerId,
        captureTarget: taskButton,
      };
      dragSurface.classList.add(CALENDAR_TASK_DRAGGING_CLASS);
      document.body.style.cursor = CALENDAR_TASK_DRAG_CURSOR;
      document.body.style.userSelect = "none";
      const slot = publishDropTargetSlot(
        resolveSlotFromDragPoint(moveEvent.clientX, moveEvent.clientY),
      );
      onDragMove?.(
        { clientX: moveEvent.clientX, clientY: moveEvent.clientY },
        slot,
      );
      document.addEventListener("pointermove", onActivePointerMove);
      document.addEventListener("pointerup", onActivePointerUp);
      document.addEventListener("pointercancel", onActivePointerUp);
    }
  }

  function onActivePointerMove(moveEvent: PointerEvent) {
    if (moveEvent.pointerId !== pointerId) return;
    const slot = publishDropTargetSlot(
      resolveSlotFromDragPoint(moveEvent.clientX, moveEvent.clientY),
    );
    onDragMove?.(
      { clientX: moveEvent.clientX, clientY: moveEvent.clientY },
      slot,
    );
  }

  function onActivePointerUp(upEvent: PointerEvent) {
    if (upEvent.pointerId !== pointerId) return;
    document.removeEventListener("pointermove", onActivePointerMove);
    document.removeEventListener("pointerup", onActivePointerUp);
    document.removeEventListener("pointercancel", onActivePointerUp);
    finishDrag(upEvent);
  }

  function onPointerUp(upEvent: PointerEvent) {
    if (upEvent.pointerId !== pointerId) return;
    if (taskButton.hasPointerCapture(pointerId)) {
      try {
        taskButton.releasePointerCapture(pointerId);
      } catch {
        // Ignore if the element was already released or disconnected.
      }
    }
    const wasTap = !dragStarted;
    clearPendingListeners();
    if (wasTap) {
      if (onTaskTap) {
        if (suppressTaskClickRef.current) {
          suppressTaskClickRef.current = false;
        } else {
          onTaskTap(taskButton);
        }
      } else if (suppressTaskClickRef.current) {
        suppressTaskClickRef.current = false;
      }
    }
  }

  document.addEventListener("pointermove", onPointerMove);
  document.addEventListener("pointerup", onPointerUp);
  document.addEventListener("pointercancel", onPointerUp);
}

export function calendarTaskDragClassName(
  draggable: boolean,
  selected: boolean,
) {
  return `${draggable ? "cursor-move touch-none" : ""} ${calendarTaskItemClassName(selected)}`;
}
