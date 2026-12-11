"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, Fragment } from "react";
import { CalendarAllDayTaskImageThumbs } from "./calendar-task-image-thumbs";
import { CalendarTaskTitle } from "./calendar-task-title";
import { CalendarCurrentTimeLine } from "./calendar-current-time-line";
import type { CalendarStartTaskOptions } from "@/lib/calendar-start-task";
import { CalendarPeriodNavigation } from "./calendar-period-navigation";
import { formatDayMonthYear } from "./calendar-mini-month";
import { type CalendarTaskEditorCallbacks } from "./calendar-task-modal";
import { openCalendarTaskEditorFromClick } from "@/lib/calendar-task-editor-context";
import type { CalendarTaskModalAnchorRect } from "@/lib/calendar-task-modal-position";
import type { TaskListItem, TodoList } from "./todo-app";
import type { TaskDueTime } from "@/lib/task-due-time";
import { normalizeDueTimeMinutes } from "@/lib/task-due-time";
import {
  buildTimedTasksByDateForRange,
  getCalendarTaskKey,
} from "@/lib/calendar-recurring-tasks";
import {
  CalendarTimedTaskBlock,
  CalendarTaskCompletionCheckbox,
  CalendarTaskDropPreview,
  CalendarTaskDragSourcePlaceholder,
  getCalendarTaskDragPreviewTop,
  getTaskTiming,
  getTaskTimingForCalendarOverlapLayout,
  type CalendarTaskResizePreview,
} from "./calendar-timed-task-block";
import {
  CalendarTaskHoverButton,
  useCalendarTaskDragPreview,
  useHideCalendarTaskHoverPreview,
} from "./calendar-task-hover-preview";
import {
  CALENDAR_HOUR_END,
  CALENDAR_HOUR_START,
  CALENDAR_TIME_SLOT_MINUTES,
  getCalendarTimedGridHeightPx,
  getCalendarTimedGridScrollTop,
  getCalendarTaskPreviewHeight,
  getCalendarTimedTaskBlockHeight,
  getCalendarTimedTaskBlockMinHeightPx,
  getConsecutiveTimedTaskHeightAdjustments,
  getMinutesFromCalendarGridY,
  bindCalendarTimedGridCreateGesture,
  CALENDAR_NEW_TASK_PREVIEW_CLASS,
  getCalendarTimedGridCreateDragPreviewLayout,
  getTopForCalendarMinutes,
  isCalendarSlotWithinTimedGrid,
  type CalendarDropSlot,
} from "@/lib/calendar-time-grid";
import { buildCalendarTimedTaskOverlapLayout } from "@/lib/calendar-timed-task-overlap-layout";
import { useRecordCalendarTaskMove } from "./calendar-task-move-undo";
import {
  useCalendarRecurringScheduleChange,
  useCalendarRecurringSchedulePromptOpen,
} from "./calendar-recurring-schedule-change-context";
import {
  parseCalendarDateNavigationAnchor,
  useApplyCalendarDateNavigationRestore,
  useRecordCalendarDateNavigation,
  useSyncCalendarDateNavigationAnchor,
} from "./calendar-date-navigation-undo";
import type { CalendarDateNavigationSnapshot } from "@/lib/calendar-date-navigation-undo";
import { useCloseTaskModalWhenCalendarAnchorChanges } from "@/lib/calendar-close-task-modal-on-nav";
import {
  bindCalendarTaskDrag,
  getActiveCalendarDropSlot,
  CALENDAR_ALL_DAY_TO_TIMED_DEFAULT_DURATION_MINUTES,
  getCalendarTaskDisplayDateKey,
  getCalendarTaskDragPreviewDuration,
  isCalendarTaskAtDragSource,
  isCalendarTaskDragOccurrence,
  shouldHideCalendarAllDayTaskDuringInternalDrag,
  shouldShowCalendarAllDayExternalDropPreview,
  shouldShowCalendarAllDayInternalDropPreview,
  shouldShowCalendarAllDaySourcePlaceholderDuringInternalDrag,
  shouldShowCalendarInternalDragSlotMarker,
  useCalendarTaskDropRevealMask,
  useCalendarTaskPostDropHoverFont,
  type CalendarTaskDragState,
} from "@/lib/calendar-task-drag";
import { CalendarAllDayTaskPreview } from "./calendar-all-day-task-preview";
import {
  calendarAllDayCellClassName,
  CALENDAR_ALL_DAY_CELL_CONTENT_CLASS,
  calendarAllDayLabelCellClassName,
  calendarAllDayTaskClassName,
  getCalendarTaskItemStyle,
  getCalendarTaskPastStyleOptions,
  isCalendarTaskPastForDisplay,
  CALENDAR_DAY_GRID_CENTERED_CLASS,
  CALENDAR_VIEW_SURFACE_CLASS,
  CALENDAR_VIEW_WRAPPER_CLASS,
  calendarAllDayCellHasOverflowingTasks,
  getCalendarAllDayCellSlotCount,
  getCalendarAllDayRowHeightPx,
  getCalendarTimedGridContentHeightPx,
  getCalendarShellClassName,
  formatCalendarHourLabel,
  calendarHourLabelCellClassName,
  calendarHourLabelClassName,
  shouldShowCalendarHourLabel,
  getCalendarSingleDayGridTemplateColumns,
  CALENDAR_TIMED_GRID_SCROLL_CLASS,
} from "@/lib/calendar-layout";
import { useCalendarTaskDefaultColor } from "@/lib/calendar-task-default-color-settings";
import { useTimeFormatPreference } from "@/lib/time-format-settings";
import type { CalendarSidebarSyncProps } from "./calendar-view-sidebar-layout";
import {
  calendarNowLineIntersectsAnyBlock,
  getCalendarTimedBlockBounds,
} from "@/lib/calendar-now-line-overlap";
import {
  readStoredCalendarTimedGridScrollTop,
  useCalendarTimedGridScrollSession,
} from "@/lib/use-calendar-timed-grid-scroll-session";
import { useCalendarViewportHourHeight } from "@/lib/use-calendar-viewport-hour-height";

