"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  Fragment,
} from "react";
import { CalendarAllDayTaskImageThumbs } from "./calendar-task-image-thumbs";
import { CalendarTaskTitle } from "./calendar-task-title";
import { CalendarPeriodNavigation } from "./calendar-period-navigation";
import { CalendarCurrentTimeLine } from "./calendar-current-time-line";
import type { CalendarStartTaskOptions } from "@/lib/calendar-start-task";
import { type CalendarTaskEditorCallbacks } from "./calendar-task-modal";
import { openCalendarTaskEditorFromClick } from "@/lib/calendar-task-editor-context";
import type { CalendarTaskModalAnchorRect } from "@/lib/calendar-task-modal-position";
import type { TaskListItem, TodoList } from "./todo-app";
import type { TaskDueTime } from "@/lib/task-due-time";
import { normalizeDueTimeMinutes } from "@/lib/task-due-time";
import {
  buildTimedTasksByDateForRange,
  getCalendarRangeFromDays,
  getCalendarTaskKey,
} from "@/lib/calendar-recurring-tasks";
import {
  calendarAllDayCellClassName,
  CALENDAR_ALL_DAY_CELL_CONTENT_CLASS,
  calendarAllDayLabelCellClassName,
  calendarAllDayTaskClassName,
  getCalendarTaskItemStyle,
  getCalendarTaskPastStyleOptions,
  isCalendarTaskPastForDisplay,
  calendarAllDayCellHasOverflowingTasks,
  getCalendarAllDayCellSlotCount,
  getCalendarAllDayRowHeightPx,
  getCalendarTimedGridContentHeightPx,
  getCalendarShellClassName,
  getCalendarViewSurfaceClassName,
  getCalendarTimedGridScrollClassName,
  CALENDAR_VIEW_WRAPPER_CLASS,
  CALENDAR_HOUR_COLUMN_DIVIDER_CLASS,
  formatCalendarHourLabel,
  calendarHourLabelCellClassName,
  calendarHourLabelClassName,
  shouldShowCalendarHourLabel,
  getCalendarDayColumnDividerClass,
  getCalendarMultiWeekRangeStart,
  getCalendarWeekStart,
  getCalendarWeekdayLabel,
  CALENDAR_TODAY_DATE_CIRCLE_CLASS,
  getCalendarTimedGridTemplateColumns,
  CALENDAR_WEEK_HEADER_HEIGHT_PX,
  CALENDAR_WEEK_HEADER_STICKY_CLASS,
  CALENDAR_WEEK_ALLDAY_STICKY_CLASS,
} from "@/lib/calendar-layout";
import { useCalendarTaskDefaultColor } from "@/lib/calendar-task-default-color-settings";
import { useTimeFormatPreference } from "@/lib/time-format-settings";
import type { CalendarSidebarSyncProps } from "./calendar-view-sidebar-layout";
import {
  CALENDAR_COLLAPSE_EARLY_END_HOUR,
  CALENDAR_TIME_SLOT_MINUTES,
  getCalendarTaskPreviewHeight,
  getCalendarTimedTaskBlockHeight,
  getConsecutiveTimedTaskHeightAdjustments,
  getMinutesFromCalendarGridY,
  bindCalendarTimedGridCreateGesture,
  CALENDAR_NEW_TASK_PREVIEW_CLASS,
  getCalendarTimedGridCreateDragPreviewLayout,
  getTopForCalendarMinutes,
  type CalendarDropSlot,
} from "@/lib/calendar-time-grid";
import { buildCalendarTimedTaskOverlapLayout } from "@/lib/calendar-timed-task-overlap-layout";
import {
  getCalendarDesktopDisplayHours,
  useCalendarViewportHourHeight,
} from "@/lib/use-calendar-viewport-hour-height";
import { useCalendarTimedGridScrollSession } from "@/lib/use-calendar-timed-grid-scroll-session";
import {
  CalendarTimedTaskBlock,
  CalendarTaskCompletionCheckbox,
  CalendarTaskDropPreview,
  CalendarTaskDragSourcePlaceholder,
  getCalendarTaskDragPreviewTop,
  getTaskTiming,
  getTaskTimingForCalendarOverlapLayout,
  getTaskTimingWithPendingScheduleChange,
  CALENDAR_TASK_GRID_EXTRA_PADDING_START_PX,
  CALENDAR_TASK_HORIZONTAL_PADDING_START_PX,
  type CalendarTaskResizePreview,
} from "./calendar-timed-task-block";
import {
  CalendarTaskHoverButton,
  useCalendarTaskDragPreview,
  useHideCalendarTaskHoverPreview,
} from "./calendar-task-hover-preview";
import { useRecordCalendarTaskMove } from "./calendar-task-move-undo";
import {
  useCalendarRecurringScheduleChange,
  useCalendarRecurringSchedulePromptOpen,
} from "./calendar-recurring-schedule-change-context";
import { useRegisterCalendarPendingDropSettle } from "./calendar-pending-drop-settle-context";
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
  shouldHideCalendarAllDayOccurrenceDuringDropSettle,
  shouldShowCalendarAllDayExternalDropPreview,
  shouldShowCalendarAllDayInternalDropPreview,
  shouldShowCalendarAllDaySourcePlaceholderDuringInternalDrag,
  getCalendarDropSlotForRender,
  getCalendarTaskDragPreviewState,
  shouldShowCalendarInternalDragSlotMarker,
  shouldCommitCalendarTaskDropPreview,
  useCalendarTaskDropRevealMask,
  useCalendarTaskDropSettle,
  useCalendarTaskPostDropHoverFont,
  type CalendarTaskDragEndOptions,
  type CalendarTaskDragState,
} from "@/lib/calendar-task-drag";
import { CalendarAllDayTaskPreview } from "./calendar-all-day-task-preview";
import {
  buildCalendarNowLineDimmedColumns,
  getCalendarTimedBlockBounds,
} from "@/lib/calendar-now-line-overlap";