const HOUR_START = CALENDAR_HOUR_START;
const HOUR_END = CALENDAR_HOUR_END;
const DAY_VIEW_VISIBLE_HOUR_COUNT = HOUR_END - HOUR_START + 1;
const GRID_TOP_OFFSET_PX = 0;

export type CalendarDayNavigation = {
  goToToday: () => void;
  goToPreviousDay: () => void;
  goToNextDay: () => void;
};

type CalendarDayViewProps = {
  tasks: TaskListItem[];
  lists: TodoList[];
  completingTaskIds?: Set<string>;
  checkAnimatingTaskIds?: Set<string>;
  selectedTaskId: string | null;
  onSelectTask: (taskId: string) => void;
  onOpenTaskEditor?: import("@/lib/calendar-task-editor-context").OpenCalendarTaskEditorFn;
  onCloseTaskEditor?: () => void;
  onToggleTask?: (taskId: string) => void;
  onRequestCalendarTaskComplete?: import("@/lib/calendar-recurring-occurrence-action").CalendarRecurringOccurrenceActionRequest;
  onSetTaskDueDate?: (taskId: string, dateValue: string | null) => void;
  onSetTaskDueTime?: (taskId: string, dueTime: TaskDueTime) => void;
  onSetTaskDueDateAndTime?: (
    taskId: string,
    dateValue: string | null,
    dueTime: TaskDueTime,
  ) => void;
  onRecurringScheduleChange?: (
    request: import("@/lib/calendar-recurring-schedule-change").CalendarRecurringScheduleChangeRequest,
  ) => boolean;
} & CalendarTaskEditorCallbacks & {
  onStartCalendarTask?: (
    options: CalendarStartTaskOptions,
  ) => void | Promise<void>;
  defaultListId?: string | null;
  externalDropTargetDateKey?: string | null;
  externalDropTargetTimeMinutes?: number | null;
  externalDraggingTaskId?: string | null;
  externalDraggingTaskName?: string | null;
  onPeriodLabelChange?: (label: string) => void;
  embeddedInCalendarModal?: boolean;
} & CalendarSidebarSyncProps;

function formatWeekdayLong(date: Date) {
  return new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(date);
}

function startOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(12, 0, 0, 0);
  return next;
}

function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function fromDateKey(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : startOfDay(date);
}

export function CalendarDayView({
  tasks,
  lists,
  completingTaskIds,
  checkAnimatingTaskIds,
  selectedTaskId,
  onSelectTask,
  onOpenTaskEditor,
  onCloseTaskEditor,
  onToggleTask,
  onRequestCalendarTaskComplete,
  onSetTaskDueDateAndTime,
  onSetTaskDueDate,
  onSetTaskDueTime,
  onRecurringScheduleChange,
  onDetailsSaved,
  onTaskHasDetailsKnown,
  onTaskRenamed,
  onDueDateUpdated,
  onRecurrenceUpdated,
  onSaveTaskRecurrence,
  onStartCalendarTask,
  defaultListId = null,
  externalDropTargetDateKey = null,
  externalDropTargetTimeMinutes = null,
  externalDraggingTaskId = null,
  externalDraggingTaskName = null,
  onPeriodLabelChange,
  embeddedInCalendarModal = false,
  sidebarFocusDate,
  sidebarJumpRequestId,
  onSidebarFocusDateChange,
  dateNavigationRestoreRequestId,
  dateNavigationRestoreSnapshot,
}: CalendarDayViewProps) {
  const [today, setToday] = useState<Date | null>(null);
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const lastSidebarJumpRequestIdRef = useRef(0);
  const lastSyncedSidebarDateKeyRef = useRef<string | null>(null);
  function closeTaskModal() {
    onCloseTaskEditor?.();
  }
  const hideTaskHoverPreview = useHideCalendarTaskHoverPreview();
  const openTaskEditor = onOpenTaskEditor ?? onSelectTask;
  const { defaultColor: calendarTaskDefaultColor } =
    useCalendarTaskDefaultColor();
  const { timeFormatPreference } = useTimeFormatPreference();
  const [dropTargetSlot, setDropTargetSlot] = useState<CalendarDropSlot | null>(
    null,
  );
  const [draggingTaskPreview, setDraggingTaskPreview] = useState<{
    taskId: string;
    sourceDateKey: string;
    sourceTimeMinutes: number | null;
  } | null>(null);
  const [resizePreview, setResizePreview] =
    useState<CalendarTaskResizePreview | null>(null);
  const [resizingTaskId, setResizingTaskId] = useState<string | null>(null);
  const [newTaskDragRange, setNewTaskDragRange] = useState<{
    startMinutes: number;
    endMinutes: number;
  } | null>(null);
  const { markTaskJustDropped } = useCalendarTaskDropRevealMask();
  const {
    postDropHoverFontTaskId,
    markPostDropHoverFont,
    clearPostDropHoverFont,
  } = useCalendarTaskPostDropHoverFont();
  const dragStateRef = useRef<CalendarTaskDragState | null>(null);
  const resizingTaskIdRef = useRef<string | null>(null);
  const suppressTaskClickRef = useRef(false);
  const timeGridRef = useRef<HTMLDivElement>(null);
  const timeScrollRef = useRef<HTMLDivElement>(null);
  const hourColumnRef = useRef<HTMLDivElement>(null);
  const lastScrollToNowDayKeyRef = useRef<string | null>(null);
  const {
    startDragPreview,
    updateDragPreview,
    endDragPreview,
  } = useCalendarTaskDragPreview();
  const recordCalendarTaskMove = useRecordCalendarTaskMove();
  const recordCalendarDateNavigation = useRecordCalendarDateNavigation();
  const recurringScheduleChangeFromContext =
    useCalendarRecurringScheduleChange();
  const recurringSchedulePromptOpen = useCalendarRecurringSchedulePromptOpen();
  const wasSchedulePromptOpenRef = useRef(false);
  useEffect(() => {
    if (wasSchedulePromptOpenRef.current && !recurringSchedulePromptOpen) {
      setResizePreview(null);
    }
    wasSchedulePromptOpenRef.current = Boolean(recurringSchedulePromptOpen);
  }, [recurringSchedulePromptOpen]);
  const resolveRecurringScheduleChange =
    onRecurringScheduleChange ??
    recurringScheduleChangeFromContext ??
    undefined;
  const canDragTasks = Boolean(onSetTaskDueDate || onSetTaskDueTime);

  useSyncCalendarDateNavigationAnchor(selectedDay);

  const applyDateNavigationRestore = useCallback(
    (snapshot: CalendarDateNavigationSnapshot) => {
      const anchor = parseCalendarDateNavigationAnchor(snapshot);
      if (anchor) {
        setSelectedDay(anchor);
        lastSyncedSidebarDateKeyRef.current = snapshot.focusDateKey;
      }
    },
    [],
  );

  useApplyCalendarDateNavigationRestore(
    dateNavigationRestoreSnapshot,
    dateNavigationRestoreRequestId,
    applyDateNavigationRestore,
  );
  const isTimedGridReady = Boolean(selectedDay && today && now);
  const isSelectedToday = Boolean(
    selectedDay && today && isSameDay(selectedDay, today),
  );
  useCalendarTimedGridScrollSession(timeScrollRef, "day", isTimedGridReady, {
    restoreScroll: !isSelectedToday,
  });
  const { hourHeightPx, isHourHeightMeasured } = useCalendarViewportHourHeight(
    timeScrollRef,
    hourColumnRef,
    isTimedGridReady,
    draggingTaskPreview !== null ||
      resizingTaskId !== null ||
      resizePreview !== null,
    DAY_VIEW_VISIBLE_HOUR_COUNT,
    "day",
  );

  useEffect(() => {
    const current = startOfDay(new Date());
    const initialDay =
      sidebarFocusDate !== undefined
        ? startOfDay(sidebarFocusDate)
        : current;
    setToday(current);
    setSelectedDay(initialDay);
    lastSyncedSidebarDateKeyRef.current = toDateKey(initialDay);
    setNow(new Date());
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const hours = useMemo(
    () =>
      Array.from(
        { length: HOUR_END - HOUR_START + 1 },
        (_, index) => HOUR_START + index,
      ),
    [],
  );

  const dayTasks = useMemo(() => {
    if (!selectedDay) return { allDay: [], timed: [] };

    const key = toDateKey(selectedDay);
    const map = buildTimedTasksByDateForRange(tasks, {
      start: selectedDay,
      end: selectedDay,
    });

    return map.get(key) ?? { allDay: [], timed: [] };
  }, [tasks, selectedDay]);

  const currentTimeTop =
    now === null
      ? null
      : (now.getHours() + now.getMinutes() / 60 - HOUR_START) * hourHeightPx;

  const goToPreviousDay = useCallback(() => {
    recordCalendarDateNavigation?.();
    setSelectedDay((current) => {
      if (!current) return current;
      return startOfDay(
        new Date(
          current.getFullYear(),
          current.getMonth(),
          current.getDate() - 1,
        ),
      );
    });
  }, [recordCalendarDateNavigation]);

  const goToNextDay = useCallback(() => {
    recordCalendarDateNavigation?.();
    setSelectedDay((current) => {
      if (!current) return current;
      return startOfDay(
        new Date(
          current.getFullYear(),
          current.getMonth(),
          current.getDate() + 1,
        ),
      );
    });
  }, [recordCalendarDateNavigation]);

  const goToToday = useCallback(() => {
    recordCalendarDateNavigation?.();
    setSelectedDay(startOfDay(new Date()));
  }, [recordCalendarDateNavigation]);

  useEffect(() => {
    if (!selectedDay) return;
    onPeriodLabelChange?.(formatDayMonthYear(selectedDay));
  }, [onPeriodLabelChange, selectedDay]);

  useEffect(() => {
    if (!selectedDay || !onSidebarFocusDateChange) return;

    const dateKey = toDateKey(selectedDay);
    if (lastSyncedSidebarDateKeyRef.current === dateKey) return;

    lastSyncedSidebarDateKeyRef.current = dateKey;
    onSidebarFocusDateChange(selectedDay);
  }, [onSidebarFocusDateChange, selectedDay]);

  useEffect(() => {
    if (
      sidebarJumpRequestId === undefined ||
      sidebarFocusDate === undefined ||
      sidebarJumpRequestId === lastSidebarJumpRequestIdRef.current
    ) {
      return;
    }

    lastSidebarJumpRequestIdRef.current = sidebarJumpRequestId;
    setSelectedDay(startOfDay(sidebarFocusDate));
  }, [sidebarFocusDate, sidebarJumpRequestId]);

  useCloseTaskModalWhenCalendarAnchorChanges(selectedDay, closeTaskModal);

  function handleAllDayClick(_event: React.MouseEvent<HTMLElement>) {
    if (!selectedDay) return;

    closeTaskModal();

    if (!onStartCalendarTask || lists.length === 0) return;

    void onStartCalendarTask({ date: selectedDay, dueTimeMinutes: null });
  }

  const canCreateTimedTask = Boolean(onStartCalendarTask && lists.length > 0);

  function commitTimedGridNewTask(
    dueTimeMinutes: number,
    dueDurationMinutes: number | null,
    anchorRect: CalendarTaskModalAnchorRect | null,
  ) {
    if (!selectedDay) return;

    setNewTaskDragRange(null);

    if (!onStartCalendarTask || lists.length === 0) {
      return;
    }

    void onStartCalendarTask({
      date: selectedDay,
      dueTimeMinutes,
      dueDurationMinutes,
      anchorRect,
    });
  }

  function handleTimeGridPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (!selectedDay) return;

    if (
      !canCreateTimedTask ||
      recurringSchedulePromptOpen ||
      draggingTaskPreview !== null ||
      resizingTaskId !== null ||
      resizePreview !== null
    ) {
      return;
    }

    bindCalendarTimedGridCreateGesture(event, {
      hourCount: hours.length,
      suppressTaskClickRef,
      isBlocked: () => Boolean(recurringSchedulePromptOpen),
      onRangeChange: setNewTaskDragRange,
      onCommit: ({ dueTimeMinutes, dueDurationMinutes, anchorRect }) => {
        commitTimedGridNewTask(dueTimeMinutes, dueDurationMinutes, anchorRect);
      },
    });
  }

  function handleCalendarTaskClick(
    event: React.MouseEvent<HTMLElement>,
    task: TaskListItem,
    day?: Date,
  ) {
    const resolvedDay = day ?? selectedDay;
    if (!resolvedDay) return;

    openCalendarTaskEditorFromClick(event, task, resolvedDay, toDateKey, {
      suppressTaskClickRef,
      openTaskEditor,
      hideHoverPreview: hideTaskHoverPreview,
    });
  }

  function handleSetDropTargetSlot(slot: CalendarDropSlot | null) {
    setDropTargetSlot(slot);
    if (!slot) {
      setDraggingTaskPreview(null);
    }
  }

  function handleCalendarTaskPointerDown(
    event: React.PointerEvent<HTMLButtonElement>,
    task: TaskListItem,
    day: Date,
  ) {
    event.stopPropagation();
    bindCalendarTaskDrag(event, {
      task,
      sourceDateKey: toDateKey(day),
      hourStart: HOUR_START,
      hourHeightPx: hourHeightPx,
      onSetTaskDueDate,
      onSetTaskDueTime,
      onSetTaskDueDateAndTime,
      onRecurringScheduleChange: resolveRecurringScheduleChange,
      dragStateRef,
      suppressTaskClickRef,
      setDropTargetSlot: handleSetDropTargetSlot,
      onDragStart: (point) => {
        setDraggingTaskPreview({
          taskId: task.id,
          sourceDateKey: toDateKey(day),
          sourceTimeMinutes: normalizeDueTimeMinutes(task.dueTimeMinutes),
        });
        startDragPreview?.(task, point.clientX, point.clientY);
      },
      onDragMove: (point, slot) => {
        updateDragPreview?.(point.clientX, point.clientY, slot);
      },
      onDragEnd: (didMove) => {
        endDragPreview?.();
        if (didMove) {
          closeTaskModal();
          markTaskJustDropped(task.id);
          markPostDropHoverFont(task.id);
        }
      },
      onTaskTap: (target) => {
        handleCalendarTaskClick(
          {
            stopPropagation: () => {},
            currentTarget: target,
          } as React.MouseEvent<HTMLElement>,
          task,
          day,
        );
      },
      onCalendarTaskMoved: recordCalendarTaskMove ?? undefined,
    });
  }

  const firstTimedTaskTopPx = useMemo(() => {
    if (!selectedDay || dayTasks.timed.length === 0) return null;

    const timing = getTaskTiming(dayTasks.timed[0], null);
    return getTopForCalendarMinutes(
      timing.dueTimeMinutes,
      HOUR_START,
      hourHeightPx,
      GRID_TOP_OFFSET_PX,
    );
  }, [dayTasks.timed, hourHeightPx, selectedDay]);

  useLayoutEffect(() => {
    const scrollEl = timeScrollRef.current;
    if (!scrollEl || !isTimedGridReady || !selectedDay || !today) return;

    const viewingToday = isSameDay(selectedDay, today);
    const selectedDayKey = toDateKey(selectedDay);

    if (viewingToday) {
      if (lastScrollToNowDayKeyRef.current === selectedDayKey) {
        return;
      }
    } else {
      lastScrollToNowDayKeyRef.current = null;
      if (readStoredCalendarTimedGridScrollTop("day") !== null) {
        return;
      }
    }

    const scrollNow = new Date();
    const currentTimeTop =
      (scrollNow.getHours() + scrollNow.getMinutes() / 60 - HOUR_START) *
      hourHeightPx;
    const gridHeightPx = getCalendarTimedGridHeightPx(
      hours.length,
      hourHeightPx,
      GRID_TOP_OFFSET_PX,
    );

    function applyScrollTop() {
      if (!scrollEl) return;

      if (scrollEl.clientHeight <= 0) {
        window.requestAnimationFrame(applyScrollTop);
        return;
      }

      const targetScrollTop = getCalendarTimedGridScrollTop({
        scrollContainerHeightPx: scrollEl.clientHeight,
        gridHeightPx,
        firstTaskTopPx: viewingToday ? null : firstTimedTaskTopPx,
        currentTimeTopPx: currentTimeTop,
        preferCurrentTime: viewingToday,
      });
      const maxScrollTop = Math.max(
        0,
        scrollEl.scrollHeight - scrollEl.clientHeight,
      );

      scrollEl.scrollTop = Math.min(targetScrollTop, maxScrollTop);
      if (viewingToday) {
        lastScrollToNowDayKeyRef.current = selectedDayKey;
      }
    }

    applyScrollTop();
  }, [
    firstTimedTaskTopPx,
    hourHeightPx,
    hours.length,
    isTimedGridReady,
    selectedDay,
    today,
  ]);

  const dimNowLineOverTasks = useMemo(() => {
    if (currentTimeTop === null) return false;

    const blocks = dayTasks.timed
      .filter((task) => {
        if (
          draggingTaskPreview?.taskId === task.id &&
          draggingTaskPreview !== null &&
          isCalendarTaskAtDragSource(task, draggingTaskPreview)
        ) {
          return false;
        }
        return true;
      })
      .map((task) => {
        const timing = getTaskTiming(task, resizePreview);
        return getCalendarTimedBlockBounds(
          timing.dueTimeMinutes,
          timing.dueDurationMinutes,
          HOUR_START,
          hourHeightPx,
          GRID_TOP_OFFSET_PX,
        );
      });

    return calendarNowLineIntersectsAnyBlock(currentTimeTop, blocks);
  }, [currentTimeTop, dayTasks.timed, draggingTaskPreview, hourHeightPx, resizePreview]);

  if (!selectedDay || !today || !now) {
    return (
      <div className="flex min-h-0 flex-1 p-4">
        <div className="min-h-0 flex-1 animate-pulse rounded-lg bg-zinc-50 dark:bg-zinc-900/40" />
      </div>
    );
  }

  const dateKey = toDateKey(selectedDay);
  const isToday = isSameDay(selectedDay, today);
  const externalDraggingTask =
    externalDraggingTaskId === null
      ? null
      : tasks.find((task) => task.id === externalDraggingTaskId) ?? null;
  const draggingTask =
    draggingTaskPreview === null
      ? null
      : tasks.find((task) => task.id === draggingTaskPreview.taskId) ?? null;
  const dragPreviewDuration =
    draggingTask && draggingTaskPreview
      ? getCalendarTaskDragPreviewDuration(
          draggingTask,
          draggingTaskPreview.sourceTimeMinutes,
        )
      : null;
  const internalDragStillAtSource = shouldShowCalendarInternalDragSlotMarker(
    draggingTask,
    draggingTaskPreview,
  );
  const activeDropSlot = getActiveCalendarDropSlot(
    dropTargetSlot,
    externalDropTargetDateKey,
    externalDropTargetTimeMinutes,
  );
  const showAllDayInternalDropPreview =
    shouldShowCalendarAllDayInternalDropPreview(
      activeDropSlot,
      dateKey,
      draggingTask,
      draggingTaskPreview,
    );
  const showAllDayExternalDropPreview = shouldShowCalendarAllDayExternalDropPreview(
    activeDropSlot,
    dateKey,
    externalDraggingTaskId,
    draggingTaskPreview,
  );
  const isTimedDropTarget =
    activeDropSlot?.dateKey === dateKey &&
    isCalendarSlotWithinTimedGrid(
      activeDropSlot.dueTimeMinutes,
      HOUR_START,
      hourHeightPx,
      hours.length,
      GRID_TOP_OFFSET_PX,
    );
  const externalDropSlotMinutes = isTimedDropTarget
    ? (activeDropSlot?.dueTimeMinutes ?? null)
    : null;
  const selectedSlotMinutes = externalDropSlotMinutes;
  const selectedSlotTop =
    selectedSlotMinutes === null
      ? null
      : getTopForCalendarMinutes(
          selectedSlotMinutes,
          HOUR_START,
          hourHeightPx,
          GRID_TOP_OFFSET_PX,
        );
  const showDragSlotMarker =
    resizingTaskId === null &&
    resizePreview === null &&
    isTimedDropTarget &&
    externalDropSlotMinutes !== null &&
    internalDragStillAtSource;
  const showSelectedSlotMarker =
    resizingTaskId === null &&
    selectedSlotTop !== null &&
    selectedSlotTop >= GRID_TOP_OFFSET_PX &&
    selectedSlotTop <= GRID_TOP_OFFSET_PX + hours.length * hourHeightPx &&
    showDragSlotMarker;
  const showNowLine =
    isToday &&
    currentTimeTop !== null &&
    currentTimeTop >= 0 &&
    currentTimeTop <= hours.length * hourHeightPx;

  const timedGridMinMinutes = getMinutesFromCalendarGridY(
    GRID_TOP_OFFSET_PX,
    HOUR_START,
    hourHeightPx,
    CALENDAR_TIME_SLOT_MINUTES,
    GRID_TOP_OFFSET_PX,
  );
  const timedGridMaxMinutes = getMinutesFromCalendarGridY(
    GRID_TOP_OFFSET_PX + hours.length * hourHeightPx,
    HOUR_START,
    hourHeightPx,
    CALENDAR_TIME_SLOT_MINUTES,
    GRID_TOP_OFFSET_PX,
  );
  const allDayStackCount = dayTasks.allDay.length;
  const timedGridHeightPx = getCalendarTimedGridContentHeightPx(
    hourHeightPx,
    hours.length,
  );
  const allDayRowHeightPx = getCalendarAllDayRowHeightPx(allDayStackCount, {
    timedGridHeightPx,
  });
  const allDaySlotCount = getCalendarAllDayCellSlotCount(allDayStackCount, {
    internalDropPreview: showAllDayInternalDropPreview,
    externalDropPreview: showAllDayExternalDropPreview,
  });
  const allDayCellOverflow = calendarAllDayCellHasOverflowingTasks(
    allDaySlotCount,
    allDayRowHeightPx,
  );

  return (
    <div
      className={CALENDAR_VIEW_WRAPPER_CLASS}
      data-calendar-grid-view="day"
      style={{
        ["--calendar-all-day-row-height" as string]: `${allDayRowHeightPx}px`,
      }}
    >
      <div className={getCalendarShellClassName()}>
        <div className={CALENDAR_VIEW_SURFACE_CLASS}>
          <div
            className={`relative z-20 flex shrink-0 items-center justify-start overflow-visible pt-1 pb-2 ${CALENDAR_DAY_GRID_CENTERED_CLASS} ${
              embeddedInCalendarModal ? "pl-1 pr-3" : "px-3"
            }`}
          >
            <CalendarPeriodNavigation
              centerLabel={formatWeekdayLong(selectedDay)}
              isViewingToday={isToday}
              todayDate={today}
              onToday={goToToday}
              onPrevious={goToPreviousDay}
              onNext={goToNextDay}
              previousLabel="Previous day"
              nextLabel="Next day"
            />
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div
            className={`${CALENDAR_DAY_GRID_CENTERED_CLASS} flex min-h-0 flex-1 flex-col overflow-hidden`}
          >
        <div
          className="grid w-full shrink-0"
          style={{ gridTemplateColumns: getCalendarSingleDayGridTemplateColumns() }}
        >
          <div
            className={calendarAllDayLabelCellClassName(
              "shrink-0 bg-white dark:bg-zinc-950 pr-0",
            )}
            style={{ height: allDayRowHeightPx }}
          >
            All day
          </div>
          <div
            data-calendar-day={dateKey}
            data-calendar-all-day="true"
            data-calendar-all-day-overflow={
              allDayCellOverflow ? "true" : undefined
            }
            onClick={handleAllDayClick}
            className={calendarAllDayCellClassName(
              "shrink-0 border-b border-zinc-200 bg-white transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:bg-zinc-900/60",
            )}
            style={{ height: allDayRowHeightPx }}
          >
            <div className={CALENDAR_ALL_DAY_CELL_CONTENT_CLASS}>
            {dayTasks.allDay.map((task) => {
              const hideDuringDrag = shouldHideCalendarAllDayTaskDuringInternalDrag(
                task,
                dateKey,
                draggingTaskPreview,
                activeDropSlot,
              );
              const showSourcePlaceholder =
                shouldShowCalendarAllDaySourcePlaceholderDuringInternalDrag(
                  task,
                  dateKey,
                  draggingTaskPreview,
                  activeDropSlot,
                );

              if (hideDuringDrag && showSourcePlaceholder) {
                return (
                  <CalendarAllDayTaskPreview
                    key={getCalendarTaskKey(task)}
                    variant="source"
                    taskName={task.name}
                    priority={task.priority}
                    calendarColor={task.calendarColor}
                    recurrenceRule={task.recurrenceRule}
                  />
                );
              }

              if (hideDuringDrag) {
                return null;
              }

              return (
                <CalendarTaskHoverButton
                  key={getCalendarTaskKey(task)}
                  task={task}
                  onClick={(event) => {
                    event.stopPropagation();
                    handleCalendarTaskClick(event, task, selectedDay);
                  }}
                  onPointerDown={(event) => {
                    handleCalendarTaskPointerDown(event, task, selectedDay);
                  }}
                  className={`${calendarAllDayTaskClassName(
                    task.id === selectedTaskId,
                    canDragTasks,
                    task.recurrenceRule,
                    now !== null &&
                      isCalendarTaskPastForDisplay(selectedDay, now, task),
                  )} calendar-task-row--single-line gap-1 overflow-hidden`}
                  style={{
                    ...getCalendarTaskItemStyle(
                      task.priority,
                      task.calendarColor,
                      calendarTaskDefaultColor,
                      getCalendarTaskPastStyleOptions(
                        task,
                        now !== null &&
                          isCalendarTaskPastForDisplay(selectedDay, now, task),
                      ),
                    ),
                  }}
                >
                  <CalendarTaskTitle
                    name={task.name}
                    recurrenceRule={task.recurrenceRule}
                    priority={task.priority}
                  />
                  <CalendarAllDayTaskImageThumbs imageSrcs={task.imageSrcs} />
                  <CalendarTaskCompletionCheckbox
                    task={task}
                    onToggleTask={onToggleTask}
                    onRequestCalendarTaskComplete={
                      onRequestCalendarTaskComplete
                    }
                    occurrenceDateKey={
                      getCalendarTaskDisplayDateKey(task) ?? dateKey
                    }
                    isCompleting={completingTaskIds?.has(task.id)}
                    isCheckAnimating={checkAnimatingTaskIds?.has(task.id)}
                    className="calendar-task-checkbox"
                  />
                </CalendarTaskHoverButton>
              );
            })}
            {showAllDayInternalDropPreview && draggingTask ? (
              <CalendarAllDayTaskPreview
                taskName={draggingTask.name}
                priority={draggingTask.priority}
                calendarColor={draggingTask.calendarColor}
                recurrenceRule={draggingTask.recurrenceRule}
              />
            ) : null}
            {showAllDayExternalDropPreview && externalDraggingTaskName ? (
              <CalendarAllDayTaskPreview
                taskName={externalDraggingTaskName}
                priority={externalDraggingTask?.priority}
                calendarColor={externalDraggingTask?.calendarColor}
                recurrenceRule={externalDraggingTask?.recurrenceRule}
              />
            ) : null}
            </div>
          </div>
        </div>

        <div ref={timeScrollRef} className={CALENDAR_TIMED_GRID_SCROLL_CLASS}>

          <div
            className="relative grid w-full min-w-[420px]"
            style={{ gridTemplateColumns: getCalendarSingleDayGridTemplateColumns() }}
          >
            <div ref={hourColumnRef} className="relative">
              {hours.map((hour) => (
                <div
                  key={hour}
                  className={calendarHourLabelCellClassName()}
                  style={{ height: hourHeightPx }}
                >
                  {shouldShowCalendarHourLabel(hour) ? (
                    <div className={calendarHourLabelClassName()}>
                      {formatCalendarHourLabel(hour, timeFormatPreference)}
                    </div>
                  ) : null}
                </div>
              ))}

            </div>

            <div
              ref={timeGridRef}
              data-calendar-day={dateKey}
              data-calendar-time-grid="true"
              data-calendar-hour-metrics-ready={
                isHourHeightMeasured ? "true" : undefined
              }
              data-hour-start={HOUR_START}
              data-hour-height={hourHeightPx}
              data-grid-top-offset={GRID_TOP_OFFSET_PX}
              className="relative"
              onPointerDown={handleTimeGridPointerDown}
            >
              {hours.map((hour) => (
                <div
                  key={hour}
                  className="border-b border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900/40"
                  style={{ height: hourHeightPx }}
                />
              ))}

              {canCreateTimedTask && newTaskDragRange ? (
                <div
                  aria-hidden="true"
                  className={CALENDAR_NEW_TASK_PREVIEW_CLASS}
                  style={getCalendarTimedGridCreateDragPreviewLayout({
                    startMinutes: newTaskDragRange.startMinutes,
                    endMinutes: newTaskDragRange.endMinutes,
                    hourStart: HOUR_START,
                    hourHeightPx,
                    gridTopOffsetPx: GRID_TOP_OFFSET_PX,
                  })}
                />
              ) : null}

              {(() => {
                const consecutiveTimedTaskHeightAdjustments =
                  getConsecutiveTimedTaskHeightAdjustments(
                    dayTasks.timed.map((timedTask) => {
                      const timedTiming = getTaskTiming(
                        timedTask,
                        resizePreview,
                      );
                      return {
                        id: timedTask.id,
                        dueTimeMinutes: timedTiming.dueTimeMinutes,
                        dueDurationMinutes: timedTiming.dueDurationMinutes,
                      };
                    }),
                  );
                const timedTaskOverlapLayout =
                  buildCalendarTimedTaskOverlapLayout(
                    dayTasks.timed,
                    (timedTask) =>
                      getTaskTimingForCalendarOverlapLayout(
                        timedTask,
                        resizePreview,
                        draggingTaskPreview,
                      ),
                    getCalendarTaskKey,
                    "day",
                  );

                return dayTasks.timed.map((task) => {
                const timing = getTaskTiming(task, resizePreview);
                const consecutiveHeightAdjustment =
                  consecutiveTimedTaskHeightAdjustments.get(task.id) ?? 0;
                const baseTop = getTopForCalendarMinutes(
                  timing.dueTimeMinutes,
                  HOUR_START,
                  hourHeightPx,
                  GRID_TOP_OFFSET_PX,
                );
                const isDraggingTask = isCalendarTaskDragOccurrence(
                  task,
                  draggingTaskPreview,
                );
                const hideDraggedBlock =
                  shouldHideCalendarAllDayTaskDuringInternalDrag(
                    task,
                    dateKey,
                    draggingTaskPreview,
                    activeDropSlot,
                  );
                const height = getCalendarTimedTaskBlockHeight(
                  timing.dueDurationMinutes,
                  hourHeightPx,
                  consecutiveHeightAdjustment,
                  getCalendarTimedTaskBlockMinHeightPx(
                    timing.dueDurationMinutes,
                  ),
                );
                const sourcePlaceholderTop =
                  draggingTaskPreview?.sourceTimeMinutes == null
                    ? baseTop
                    : getTopForCalendarMinutes(
                        draggingTaskPreview.sourceTimeMinutes,
                        HOUR_START,
                        hourHeightPx,
                        GRID_TOP_OFFSET_PX,
                      );
                const sourcePlaceholderDuration =
                  draggingTaskPreview?.sourceTimeMinutes == null
                    ? timing.dueDurationMinutes
                    : getCalendarTaskDragPreviewDuration(
                        task,
                        draggingTaskPreview.sourceTimeMinutes,
                      );
                const sourcePlaceholder =
                  shouldShowCalendarAllDaySourcePlaceholderDuringInternalDrag(
                    task,
                    dateKey,
                    draggingTaskPreview,
                    activeDropSlot,
                  ) ? (
                  <CalendarTaskDragSourcePlaceholder
                    top={sourcePlaceholderTop}
                    height={getCalendarTimedTaskBlockHeight(
                      sourcePlaceholderDuration,
                      hourHeightPx,
                      consecutiveHeightAdjustment,
                      getCalendarTimedTaskBlockMinHeightPx(
                        sourcePlaceholderDuration,
                      ),
                    )}
                    taskName={task.name}
                    startMinutes={
                      draggingTaskPreview?.sourceTimeMinutes ??
                      timing.dueTimeMinutes
                    }
                    durationMinutes={sourcePlaceholderDuration}
                    priority={task.priority}
                    calendarColor={task.calendarColor}
                    completed={task.completed}
                    taskId={task.id}
                    isNote={task.isNote}
                    imageSrcs={task.imageSrcs}
                    showInlineDetailsPreview
                  />
                ) : null;

                if (hideDraggedBlock) {
                  return (
                    <Fragment key={getCalendarTaskKey(task)}>
                      {sourcePlaceholder}
                    </Fragment>
                  );
                }

                const top = getCalendarTaskDragPreviewTop({
                  baseTop,
                  isDraggingTask,
                  sourceTimeMinutes: timing.dueTimeMinutes,
                  dropDateKey: activeDropSlot?.dateKey,
                  dropTimeMinutes: activeDropSlot?.dueTimeMinutes,
                  dayDateKey: dateKey,
                  hourStart: HOUR_START,
                  hourHeightPx: hourHeightPx,
                  gridTopOffsetPx: GRID_TOP_OFFSET_PX,
                });

                if (
                  top < GRID_TOP_OFFSET_PX ||
                  top > GRID_TOP_OFFSET_PX + hours.length * hourHeightPx
                ) {
                  return null;
                }

                return (
                  <Fragment key={getCalendarTaskKey(task)}>
                    {sourcePlaceholder}
                    <CalendarTimedTaskBlock
                      task={task}
                      day={selectedDay}
                      top={top}
                      height={height}
                      isDragging={isDraggingTask}
                      startMinutes={timing.dueTimeMinutes}
                      durationMinutes={timing.dueDurationMinutes}
                      overlapLayout={
                        timedTaskOverlapLayout.get(getCalendarTaskKey(task))
                      }
                      hourStart={HOUR_START}
                      hourHeightPx={hourHeightPx}
                      selected={task.id === selectedTaskId}
                      canInteract={canDragTasks}
                      onTaskClick={(event, timedTask) =>
                        handleCalendarTaskClick(event, timedTask, selectedDay)
                      }
                      onSetTaskDueDate={onSetTaskDueDate}
                      onSetTaskDueTime={onSetTaskDueTime}
                      onSetTaskDueDateAndTime={onSetTaskDueDateAndTime}
                      onRecurringScheduleChange={resolveRecurringScheduleChange}
                      dragStateRef={dragStateRef}
                      suppressTaskClickRef={suppressTaskClickRef}
                      setDropTargetSlot={handleSetDropTargetSlot}
                      setResizePreview={setResizePreview}
                      resizingTaskIdRef={resizingTaskIdRef}
                      onResizeStart={setResizingTaskId}
                      onResizeEnd={() => setResizingTaskId(null)}
                      onToggleTask={onToggleTask}
                      onRequestCalendarTaskComplete={
                        onRequestCalendarTaskComplete
                      }
                      isCompleting={completingTaskIds?.has(task.id)}
                      isCheckAnimating={checkAnimatingTaskIds?.has(task.id)}
                      isPast={
                        now !== null &&
                        isCalendarTaskPastForDisplay(selectedDay, now, {
                          recurrenceRule: task.recurrenceRule,
                          dueTimeMinutes: timing.dueTimeMinutes,
                          dueDurationMinutes: timing.dueDurationMinutes,
                        })
                      }
                      onDropped={markTaskJustDropped}
                      keepHoverFont={postDropHoverFontTaskId === task.id}
                      onClearKeepHoverFont={() =>
                        clearPostDropHoverFont(task.id)
                      }
                      onDragComplete={(didMove, payload) => {
                        if (didMove && payload) {
                          closeTaskModal();
                          markPostDropHoverFont(payload.dragState.taskId);
                        }
                      }}
                      onDragStart={() => {
                        clearPostDropHoverFont(task.id);
                        setDraggingTaskPreview({
                          taskId: task.id,
                          sourceDateKey: dateKey,
                          sourceTimeMinutes: normalizeDueTimeMinutes(
                            task.dueTimeMinutes,
                          ),
                        });
                      }}
                      toDateKey={toDateKey}
                      showInlineDetailsPreview
                    />
                  </Fragment>
                );
              });
              })()}

              {showSelectedSlotMarker &&
              selectedSlotTop !== null &&
              selectedSlotMinutes !== null ? (
                <>
                  {showDragSlotMarker &&
                    draggingTask &&
                    dragPreviewDuration !== null ? (
                    <CalendarTaskDropPreview
                      top={selectedSlotTop}
                      height={getCalendarTaskPreviewHeight(
                        dragPreviewDuration,
                        hourHeightPx,
                      )}
                      taskName={draggingTask.name}
                      startMinutes={selectedSlotMinutes}
                      durationMinutes={dragPreviewDuration}
                      priority={draggingTask.priority}
                      calendarColor={draggingTask.calendarColor}
                      completed={draggingTask.completed}
                      taskId={draggingTask.id}
                      isNote={draggingTask.isNote}
                      imageSrcs={draggingTask.imageSrcs}
                      showInlineDetailsPreview
                    />
                  ) : showDragSlotMarker &&
                    externalDraggingTaskId &&
                    externalDraggingTaskName ? (
                    <CalendarTaskDropPreview
                      top={selectedSlotTop}
                      height={getCalendarTaskPreviewHeight(
                        CALENDAR_ALL_DAY_TO_TIMED_DEFAULT_DURATION_MINUTES,
                        hourHeightPx,
                      )}
                      taskName={externalDraggingTaskName}
                      startMinutes={selectedSlotMinutes}
                      durationMinutes={
                        CALENDAR_ALL_DAY_TO_TIMED_DEFAULT_DURATION_MINUTES
                      }
                      priority={externalDraggingTask?.priority ?? null}
                      calendarColor={externalDraggingTask?.calendarColor ?? null}
                      completed={externalDraggingTask?.completed ?? false}
                      taskId={externalDraggingTaskId}
                      isNote={externalDraggingTask?.isNote ?? false}
                      imageSrcs={externalDraggingTask?.imageSrcs ?? null}
                      showInlineDetailsPreview
                    />
                  ) : null}
                </>
              ) : null}

            </div>

            {showNowLine ? (
              <CalendarCurrentTimeLine
                now={now}
                top={currentTimeTop ?? 0}
                className="absolute inset-x-0 z-20"
                dimTaskColumn={dimNowLineOverTasks}
              />
            ) : null}
          </div>
        </div>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