const GRID_HOUR_START = CALENDAR_COLLAPSE_EARLY_END_HOUR;
const GRID_TOP_OFFSET_PX = 0;
const SELECTED_WEEK_DAY_COLUMN_CLASS = "bg-[#f6f6f9]";
const SELECTED_WEEK_DAY_ROW_BORDER_CLASS =
  "border-b border-zinc-200 dark:border-zinc-800";

function getWeekDayColumnDividerClass(
  dayIndex: number,
  weekDays: Date[],
  isSelectedWeekDay: (day: Date) => boolean,
) {
  if (dayIndex >= weekDays.length - 1) return "";

  if (
    isSelectedWeekDay(weekDays[dayIndex]) ||
    isSelectedWeekDay(weekDays[dayIndex + 1])
  ) {
    return "";
  }

  return getCalendarDayColumnDividerClass(dayIndex, weekDays.length);
}

type CalendarWeekViewProps = {
  tasks: TaskListItem[];
  lists: TodoList[];
  completingTaskIds?: Set<string>;
  checkAnimatingTaskIds?: Set<string>;
  selectedTaskId: string | null;
  weekCount?: number;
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
  fullWidth?: boolean;
  externalDropTargetDateKey?: string | null;
  externalDropTargetTimeMinutes?: number | null;
  externalDraggingTaskId?: string | null;
  externalDraggingTaskName?: string | null;
  onPeriodLabelChange?: (label: string) => void;
} & CalendarSidebarSyncProps;

function isSlotWithinTimedGrid(
  dueTimeMinutes: number | null,
  hourCount: number,
  hourHeightPx: number,
  hourStart: number,
  gridTopOffsetPx: number,
) {
  if (dueTimeMinutes === null) return false;

  const top = getTopForCalendarMinutes(
    dueTimeMinutes,
    hourStart,
    hourHeightPx,
    gridTopOffsetPx,
  );
  return (
    top >= gridTopOffsetPx &&
    top <= gridTopOffsetPx + hourCount * hourHeightPx
  );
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

function getWeekStart(date: Date) {
  return startOfDay(getCalendarWeekStart(date));
}

function getWeekDays(weekStart: Date) {
  return Array.from({ length: 7 }, (_, index) =>
    startOfDay(
      new Date(
        weekStart.getFullYear(),
        weekStart.getMonth(),
        weekStart.getDate() + index,
      ),
    ),
  );
}

function getVisibleWeeks(weekStart: Date, weekCount: number) {
  return Array.from({ length: weekCount }, (_, weekIndex) =>
    getWeekDays(
      startOfDay(
        new Date(
          weekStart.getFullYear(),
          weekStart.getMonth(),
          weekStart.getDate() + weekIndex * 7,
        ),
      ),
    ),
  );
}

function formatMonthYear(date: Date) {
  return new Intl.DateTimeFormat(undefined, {
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatRangeHeading(days: Date[]) {
  if (days.length === 0) return "";

  const first = days[0];
  const last = days[days.length - 1];
  const monthYear = new Intl.DateTimeFormat(undefined, {
    month: "long",
    year: "numeric",
  });

  if (
    first.getMonth() === last.getMonth() &&
    first.getFullYear() === last.getFullYear()
  ) {
    return monthYear.format(first);
  }

  const monthOnly = new Intl.DateTimeFormat(undefined, { month: "short" });
  return `${monthOnly.format(first)} – ${monthYear.format(last)}`;
}


export function CalendarWeekView({
  tasks,
  lists,
  completingTaskIds,
  checkAnimatingTaskIds,
  selectedTaskId,
  weekCount = 1,
  onSelectTask,
  onOpenTaskEditor,
  onCloseTaskEditor,
  onToggleTask,
  onRequestCalendarTaskComplete,
  onSetTaskDueDate,
  onSetTaskDueTime,
  onSetTaskDueDateAndTime,
  onRecurringScheduleChange,
  onDetailsSaved,
  onTaskHasDetailsKnown,
  onTaskRenamed,
  onDueDateUpdated,
  onRecurrenceUpdated,
  onSaveTaskRecurrence,
  onStartCalendarTask,
  defaultListId = null,
  fullWidth = false,
  externalDropTargetDateKey = null,
  externalDropTargetTimeMinutes = null,
  externalDraggingTaskId = null,
  externalDraggingTaskName = null,
  onPeriodLabelChange,
  sidebarFocusDate,
  sidebarJumpRequestId,
  onSidebarFocusDateChange,
  dateNavigationRestoreRequestId,
  dateNavigationRestoreSnapshot,
}: CalendarWeekViewProps) {
  const [today, setToday] = useState<Date | null>(null);
  const [weekStart, setWeekStart] = useState<Date | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const lastSidebarJumpRequestIdRef = useRef(0);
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
    dateKey: string;
    startMinutes: number;
    endMinutes: number;
  } | null>(null);
  const {
    maskedAllDayTaskId,
    markTaskJustDropped,
    clearAllDayDropRevealMask,
  } = useCalendarTaskDropRevealMask();
  const { dropSettle, beginDropSettle, clearDropSettle } =
    useCalendarTaskDropSettle(tasks, clearAllDayDropRevealMask);
  useRegisterCalendarPendingDropSettle(clearDropSettle);
  const {
    postDropHoverFontTaskId,
    markPostDropHoverFont,
    clearPostDropHoverFont,
  } = useCalendarTaskPostDropHoverFont();
  const dragStateRef = useRef<CalendarTaskDragState | null>(null);
  const resizingTaskIdRef = useRef<string | null>(null);
  const suppressTaskClickRef = useRef(false);
  const hourColumnRef = useRef<HTMLDivElement>(null);
  const timeScrollRef = useRef<HTMLDivElement>(null);
  const visibleWeekCount = Math.max(1, weekCount);
  const isTimedGridReady = Boolean(weekStart && today && now);
  const timedGridScrollView = visibleWeekCount > 1 ? "weeks" : "week";
  useCalendarTimedGridScrollSession(
    timeScrollRef,
    timedGridScrollView,
    isTimedGridReady,
    { restoreScroll: visibleWeekCount <= 1 },
  );
  const { hourHeightPx, isHourHeightMeasured } = useCalendarViewportHourHeight(
    timeScrollRef,
    hourColumnRef,
    isTimedGridReady,
    draggingTaskPreview !== null || dropTargetSlot !== null,
    undefined,
    `${timedGridScrollView}-${visibleWeekCount}`,
  );
  const [nowLineTop, setNowLineTop] = useState<number | null>(null);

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

  useSyncCalendarDateNavigationAnchor(weekStart);

  const applyDateNavigationRestore = useCallback(
    (snapshot: CalendarDateNavigationSnapshot) => {
      const anchor = parseCalendarDateNavigationAnchor(snapshot);
      if (anchor) {
        setWeekStart(anchor);
      }
    },
    [],
  );

  useApplyCalendarDateNavigationRestore(
    dateNavigationRestoreSnapshot,
    dateNavigationRestoreRequestId,
    applyDateNavigationRestore,
  );

  useEffect(() => {
    const current = startOfDay(new Date());
    const focusDay =
      sidebarFocusDate !== undefined
        ? startOfDay(sidebarFocusDate)
        : current;
    setToday(current);
    setWeekStart(
      getCalendarMultiWeekRangeStart(visibleWeekCount, current, focusDay),
    );
    setNow(new Date());
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!weekStart) return;
    const days = getVisibleWeeks(weekStart, visibleWeekCount).flat();
    onPeriodLabelChange?.(
      visibleWeekCount > 1 ? formatRangeHeading(days) : formatMonthYear(weekStart),
    );
  }, [onPeriodLabelChange, visibleWeekCount, weekStart]);

  useEffect(() => {
    if (
      sidebarJumpRequestId === undefined ||
      sidebarFocusDate === undefined ||
      sidebarJumpRequestId === lastSidebarJumpRequestIdRef.current
    ) {
      return;
    }

    lastSidebarJumpRequestIdRef.current = sidebarJumpRequestId;
    if (visibleWeekCount <= 1) {
      setWeekStart(getWeekStart(sidebarFocusDate));
    }
  }, [sidebarFocusDate, sidebarJumpRequestId, visibleWeekCount]);

  const visibleWeeks = useMemo(
    () => (weekStart ? getVisibleWeeks(weekStart, visibleWeekCount) : []),
    [visibleWeekCount, weekStart],
  );
  const visibleDays = useMemo(() => visibleWeeks.flat(), [visibleWeeks]);

  const gridHourStart = GRID_HOUR_START;
  const effectiveGridTopOffset = GRID_TOP_OFFSET_PX;

  const hours = useMemo(() => getCalendarDesktopDisplayHours(), []);

  const calendarRange = useMemo(
    () => getCalendarRangeFromDays(visibleDays),
    [visibleDays],
  );

  const tasksByDate = useMemo(() => {
    if (!calendarRange) {
      return new Map<
        string,
        { allDay: TaskListItem[]; timed: TaskListItem[] }
      >();
    }

    return buildTimedTasksByDateForRange(tasks, calendarRange);
  }, [tasks, calendarRange]);

  const currentTimeTop =
    now === null
      ? null
      : (now.getHours() + now.getMinutes() / 60 - gridHourStart) * hourHeightPx;

  function syncSidebarFocusToVisibleWeek(start: Date) {
    if (!today || !onSidebarFocusDateChange) return;

    const days = getVisibleWeeks(start, visibleWeekCount).flat();
    const focusDate = days.some((day) => isSameDay(day, today)) ? today : start;
    onSidebarFocusDateChange(focusDate);
  }

  function goToPreviousWeek() {
    if (!weekStart) return;
    recordCalendarDateNavigation?.();
    const nextWeekStart = startOfDay(
      new Date(
        weekStart.getFullYear(),
        weekStart.getMonth(),
        weekStart.getDate() - 7,
      ),
    );
    setWeekStart(nextWeekStart);
    syncSidebarFocusToVisibleWeek(nextWeekStart);
  }

  function goToNextWeek() {
    if (!weekStart) return;
    recordCalendarDateNavigation?.();
    const nextWeekStart = startOfDay(
      new Date(
        weekStart.getFullYear(),
        weekStart.getMonth(),
        weekStart.getDate() + 7,
      ),
    );
    setWeekStart(nextWeekStart);
    syncSidebarFocusToVisibleWeek(nextWeekStart);
  }

  function goToToday() {
    recordCalendarDateNavigation?.();
    const current = startOfDay(new Date());
    setWeekStart(getWeekStart(current));
    onSidebarFocusDateChange?.(current);
  }

  function handleDayHeaderSelect(day: Date) {
    onSidebarFocusDateChange?.(startOfDay(day));
  }

  function isSelectedWeekDay(day: Date) {
    return sidebarFocusDate !== undefined && isSameDay(day, sidebarFocusDate);
  }

  function handleAllDayClick(
    _event: React.MouseEvent<HTMLElement>,
    day: Date,
  ) {
    if (!onStartCalendarTask || lists.length === 0) return;

    void onStartCalendarTask({ date: day, dueTimeMinutes: null });
  }

  const canCreateTimedTask = Boolean(onStartCalendarTask && lists.length > 0);

  function commitTimedGridNewTask(
    day: Date,
    dueTimeMinutes: number,
    dueDurationMinutes: number | null,
    anchorRect: CalendarTaskModalAnchorRect | null,
  ) {
    setNewTaskDragRange(null);

    if (!onStartCalendarTask || lists.length === 0) {
      return;
    }

    void onStartCalendarTask({
      date: day,
      dueTimeMinutes,
      dueDurationMinutes,
      anchorRect,
    });
  }

  function handleTimeGridPointerDown(
    event: React.PointerEvent<HTMLDivElement>,
    day: Date,
  ) {
    if (
      !canCreateTimedTask ||
      recurringSchedulePromptOpen ||
      draggingTaskPreview !== null ||
      resizingTaskId !== null ||
      resizePreview !== null
    ) {
      return;
    }

    const dateKey = toDateKey(day);
    bindCalendarTimedGridCreateGesture(event, {
      hourCount: hours.length,
      suppressTaskClickRef,
      isBlocked: () => Boolean(recurringSchedulePromptOpen),
      onRangeChange: (range) => {
        setNewTaskDragRange(range ? { dateKey, ...range } : null);
      },
      onCommit: ({ dueTimeMinutes, dueDurationMinutes, anchorRect }) => {
        commitTimedGridNewTask(
          day,
          dueTimeMinutes,
          dueDurationMinutes,
          anchorRect,
        );
      },
    });
  }

  function handleCalendarTaskClick(
    event: React.MouseEvent<HTMLElement>,
    task: TaskListItem,
    day: Date,
  ) {
    openCalendarTaskEditorFromClick(event, task, day, toDateKey, {
      suppressTaskClickRef,
      openTaskEditor,
      hideHoverPreview: hideTaskHoverPreview,
    });
  }

  function handleSetDropTargetSlot(slot: CalendarDropSlot | null) {
    setDropTargetSlot(slot);
  }

  function handleCalendarTaskPointerDown(
    event: React.PointerEvent<HTMLButtonElement>,
    task: TaskListItem,
    day: Date,
  ) {
    event.stopPropagation();
    bindCalendarTaskDrag(event, {
      task,
      sourceDateKey:
        getCalendarTaskDisplayDateKey(task) ?? toDateKey(day),
      hourStart: gridHourStart,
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
      onDragEnd: (didMove, payload, options?: CalendarTaskDragEndOptions) => {
        endDragPreview?.();
        if (didMove && payload) {
          closeTaskModal();
          const shouldSettle =
            options?.deferRecurringSchedulePrompt ||
            shouldCommitCalendarTaskDropPreview(didMove, payload, options);
          if (shouldSettle) {
            beginDropSettle({
              taskId: payload.dragState.taskId,
              sourceDateKey: payload.dragState.sourceDateKey,
              sourceTimeMinutes: payload.dragState.sourceTimeMinutes,
              targetDateKey: payload.targetSlot.dateKey,
              targetTimeMinutes: payload.targetSlot.dueTimeMinutes,
            });
          }
          if (shouldCommitCalendarTaskDropPreview(didMove, payload, options)) {
            markTaskJustDropped(payload.dragState.taskId);
          }
        }
        setDraggingTaskPreview(null);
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

  useCloseTaskModalWhenCalendarAnchorChanges(
    weekStart,
    closeTaskModal,
    String(weekCount),
  );

  const isViewingToday = useMemo(() => {
    if (!today) return true;
    return visibleDays.some((day) => isSameDay(day, today));
  }, [today, visibleDays]);

  const showWeekNowLine =
    weekStart !== null &&
    today !== null &&
    visibleDays.some((day) => isSameDay(day, today)) &&
    currentTimeTop !== null &&
    currentTimeTop >= 0 &&
    currentTimeTop <= hours.length * hourHeightPx;

  useLayoutEffect(() => {
    if (!showWeekNowLine || currentTimeTop === null) {
      setNowLineTop(null);
      return;
    }

    setNowLineTop(effectiveGridTopOffset + currentTimeTop);
  }, [
    effectiveGridTopOffset,
    showWeekNowLine,
    currentTimeTop,
  ]);

  if (!weekStart || !today || !now) {
    return (
      <div className="flex min-h-0 flex-1 p-4">
        <div className="min-h-0 flex-1 animate-pulse rounded-lg bg-zinc-50 dark:bg-zinc-900/40" />
      </div>
    );
  }

  const activeDragPreview = getCalendarTaskDragPreviewState(
    draggingTaskPreview,
    dropSettle,
  );
  const draggingTask =
    activeDragPreview === null
      ? null
      : tasks.find((task) => task.id === activeDragPreview.taskId) ?? null;
  const externalDraggingTask =
    externalDraggingTaskId === null
      ? null
      : tasks.find((task) => task.id === externalDraggingTaskId) ?? null;
  const dragPreviewDuration =
    draggingTask && activeDragPreview
      ? getCalendarTaskDragPreviewDuration(
          draggingTask,
          activeDragPreview.sourceTimeMinutes,
        )
      : null;
  const internalDragStillAtSource = shouldShowCalendarInternalDragSlotMarker(
    draggingTask,
    draggingTaskPreview,
    dropSettle,
  );
  const timedGridHeightPx = getCalendarTimedGridContentHeightPx(
    hourHeightPx,
    hours.length,
  );

  function getAllDayRowHeightPx(days: Date[]) {
    return getCalendarAllDayRowHeightPx(
      Math.max(
        0,
        ...days.map((day) => {
          const dateKey = toDateKey(day);
          return tasksByDate.get(dateKey)?.allDay.length ?? 0;
        }),
      ),
      { timedGridHeightPx },
    );
  }

  const calendarGridTaskPaddingStartPx =
    CALENDAR_TASK_HORIZONTAL_PADDING_START_PX +
    CALENDAR_TASK_GRID_EXTRA_PADDING_START_PX;
  const calendarAllDayRowHeightPx = getAllDayRowHeightPx(visibleWeeks[0] ?? []);

  return (
    <div
      className={CALENDAR_VIEW_WRAPPER_CLASS}
      data-calendar-grid-view="week"
      style={{
        ["--calendar-task-content-padding-start" as string]: `${calendarGridTaskPaddingStartPx}px`,
        ["--calendar-all-day-row-height" as string]: `${calendarAllDayRowHeightPx}px`,
      }}
    >
      <div className={getCalendarShellClassName(fullWidth)}>
        <div className={getCalendarViewSurfaceClassName(fullWidth)}>
          <div
            className={`flex shrink-0 items-center justify-start mb-[10px] ${
              fullWidth ? "pr-2 pl-0" : "pr-3"
            }`}
          >
            <CalendarPeriodNavigation
              onToday={goToToday}
              onPrevious={goToPreviousWeek}
              onNext={goToNextWeek}
              isViewingToday={isViewingToday}
              todayDate={today}
              previousLabel="Previous week"
              nextLabel="Next week"
            />
          </div>
          <div
            ref={timeScrollRef}
            className={getCalendarTimedGridScrollClassName(fullWidth)}
          >
            <div className="w-full min-w-[753px]">
              {visibleWeeks.map((weekDays, weekIndex) => {
                const allDayRowHeightPx = getAllDayRowHeightPx(weekDays);
                const todayColumnIndex = weekDays.findIndex((day) =>
                  isSameDay(day, today),
                );
                const showThisWeekNowLine =
                  showWeekNowLine && todayColumnIndex >= 0;
                const weekNowLineDimmedColumns =
                  showThisWeekNowLine && nowLineTop !== null
                    ? buildCalendarNowLineDimmedColumns(
                        nowLineTop,
                        weekDays.map((day) => {
                          const dayDateKey = toDateKey(day);
                          return (tasksByDate.get(dayDateKey)?.timed ?? [])
                            .filter((task) => {
                              if (
                                draggingTaskPreview?.taskId === task.id &&
                                draggingTaskPreview?.sourceDateKey ===
                                  dayDateKey &&
                                draggingTaskPreview !== null &&
                                isCalendarTaskAtDragSource(
                                  task,
                                  draggingTaskPreview,
                                )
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
                                gridHourStart,
                                hourHeightPx,
                                effectiveGridTopOffset,
                              );
                            });
                        }),
                      )
                    : undefined;

                return (
                  <div
                    key={weekDays[0] ? toDateKey(weekDays[0]) : `week-${weekIndex}`}
                    className={
                      weekIndex > 0
                        ? "border-t border-zinc-200 dark:border-zinc-800"
                        : undefined
                    }
                  >
                    <div className={CALENDAR_WEEK_HEADER_STICKY_CLASS}>
                      <div
                        className="grid w-full bg-white dark:bg-zinc-950"
                        style={{
                          gridTemplateColumns: getCalendarTimedGridTemplateColumns(7),
                        }}
                      >
                        <div className="bg-white dark:bg-zinc-950" />
                        {weekDays.map((day, dayIndex) => {
                          const isToday = isSameDay(day, today);
                          const isSelectedDay = isSelectedWeekDay(day);
                          return (
                            <button
                              key={`head-${toDateKey(day)}`}
                              type="button"
                              onClick={() => handleDayHeaderSelect(day)}
                              className={`pt-1 pb-[5px] py-2 text-center transition-colors cursor-pointer ${getWeekDayColumnDividerClass(dayIndex, weekDays, isSelectedWeekDay)} ${
                                isSelectedDay
                                  ? `${SELECTED_WEEK_DAY_COLUMN_CLASS} rounded-t-[8px] ${SELECTED_WEEK_DAY_ROW_BORDER_CLASS}`
                                  : `${SELECTED_WEEK_DAY_ROW_BORDER_CLASS} bg-white dark:bg-zinc-950`
                              }`}
                            >
                            <div className="text-[13.5px] font-medium uppercase tracking-wide text-[#393939] dark:text-zinc-200">
                                {getCalendarWeekdayLabel(day)}
                              </div>
                              <div
                                className={`mt-px inline-flex size-[31px] items-center justify-center rounded-full text-[17px] ${
                                  isToday
                                    ? CALENDAR_TODAY_DATE_CIRCLE_CLASS
                                    : " text-[#b4bac7] dark:text-zinc-400"
                                }`}
                              >
                                {day.getDate()}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div
                      className={CALENDAR_WEEK_ALLDAY_STICKY_CLASS}
                      style={{ top: CALENDAR_WEEK_HEADER_HEIGHT_PX }}
                    >
                      <div
                        className="grid w-full bg-white dark:bg-zinc-950"
                        style={{
                          gridTemplateColumns: getCalendarTimedGridTemplateColumns(7),
                        }}
                      >
                        <div
                          className={calendarAllDayLabelCellClassName(
                            `bg-white dark:bg-zinc-950 ${CALENDAR_HOUR_COLUMN_DIVIDER_CLASS}`,
                          )}
                          style={{ height: allDayRowHeightPx }}
                        >
                          All day
                        </div>
                        {weekDays.map((day, dayIndex) => {
                          const dateKey = toDateKey(day);
                          const dayTasks = tasksByDate.get(dateKey)?.allDay ?? [];
                          const activeDropSlot = getActiveCalendarDropSlot(
                            getCalendarDropSlotForRender(
                              dropTargetSlot,
                              dropSettle,
                            ),
                            externalDropTargetDateKey,
                            externalDropTargetTimeMinutes,
                          );
                          const showAllDayInternalDropPreview =
                            shouldShowCalendarAllDayInternalDropPreview(
                              activeDropSlot,
                              dateKey,
                              draggingTask,
                              draggingTaskPreview,
                              dropSettle,
                            );
                          const showAllDayExternalDropPreview =
                            shouldShowCalendarAllDayExternalDropPreview(
                              activeDropSlot,
                              dateKey,
                              externalDraggingTaskId,
                              draggingTaskPreview,
                            );
                          const isSelectedDay = isSelectedWeekDay(day);
                          const allDaySlotCount = getCalendarAllDayCellSlotCount(
                            dayTasks.length,
                            {
                              internalDropPreview: showAllDayInternalDropPreview,
                              externalDropPreview: showAllDayExternalDropPreview,
                            },
                          );
                          const allDayCellOverflow =
                            calendarAllDayCellHasOverflowingTasks(
                              allDaySlotCount,
                              allDayRowHeightPx,
                            );

                          return (
                            <div
                              key={`allday-${dateKey}`}
                              data-calendar-day={dateKey}
                              data-calendar-all-day="true"
                              data-calendar-all-day-overflow={
                                allDayCellOverflow ? "true" : undefined
                              }
                              onClick={(event) => handleAllDayClick(event, day)}
                              className={calendarAllDayCellClassName(
                                `transition-colors ${getWeekDayColumnDividerClass(dayIndex, weekDays, isSelectedWeekDay)} ${
                                  isSelectedDay
                                    ? `${SELECTED_WEEK_DAY_COLUMN_CLASS} ${SELECTED_WEEK_DAY_ROW_BORDER_CLASS}`
                                    : `${SELECTED_WEEK_DAY_ROW_BORDER_CLASS} bg-white hover:bg-zinc-50 dark:bg-zinc-950 dark:hover:bg-zinc-900/60`
                                }`,
                              )}
                              style={{ height: allDayRowHeightPx }}
                            >
                              <div className={CALENDAR_ALL_DAY_CELL_CONTENT_CLASS}>
                              {dayTasks.map((task) => {
                                const hideDuringDrag =
                                  shouldHideCalendarAllDayTaskDuringInternalDrag(
                                    task,
                                    dateKey,
                                    draggingTaskPreview,
                                    activeDropSlot,
                                  ) ||
                                  shouldHideCalendarAllDayOccurrenceDuringDropSettle(
                                    task,
                                    dateKey,
                                    dropSettle,
                                    maskedAllDayTaskId,
                                  );
                                const showSourcePlaceholder =
                                  shouldShowCalendarAllDaySourcePlaceholderDuringInternalDrag(
                                    task,
                                    dateKey,
                                    draggingTaskPreview,
                                    activeDropSlot,
                                    dropSettle,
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
                                      handleCalendarTaskClick(event, task, day);
                                    }}
                                    onPointerDown={(event) => {
                                      event.stopPropagation();
                                      handleCalendarTaskPointerDown(
                                        event,
                                        task,
                                        day,
                                      );
                                    }}
                                    className={`${calendarAllDayTaskClassName(
                                      task.id === selectedTaskId,
                                      canDragTasks,
                                      task.recurrenceRule,
                                      now !== null &&
                                        isCalendarTaskPastForDisplay(day, now, task),
                                    )} calendar-task-row--single-line gap-1 overflow-hidden`}
                                    style={{
                                      ...getCalendarTaskItemStyle(
                                        task.priority,
                                        task.calendarColor,
                                        calendarTaskDefaultColor,
                                        getCalendarTaskPastStyleOptions(
                                          task,
                                          now !== null &&
                                            isCalendarTaskPastForDisplay(day, now, task),
                                        ),
                                      ),
                                    }}
                                  >
                                    <CalendarTaskTitle
                                      name={task.name}
                                      recurrenceRule={task.recurrenceRule}
                                      priority={task.priority}
                                    />
                                    <CalendarAllDayTaskImageThumbs
                                      imageSrcs={task.imageSrcs}
                                    />
                                    <CalendarTaskCompletionCheckbox
                                      task={task}
                                      onToggleTask={onToggleTask}
                                      onRequestCalendarTaskComplete={
                                        onRequestCalendarTaskComplete
                                      }
                                      occurrenceDateKey={
                                        getCalendarTaskDisplayDateKey(task) ??
                                        toDateKey(day)
                                      }
                                      isCompleting={completingTaskIds?.has(
                                        task.id,
                                      )}
                                      isCheckAnimating={checkAnimatingTaskIds?.has(
                                        task.id,
                                      )}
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
                              {showAllDayExternalDropPreview &&
                              externalDraggingTaskName ? (
                                <CalendarAllDayTaskPreview
                                  taskName={externalDraggingTaskName}
                                  priority={externalDraggingTask?.priority}
                                  calendarColor={
                                    externalDraggingTask?.calendarColor
                                  }
                                  recurrenceRule={
                                    externalDraggingTask?.recurrenceRule
                                  }
                                />
                              ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                <div
                  className="relative grid w-full"
                  style={{
                    gridTemplateColumns: getCalendarTimedGridTemplateColumns(7),
                  }}
                  data-calendar-today-timed-grid={
                    weekDays.some((day) => isSameDay(day, today)) ? "true" : undefined
                  }
                >
                  <div
                    ref={weekIndex === 0 ? hourColumnRef : undefined}
                    className={`relative ${CALENDAR_HOUR_COLUMN_DIVIDER_CLASS}`}
                  >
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

                  {weekDays.map((day, dayIndex) => {
              const dateKey = toDateKey(day);
              const timedTasks = tasksByDate.get(dateKey)?.timed ?? [];
              const activeDropSlot = getActiveCalendarDropSlot(
                getCalendarDropSlotForRender(dropTargetSlot, dropSettle),
                externalDropTargetDateKey,
                externalDropTargetTimeMinutes,
              );
              const isTimedDropTarget =
                activeDropSlot?.dateKey === dateKey &&
                isSlotWithinTimedGrid(
                  activeDropSlot.dueTimeMinutes,
                  hours.length,
                  hourHeightPx,
                  gridHourStart,
                  effectiveGridTopOffset,
                );
              const externalDropSlotMinutes = isTimedDropTarget
                ? (activeDropSlot?.dueTimeMinutes ?? null)
                : null;
              const selectedSlotMinutes = externalDropSlotMinutes;
              const showDragSlotMarker =
                resizingTaskId === null &&
                resizePreview === null &&
                isTimedDropTarget &&
                externalDropSlotMinutes !== null &&
                internalDragStillAtSource;
              const selectedSlotTop =
                selectedSlotMinutes === null
                  ? null
                  : getTopForCalendarMinutes(
                      selectedSlotMinutes,
                      gridHourStart,
                      hourHeightPx,
                      effectiveGridTopOffset,
                    );
              const showSelectedSlotMarker =
                resizingTaskId === null &&
                selectedSlotTop !== null &&
                selectedSlotTop >= effectiveGridTopOffset &&
                selectedSlotTop <=
                  effectiveGridTopOffset + hours.length * hourHeightPx &&
                showDragSlotMarker;
              const isSelectedDay = isSelectedWeekDay(day);

              return (
                <div
                  key={`time-${dateKey}`}
                  data-calendar-day={dateKey}
                  data-calendar-time-grid="true"
                  data-calendar-hour-metrics-ready={
                    isHourHeightMeasured ? "true" : undefined
                  }
                  data-hour-start={gridHourStart}
                  data-hour-height={hourHeightPx}
                  data-grid-top-offset={effectiveGridTopOffset}
                  className={`relative ${getWeekDayColumnDividerClass(dayIndex, weekDays, isSelectedWeekDay)} ${
                    isSelectedDay ? SELECTED_WEEK_DAY_COLUMN_CLASS : ""
                  }`}
                  onPointerDown={(event) => handleTimeGridPointerDown(event, day)}
                >
                  {hours.map((hour) => (
                    <div
                      key={hour}
                      className={`relative border-b border-zinc-200 dark:border-zinc-800 ${
                        isSelectedDay
                          ? "bg-transparent"
                          : "hover:bg-zinc-50 dark:hover:bg-zinc-900/40"
                      }`}
                      style={{ height: hourHeightPx }}
                    >
                      <div className="pointer-events-none absolute inset-x-0 top-1/4 hover:bg-[#aaaaaa]" />
                      <div className="pointer-events-none absolute inset-x-0 top-1/2 hover:bg-[#aaaaaa]" />
                      <div className="pointer-events-none absolute inset-x-0 top-3/4 hover:bg-[#aaaaaa]" />
                      {/* <div className="pointer-events-none absolute inset-x-0 top-1/4 border-t border-dashed border-zinc-100 dark:border-zinc-800/80" />
                      <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-zinc-100 dark:border-zinc-800/80" />
                      <div className="pointer-events-none absolute inset-x-0 top-3/4 border-t border-dashed border-zinc-100 dark:border-zinc-800/80" /> */}
                    </div>
                  ))}

                  {canCreateTimedTask && newTaskDragRange?.dateKey === dateKey ? (
                    <div
                      aria-hidden="true"
                      className={CALENDAR_NEW_TASK_PREVIEW_CLASS}
                      style={getCalendarTimedGridCreateDragPreviewLayout({
                        startMinutes: newTaskDragRange.startMinutes,
                        endMinutes: newTaskDragRange.endMinutes,
                        hourStart: gridHourStart,
                        hourHeightPx,
                        gridTopOffsetPx: effectiveGridTopOffset,
                      })}
                    />
                  ) : null}

                  {(() => {
                    const consecutiveTimedTaskHeightAdjustments =
                      getConsecutiveTimedTaskHeightAdjustments(
                        timedTasks.map((timedTask) => {
                          const timedTiming = getTaskTiming(
                            timedTask,
                            resizePreview,
                          );
                          return {
                            id: timedTask.id,
                            dueTimeMinutes: timedTiming.dueTimeMinutes,
                            dueDurationMinutes:
                              timedTiming.dueDurationMinutes,
                          };
                        }),
                      );
                    const timedTaskOverlapLayout =
                      buildCalendarTimedTaskOverlapLayout(
                        timedTasks,
                        (timedTask) =>
                          getTaskTimingForCalendarOverlapLayout(
                            timedTask,
                            resizePreview,
                            activeDragPreview,
                          ),
                        getCalendarTaskKey,
                        "multiDay",
                      );

                    return timedTasks.map((task) => {
                    const timing = getTaskTimingWithPendingScheduleChange(
                      task,
                      dateKey,
                      resizePreview,
                      dropSettle,
                      {
                        applyDropSettlePreview: !recurringSchedulePromptOpen,
                      },
                    );
                    const consecutiveHeightAdjustment =
                      consecutiveTimedTaskHeightAdjustments.get(task.id) ?? 0;
                    const baseTop = getTopForCalendarMinutes(
                      timing.dueTimeMinutes,
                      gridHourStart,
                      hourHeightPx,
                      effectiveGridTopOffset,
                    );
                    const height = getCalendarTimedTaskBlockHeight(
                      timing.dueDurationMinutes,
                      hourHeightPx,
                      consecutiveHeightAdjustment,
                    );
                    const isDraggingTask = isCalendarTaskDragOccurrence(
                      task,
                      activeDragPreview,
                    );
                    const hideDraggedBlock =
                      shouldHideCalendarAllDayTaskDuringInternalDrag(
                        task,
                        dateKey,
                        activeDragPreview,
                        activeDropSlot,
                      );
                    const sourcePlaceholderTop =
                      activeDragPreview?.sourceTimeMinutes == null
                        ? baseTop
                        : getTopForCalendarMinutes(
                            activeDragPreview.sourceTimeMinutes,
                            gridHourStart,
                            hourHeightPx,
                            effectiveGridTopOffset,
                          );
                    const sourcePlaceholderDuration =
                      activeDragPreview?.sourceTimeMinutes == null
                        ? timing.dueDurationMinutes
                        : getCalendarTaskDragPreviewDuration(
                            task,
                            activeDragPreview.sourceTimeMinutes,
                          );
                    const sourcePlaceholder =
                      shouldShowCalendarAllDaySourcePlaceholderDuringInternalDrag(
                        task,
                        dateKey,
                        activeDragPreview,
                        activeDropSlot,
                      ) ? (
                        <CalendarTaskDragSourcePlaceholder
                          disallowInlineTaskTime
                          top={sourcePlaceholderTop}
                          height={getCalendarTimedTaskBlockHeight(
                            sourcePlaceholderDuration,
                            hourHeightPx,
                            consecutiveHeightAdjustment,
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
                        />
                      ) : null;

                    if (hideDraggedBlock) {
                      return (
                        <Fragment key={getCalendarTaskKey(task)}>{sourcePlaceholder}</Fragment>
                      );
                    }

                    const top = getCalendarTaskDragPreviewTop({
                      baseTop,
                      isDraggingTask,
                      sourceTimeMinutes: timing.dueTimeMinutes,
                      dropDateKey: activeDropSlot?.dateKey,
                      dropTimeMinutes: activeDropSlot?.dueTimeMinutes,
                      dayDateKey: dateKey,
                      hourStart: gridHourStart,
                      hourHeightPx: hourHeightPx,
                      gridTopOffsetPx: effectiveGridTopOffset,
                    });

                    if (
                      top < effectiveGridTopOffset ||
                      top > effectiveGridTopOffset + hours.length * hourHeightPx
                    ) {
                      return null;
                    }

                    return (
                      <Fragment key={getCalendarTaskKey(task)}>
                        {sourcePlaceholder}
                        <CalendarTimedTaskBlock
                          task={task}
                          day={day}
                          top={top}
                          height={height}
                          isDragging={isDraggingTask}
                          startMinutes={timing.dueTimeMinutes}
                          durationMinutes={timing.dueDurationMinutes}
                          overlapLayout={
                            timedTaskOverlapLayout.get(getCalendarTaskKey(task))
                          }
                          hourStart={gridHourStart}
                          hourHeightPx={hourHeightPx}
                          selected={task.id === selectedTaskId}
                          canInteract={canDragTasks}
                          onTaskClick={(event, timedTask) =>
                            handleCalendarTaskClick(event, timedTask, day)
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
                            isCalendarTaskPastForDisplay(day, now, {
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
                          onDragComplete={(didMove, payload, options) => {
                            if (didMove && payload) {
                              closeTaskModal();
                              const shouldSettle =
                                options?.deferRecurringSchedulePrompt ||
                                shouldCommitCalendarTaskDropPreview(
                                  didMove,
                                  payload,
                                  options,
                                );
                              if (shouldSettle) {
                                beginDropSettle({
                                  taskId: payload.dragState.taskId,
                                  sourceDateKey:
                                    payload.dragState.sourceDateKey,
                                  sourceTimeMinutes:
                                    payload.dragState.sourceTimeMinutes,
                                  targetDateKey: payload.targetSlot.dateKey,
                                  targetTimeMinutes:
                                    payload.targetSlot.dueTimeMinutes,
                                });
                              }
                              if (
                                shouldCommitCalendarTaskDropPreview(
                                  didMove,
                                  payload,
                                  options,
                                )
                              ) {
                                markPostDropHoverFont(payload.dragState.taskId);
                              }
                            }
                            setDraggingTaskPreview(null);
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
                          disallowInlineTaskTime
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
                          disallowInlineTaskTime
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
                        />
                      ) : showDragSlotMarker &&
                        externalDraggingTaskId &&
                        externalDraggingTaskName &&
                        selectedSlotMinutes !== null ? (
                        <CalendarTaskDropPreview
                          disallowInlineTaskTime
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
                        />
                      ) : null}
                    </>
                  ) : null}
                </div>
              );
            })}

            {showThisWeekNowLine && nowLineTop !== null ? (
              <CalendarCurrentTimeLine
                now={now}
                top={nowLineTop}
                variant="accent"
                todayColumnIndex={todayColumnIndex}
                columnCount={weekDays.length}
                className="absolute inset-x-0 z-20"
                dimmedColumns={weekNowLineDimmedColumns}
              />
            ) : null}
                </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
