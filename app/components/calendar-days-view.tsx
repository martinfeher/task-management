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
import { useHideCalendarTaskHoverPreview } from "./calendar-task-hover-preview";
import type { TaskListItem, TodoList } from "./todo-app";
import type { TaskDueTime } from "@/lib/task-due-time";
import { normalizeDueTimeMinutes } from "@/lib/task-due-time";
import {
  buildTimedTasksByDateForRange,
  getCalendarRangeFromDays,
  getCalendarTaskKey,
  type CalendarTimedTasksByDate,
} from "@/lib/calendar-recurring-tasks";
import {
  calendarAllDayLabelCellClassName,
  calendarAllDayCellClassName,
  CALENDAR_ALL_DAY_CELL_CONTENT_CLASS,
  calendarAllDayTaskClassName,
  calendarAllDayCellHasOverflowingTasks,
  getCalendarAllDayCellSlotCount,
  getCalendarAllDayRowHeightPx,
  getCalendarTimedGridContentHeightPx,
  getCalendarShellClassName,
  getCalendarViewSurfaceClassName,
  getCalendarTimedGridScrollClassName,
  CALENDAR_VIEW_WRAPPER_CLASS,
  formatCalendarHourLabel,
  calendarHourLabelCellClassName,
  calendarHourLabelClassName,
  shouldShowCalendarHourLabel,
  getCalendarTaskItemStyle,
  getCalendarTaskPastStyleOptions,
  isCalendarTaskPastForDisplay,
  getCalendarWeekdayLabel,
  CALENDAR_TODAY_DATE_CIRCLE_CLASS,
  CALENDAR_HOUR_COLUMN_WIDTH_PX,
  getCalendarTimedGridTemplateColumns,
  CALENDAR_DAYS_HEADER_HEIGHT_PX,
  CALENDAR_DAYS_HEADER_STICKY_CLASS,
  CALENDAR_DAYS_ALLDAY_STICKY_CLASS,
} from "@/lib/calendar-layout";
import { useCalendarTaskDefaultColor } from "@/lib/calendar-task-default-color-settings";
import { useTimeFormatPreference } from "@/lib/time-format-settings";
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
} from "@/app/components/calendar-date-navigation-undo";
import type { CalendarDateNavigationSnapshot } from "@/lib/calendar-date-navigation-undo";
import { useCloseTaskModalWhenCalendarAnchorChanges } from "@/lib/calendar-close-task-modal-on-nav";
import {
  bindCalendarTaskDrag,
  CALENDAR_ALL_DAY_TO_TIMED_DEFAULT_DURATION_MINUTES,
  getActiveCalendarDropSlot,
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
  CALENDAR_COLLAPSE_EARLY_END_HOUR,
  CALENDAR_NEW_TASK_PREVIEW_CLASS,
  CALENDAR_TIME_SLOT_MINUTES,
  getCalendarNewTaskPreviewHeight,
  getCalendarNewTaskPreviewTop,
  getCalendarTimedGridCreateDragPreviewLayout,
  getCalendarTaskPreviewHeight,
  getCalendarTimedTaskBlockHeight,
  getConsecutiveTimedTaskHeightAdjustments,
  getMinutesFromCalendarGridY,
  bindCalendarTimedGridCreateGesture,
  shouldSuppressCalendarNewTaskHoverAtGridY,
  getTopForCalendarMinutes,
  type CalendarDropSlot,
} from "@/lib/calendar-time-grid";
import { buildCalendarTimedTaskOverlapLayout } from "@/lib/calendar-timed-task-overlap-layout";
import {
  getCalendarDesktopDisplayHours,
  useCalendarViewportHourHeight,
} from "@/lib/use-calendar-viewport-hour-height";
import { useCalendarTimedGridScrollSession } from "@/lib/use-calendar-timed-grid-scroll-session";
import type { CalendarSidebarSyncProps } from "./calendar-view-sidebar-layout";
import {
  CALENDAR_SIDEBAR_GRID_DAY_HIGHLIGHT_BG_CLASS,
  useCalendarSidebarGridDayHighlightDateKeys,
} from "./calendar-sidebar-grid-day-highlight";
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
} from "./calendar-task-hover-preview";
import { useCalendarTaskColorMenuCaptureHandler } from "./calendar-task-color-menu";
import { MdKeyboardArrowLeft, MdKeyboardArrowRight } from "react-icons/md";
import {
  buildCalendarNowLineDimmedColumns,
  getCalendarTimedBlockBounds,
} from "@/lib/calendar-now-line-overlap";

const GRID_HOUR_START = CALENDAR_COLLAPSE_EARLY_END_HOUR;
const GRID_TOP_OFFSET_PX = 0;
const SELECTED_DAY_COLUMN_CLASS = "bg-[#f8f8fb]";
const CALENDAR_DAYS_GRID_SOLID_BORDER_CLASS =
  "border-[#eaf0f9] dark:border-zinc-800";
  // "border-[#c0c0e3] dark:border-zinc-800";
  // "border-[#e8edfa] dark:border-zinc-800";
/** Full-column outline for the sidebar-focused day (header → all-day → timed grid). */
function getSelectedDayColumnOutlineClass(
  segment: "header" | "middle" | "footer",
) {
  if (segment === "header") {
    return `border-x border-t ${CALENDAR_DAYS_GRID_SOLID_BORDER_CLASS} rounded-t-[8px]`;
  }
  if (segment === "middle") {
    return `border-x ${CALENDAR_DAYS_GRID_SOLID_BORDER_CLASS}`;
  }
  return `border-x border-b ${CALENDAR_DAYS_GRID_SOLID_BORDER_CLASS} rounded-b-[8px]`;
}
const CALENDAR_DAYS_HOUR_COLUMN_DIVIDER_CLASS = `border-r ${CALENDAR_DAYS_GRID_SOLID_BORDER_CLASS}`;
const CALENDAR_DAYS_DAY_COLUMN_DIVIDER_CLASS = `border-r ${CALENDAR_DAYS_GRID_SOLID_BORDER_CLASS}`;
const SELECTED_DAY_ROW_BORDER_CLASS = `border-b ${CALENDAR_DAYS_GRID_SOLID_BORDER_CLASS}`;
const CALENDAR_DAYS_GRID_DASHED_BORDER_CLASS =
  "border-[#f2f2f8] dark:border-zinc-800/80";

function getCalendarDaysDayColumnDividerClass(
  dayIndex: number,
  dayCount: number,
) {
  return dayIndex < dayCount - 1
    ? CALENDAR_DAYS_DAY_COLUMN_DIVIDER_CLASS
    : "";
}

function getSelectedDayColumnDividerClass(
  dayIndex: number,
  days: Date[],
  isSelectedDay: (day: Date) => boolean,
) {
  if (dayIndex >= days.length - 1) return "";

  if (isSelectedDay(days[dayIndex]) || isSelectedDay(days[dayIndex + 1])) {
    return "";
  }

  return getCalendarDaysDayColumnDividerClass(dayIndex, days.length);
}
type CalendarMultiDayViewProps = {
  tasks: TaskListItem[];
  lists: TodoList[];
  selectedTaskId: string | null;
  dayCount: number;
  onSelectTask: (taskId: string) => void;
  onOpenTaskEditor?: import("@/lib/calendar-task-editor-context").OpenCalendarTaskEditorFn;
  onCloseTaskEditor?: () => void;
  onToggleTask: (taskId: string) => void;
  onRequestCalendarTaskComplete?: import("@/lib/calendar-recurring-occurrence-action").CalendarRecurringOccurrenceActionRequest;
  completingTaskIds?: Set<string>;
  checkAnimatingTaskIds?: Set<string>;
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
  embeddedInCalendarModal?: boolean;
  fullWidth?: boolean;
  externalDropTargetDateKey?: string | null;
  externalDropTargetTimeMinutes?: number | null;
  externalDraggingTaskId?: string | null;
  externalDraggingTaskName?: string | null;
  onPeriodLabelChange?: (label: string) => void;
  visibleRangeStart?: Date | null;
  onVisibleRangeStartChange?: (date: Date) => void;
} & CalendarSidebarSyncProps;

function isSlotWithinTimedGrid(
  dueTimeMinutes: number | null,
  hourCount: number,
  hourHeightPx: number,
  hourStart: number,
) {
  if (dueTimeMinutes === null) return false;

  const top = getTopForCalendarMinutes(
    dueTimeMinutes,
    hourStart,
    hourHeightPx,
    GRID_TOP_OFFSET_PX,
  );
  return (
    top >= GRID_TOP_OFFSET_PX &&
    top <= GRID_TOP_OFFSET_PX + hourCount * hourHeightPx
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

function getVisibleDays(rangeStart: Date, dayCount: number) {
  return Array.from({ length: dayCount }, (_, index) =>
    startOfDay(
      new Date(
        rangeStart.getFullYear(),
        rangeStart.getMonth(),
        rangeStart.getDate() + index,
      ),
    ),
  );
}

function formatRangeHeading(days: Date[]) {
  if (days.length === 0) return "";

  const first = days[0];
  const last = days[days.length - 1];
  const monthYear = new Intl.DateTimeFormat(undefined, {
    month: "long",
    year: "numeric",
  });

  if (first.getMonth() === last.getMonth()) {
    return monthYear.format(first);
  }

  const monthOnly = new Intl.DateTimeFormat(undefined, { month: "short" });
  return `${monthOnly.format(first)} – ${monthYear.format(last)}`;
}


export function CalendarMultiDayView({
  tasks,
  lists,
  selectedTaskId,
  dayCount,
  onSelectTask,
  onOpenTaskEditor,
  onCloseTaskEditor,
  onToggleTask,
  onRequestCalendarTaskComplete,
  completingTaskIds,
  checkAnimatingTaskIds,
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
  embeddedInCalendarModal = false,
  fullWidth = false,
  externalDropTargetDateKey = null,
  externalDropTargetTimeMinutes = null,
  externalDraggingTaskId = null,
  externalDraggingTaskName = null,
  onPeriodLabelChange,
  visibleRangeStart: controlledVisibleRangeStart,
  onVisibleRangeStartChange,
  sidebarFocusDate,
  sidebarJumpRequestId,
  onSidebarFocusDateChange,
  dateNavigationRestoreRequestId,
  dateNavigationRestoreSnapshot,
}: CalendarMultiDayViewProps) {
  const hideTaskHoverPreview = useHideCalendarTaskHoverPreview();
  const openTaskEditor = onOpenTaskEditor ?? onSelectTask;
  const { defaultColor: calendarTaskDefaultColor } =
    useCalendarTaskDefaultColor();
  const { timeFormatPreference } = useTimeFormatPreference();
  const [today, setToday] = useState<Date | null>(null);
  const [internalRangeStart, setInternalRangeStart] = useState<Date | null>(
    null,
  );
  const [now, setNow] = useState<Date | null>(null);
  const lastSidebarJumpRequestIdRef = useRef(0);
  const isRangeControlled = controlledVisibleRangeStart !== undefined;
  const rangeStart = isRangeControlled
    ? controlledVisibleRangeStart
    : internalRangeStart;

  const setVisibleRangeStart = useCallback(
    (date: Date) => {
      const normalized = startOfDay(date);
      onVisibleRangeStartChange?.(normalized);
      if (!isRangeControlled) {
        setInternalRangeStart(normalized);
      }
    },
    [isRangeControlled, onVisibleRangeStartChange],
  );
  function closeTaskModal() {
    onCloseTaskEditor?.();
  }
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
  const [newTaskHoverSlot, setNewTaskHoverSlot] = useState<{
    dateKey: string;
    dueTimeMinutes: number;
  } | null>(null);
  const [newTaskDragRange, setNewTaskDragRange] = useState<{
    dateKey: string;
    startMinutes: number;
    endMinutes: number;
  } | null>(null);
  const newTaskCreateGestureActiveRef = useRef(false);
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

  useSyncCalendarDateNavigationAnchor(rangeStart);

  const applyDateNavigationRestore = useCallback(
    (snapshot: CalendarDateNavigationSnapshot) => {
      const anchor = parseCalendarDateNavigationAnchor(snapshot);
      if (anchor) {
        setVisibleRangeStart(anchor);
      }
    },
    [setVisibleRangeStart],
  );

  useApplyCalendarDateNavigationRestore(
    dateNavigationRestoreSnapshot,
    dateNavigationRestoreRequestId,
    applyDateNavigationRestore,
  );

  const handleCalendarTaskContextMenuCapture =
    useCalendarTaskColorMenuCaptureHandler(tasks);
  const canDragTasks = Boolean(onSetTaskDueDate || onSetTaskDueTime);
  const hourColumnRef = useRef<HTMLDivElement>(null);
  const timeScrollRef = useRef<HTMLDivElement>(null);
  const isTimedGridReady = Boolean(rangeStart && today && now);
  useCalendarTimedGridScrollSession(timeScrollRef, "days", isTimedGridReady);
  const { hourHeightPx, isHourHeightMeasured } = useCalendarViewportHourHeight(
    timeScrollRef,
    hourColumnRef,
    isTimedGridReady,
    false,
    undefined,
    `days-${dayCount}`,
  );
  const [nowLineTop, setNowLineTop] = useState<number | null>(null);

  function getMinutesFromGridY(y: number) {
    return getMinutesFromCalendarGridY(
      y,
      GRID_HOUR_START,
      hourHeightPx,
      CALENDAR_TIME_SLOT_MINUTES,
      GRID_TOP_OFFSET_PX,
    );
  }

  function getTopForMinutes(minutes: number) {
    return getTopForCalendarMinutes(
      minutes,
      GRID_HOUR_START,
      hourHeightPx,
      GRID_TOP_OFFSET_PX,
    );
  }

  const canCreateTimedTask = Boolean(onStartCalendarTask && lists.length > 0);

  const clearNewTaskHoverSlot = useCallback(() => {
    setNewTaskHoverSlot(null);
  }, []);

  const clearNewTaskCreatePreviews = useCallback(() => {
    setNewTaskHoverSlot(null);
    setNewTaskDragRange(null);
  }, []);

  useEffect(() => {
    clearNewTaskCreatePreviews();
  }, [clearNewTaskCreatePreviews, hourHeightPx]);

  function handleTimedGridMouseMove(
    event: React.MouseEvent<HTMLDivElement>,
    day: Date,
  ) {
    if (newTaskCreateGestureActiveRef.current) {
      return;
    }

    if (
      !isHourHeightMeasured ||
      !canCreateTimedTask ||
      draggingTaskPreview !== null ||
      resizingTaskId !== null ||
      resizePreview !== null
    ) {
      clearNewTaskHoverSlot();
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const y = event.clientY - rect.top;
    const dueTimeMinutes = getMinutesFromGridY(y);
    const top = getTopForMinutes(dueTimeMinutes);
    const gridBottom =
      GRID_TOP_OFFSET_PX +
      getCalendarDesktopDisplayHours().length * hourHeightPx;

    if (top < GRID_TOP_OFFSET_PX || top > gridBottom) {
      clearNewTaskHoverSlot();
      return;
    }

    if (
      event.target instanceof Element &&
      event.target.closest("[data-calendar-timed-task-block]")
    ) {
      clearNewTaskHoverSlot();
      return;
    }

    const dateKey = toDateKey(day);
    const timedTasks = tasksByDate.get(dateKey)?.timed ?? [];
    const consecutiveHeightAdjustments =
      getConsecutiveTimedTaskHeightAdjustments(
        timedTasks.map((timedTask) => {
          const timedTiming = getTaskTiming(timedTask, resizePreview);
          return {
            id: timedTask.id,
            dueTimeMinutes: timedTiming.dueTimeMinutes,
            dueDurationMinutes: timedTiming.dueDurationMinutes,
          };
        }),
      );

    if (
      shouldSuppressCalendarNewTaskHoverAtGridY(
        y,
        timedTasks.map((timedTask) => {
          const timedTiming = getTaskTiming(timedTask, resizePreview);
          return {
            dueTimeMinutes: timedTiming.dueTimeMinutes,
            dueDurationMinutes: timedTiming.dueDurationMinutes,
            heightAdjustmentPx:
              consecutiveHeightAdjustments.get(timedTask.id) ?? 0,
          };
        }),
        GRID_HOUR_START,
        hourHeightPx,
        GRID_TOP_OFFSET_PX,
      )
    ) {
      clearNewTaskHoverSlot();
      return;
    }

    setNewTaskHoverSlot((previous) =>
      previous?.dateKey === dateKey &&
      previous.dueTimeMinutes === dueTimeMinutes
        ? previous
        : { dateKey, dueTimeMinutes },
    );
  }

  useEffect(() => {
    const current = startOfDay(new Date());
    setToday(current);
    setNow(new Date());
    if (!isRangeControlled && internalRangeStart === null) {
      setInternalRangeStart(current);
    }
  }, [internalRangeStart, isRangeControlled]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (
      draggingTaskPreview !== null ||
      resizingTaskId !== null ||
      resizePreview !== null ||
      dropTargetSlot !== null
    ) {
      clearNewTaskCreatePreviews();
    }
  }, [
    clearNewTaskCreatePreviews,
    draggingTaskPreview,
    dropTargetSlot,
    resizePreview,
    resizingTaskId,
  ]);

  const visibleDays = useMemo(
    () => (rangeStart ? getVisibleDays(rangeStart, dayCount) : []),
    [rangeStart, dayCount],
  );

  const isViewingToday = useMemo(() => {
    if (!today) return true;
    return visibleDays.some((day) => isSameDay(day, today));
  }, [today, visibleDays]);

  useEffect(() => {
    if (visibleDays.length === 0) return;
    onPeriodLabelChange?.(formatRangeHeading(visibleDays));
  }, [onPeriodLabelChange, visibleDays]);

  useEffect(() => {
    if (
      sidebarJumpRequestId === undefined ||
      sidebarFocusDate === undefined ||
      sidebarJumpRequestId === lastSidebarJumpRequestIdRef.current
    ) {
      return;
    }

    lastSidebarJumpRequestIdRef.current = sidebarJumpRequestId;
    setVisibleRangeStart(startOfDay(sidebarFocusDate));
  }, [sidebarFocusDate, sidebarJumpRequestId, setVisibleRangeStart]);

  const hours = useMemo(() => getCalendarDesktopDisplayHours(), []);

  const calendarRange = useMemo(
    () => getCalendarRangeFromDays(visibleDays),
    [visibleDays],
  );

  const tasksByDate = useMemo(() => {
    if (!calendarRange) {
      return new Map<string, CalendarTimedTasksByDate>();
    }

    return buildTimedTasksByDateForRange(tasks, calendarRange);
  }, [tasks, calendarRange]);

  const currentTimeTop =
    now === null
      ? null
      : (now.getHours() + now.getMinutes() / 60 - GRID_HOUR_START) * hourHeightPx;

  const todayIndex = useMemo(
    () =>
      today === null
        ? -1
        : visibleDays.findIndex((day) => isSameDay(day, today)),
    [today, visibleDays],
  );

  const showGlobalNowLine =
    todayIndex >= 0 &&
    currentTimeTop !== null &&
    currentTimeTop >= 0 &&
    currentTimeTop <= hours.length * hourHeightPx;

  const gridTemplateColumns = getCalendarTimedGridTemplateColumns(dayCount);
  const minGridWidth = CALENDAR_HOUR_COLUMN_WIDTH_PX + dayCount * 120;

  function syncSidebarFocusToVisibleRange(start: Date) {
    if (!today || !onSidebarFocusDateChange) return;

    const days = getVisibleDays(start, dayCount);
    const focusDate = days.some((day) => isSameDay(day, today)) ? today : start;
    onSidebarFocusDateChange(focusDate);
  }

  function goToPreviousRange() {
    if (!rangeStart) return;
    recordCalendarDateNavigation?.();
    const nextRangeStart = startOfDay(
      new Date(
        rangeStart.getFullYear(),
        rangeStart.getMonth(),
        rangeStart.getDate() - 1,
      ),
    );
    setVisibleRangeStart(nextRangeStart);
    syncSidebarFocusToVisibleRange(nextRangeStart);
  }

  function goToNextRange() {
    if (!rangeStart) return;
    recordCalendarDateNavigation?.();
    const nextRangeStart = startOfDay(
      new Date(
        rangeStart.getFullYear(),
        rangeStart.getMonth(),
        rangeStart.getDate() + 1,
      ),
    );
    setVisibleRangeStart(nextRangeStart);
    syncSidebarFocusToVisibleRange(nextRangeStart);
  }

  function goToToday() {
    recordCalendarDateNavigation?.();
    const current = startOfDay(new Date());
    setVisibleRangeStart(current);
    onSidebarFocusDateChange?.(current);
  }

  function handleDaySelect(day: Date) {
    onSidebarFocusDateChange?.(startOfDay(day));
  }

  function isSelectedDay(day: Date) {
    return sidebarFocusDate !== undefined && isSameDay(day, sidebarFocusDate);
  }

  const sidebarGridHighlightDateKeys =
    useCalendarSidebarGridDayHighlightDateKeys();

  function getSidebarGridDayColumnSurfaceClass(
    dateKey: string,
    isDaySelected: boolean,
  ) {
    if (isDaySelected) return "";
    if (sidebarGridHighlightDateKeys.has(dateKey)) {
      return `${CALENDAR_SIDEBAR_GRID_DAY_HIGHLIGHT_BG_CLASS} dark:bg-zinc-900/50`;
    }
    return "bg-white dark:bg-zinc-950";
  }

  function handleAllDayClick(
    _event: React.MouseEvent<HTMLElement>,
    day: Date,
  ) {
    if (suppressTaskClickRef.current) {
      suppressTaskClickRef.current = false;
      return;
    }

    if (!onStartCalendarTask || lists.length === 0) return;

    void onStartCalendarTask({ date: day, dueTimeMinutes: null });
  }

  function commitTimedGridNewTask(
    day: Date,
    dueTimeMinutes: number,
    dueDurationMinutes: number | null,
    anchorRect: CalendarTaskModalAnchorRect | null,
  ) {
    clearNewTaskCreatePreviews();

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
    if (!canCreateTimedTask || recurringSchedulePromptOpen) {
      return;
    }

    if (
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
      onGestureStart: () => {
        newTaskCreateGestureActiveRef.current = true;
        setNewTaskHoverSlot(null);
      },
      onGestureEnd: () => {
        newTaskCreateGestureActiveRef.current = false;
      },
      onRangeChange: (range) => {
        setNewTaskDragRange(
          range ? { dateKey, ...range } : null,
        );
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
      hourStart: GRID_HOUR_START,
      hourHeightPx,
      onSetTaskDueDate,
      onSetTaskDueTime,
      onSetTaskDueDateAndTime,
      onRecurringScheduleChange: resolveRecurringScheduleChange,
      dragStateRef,
      suppressTaskClickRef,
      setDropTargetSlot: handleSetDropTargetSlot,
      resizingTaskIdRef,
      onDragStart: (point) => {
        // Close only after a real slot change (onDragEnd). Closing here on the
        // 2px threshold swallowed clicks that should open another occurrence.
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
    rangeStart,
    closeTaskModal,
    String(dayCount),
  );

  useLayoutEffect(() => {
    if (!showGlobalNowLine || currentTimeTop === null) {
      setNowLineTop(null);
      return;
    }

    setNowLineTop(GRID_TOP_OFFSET_PX + currentTimeTop);
  }, [showGlobalNowLine, currentTimeTop]);

  const activeDragPreview = getCalendarTaskDragPreviewState(
    draggingTaskPreview,
    dropSettle,
  );

  const nowLineDimmedColumns = useMemo(() => {
    const blocksPerColumn = visibleDays.map((day) => {
      const dateKey = toDateKey(day);
      return (tasksByDate.get(dateKey)?.timed ?? [])
        .filter((task) => {
          if (
            activeDragPreview?.taskId === task.id &&
            activeDragPreview?.sourceDateKey === dateKey &&
            activeDragPreview !== null &&
            isCalendarTaskAtDragSource(task, activeDragPreview)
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
            GRID_HOUR_START,
            hourHeightPx,
            GRID_TOP_OFFSET_PX,
          );
        });
    });

    return buildCalendarNowLineDimmedColumns(nowLineTop, blocksPerColumn);
  }, [
    activeDragPreview,
    visibleDays,
    tasksByDate,
    nowLineTop,
    resizePreview,
    hourHeightPx,
  ]);

  if (!rangeStart || !today || !now) {
    return (
      <div className="flex min-h-0 flex-1 p-4">
        <div className="min-h-0 flex-1 animate-pulse rounded-lg bg-zinc-50 dark:bg-zinc-900/40" />
      </div>
    );
  }

  const timedGridHeightPx = getCalendarTimedGridContentHeightPx(
    hourHeightPx,
    hours.length,
  );
  const allDayRowHeightPx = getCalendarAllDayRowHeightPx(
    Math.max(
      0,
      ...visibleDays.map((day) => {
        const dateKey = toDateKey(day);
        return tasksByDate.get(dateKey)?.allDay.length ?? 0;
      }),
    ),
    { timedGridHeightPx },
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

  const calendarGridTaskPaddingStartPx =
    CALENDAR_TASK_HORIZONTAL_PADDING_START_PX +
    CALENDAR_TASK_GRID_EXTRA_PADDING_START_PX;

  return (
    <div
      className={CALENDAR_VIEW_WRAPPER_CLASS}
      data-calendar-grid-view="days"
      style={{
        ["--calendar-task-content-padding-start" as string]: `${calendarGridTaskPaddingStartPx}px`,
        ["--calendar-all-day-row-height" as string]: `${allDayRowHeightPx}px`,
      }}
      onContextMenuCapture={handleCalendarTaskContextMenuCapture}
    >
      <div className={getCalendarShellClassName(fullWidth)}>
        <div className={getCalendarViewSurfaceClassName(fullWidth)}>
          <div
            className={
              embeddedInCalendarModal
                ? "relative z-20 flex shrink-0 items-center justify-start overflow-visible pl-1 pr-3 pt-1 pb-2"
                : `flex shrink-0 items-center justify-start mb-[10px] ${
                    fullWidth ? "px-2" : "pr-3 pl-1"
                  }`
            }
          >
            <CalendarPeriodNavigation
              onToday={goToToday}
              onPrevious={goToPreviousRange}
              onNext={goToNextRange}
              isViewingToday={isViewingToday}
              todayDate={today}
              enableArrowKeyNavigation
              previousLabel="Previous day"
              nextLabel="Next day"
            />
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div
            ref={timeScrollRef}
            className={getCalendarTimedGridScrollClassName(fullWidth)}
          >
            <div className="w-full" style={{ minWidth: minGridWidth }}>
              <div className={CALENDAR_DAYS_HEADER_STICKY_CLASS}>
                <div
                  className="grid w-full bg-white dark:bg-zinc-950"
                  style={{ gridTemplateColumns, minWidth: minGridWidth }}
                >
                  <div className="bg-white dark:bg-zinc-950" />
                  {visibleDays.map((day, dayIndex) => {
                    const dateKey = toDateKey(day);
                    const isToday = isSameDay(day, today);
                    const isDaySelected = isSelectedDay(day);
                    const headerCellClassName = `pt-1 pb-[5px] py-2 text-center transition-colors ${getSelectedDayColumnDividerClass(dayIndex, visibleDays, isSelectedDay)} ${
                      isDaySelected
                        ? `${SELECTED_DAY_COLUMN_CLASS} ${getSelectedDayColumnOutlineClass("header")} ${SELECTED_DAY_ROW_BORDER_CLASS}`
                        : `${SELECTED_DAY_ROW_BORDER_CLASS} ${getSidebarGridDayColumnSurfaceClass(dateKey, isDaySelected)}`
                    }`;
                    const dayHeaderLabel = (
                      <>
                        <div className="text-[13.5px] font-medium uppercase tracking-wide text-[#393939] dark:text-zinc-200">
                          {getCalendarWeekdayLabel(day)}
                        </div>
                        <div
                          className={`mt-px inline-flex size-[32px] pt-px items-center justify-center rounded-full text-[18.5px] ${
                            isToday
                              ? CALENDAR_TODAY_DATE_CIRCLE_CLASS
                              : " text-[#b4bac7] dark:text-zinc-400"
                          }`}
                        >
                          {day.getDate()}
                        </div>
                      </>
                    );

                    const isFirstDayColumn = dayIndex === 0;
                    const isLastDayColumn =
                      dayIndex === visibleDays.length - 1;

                    if (isFirstDayColumn || isLastDayColumn) {
                      return (
                        <div
                          key={`head-${toDateKey(day)}`}
                          className={`flex items-center ${headerCellClassName}`}
                        >
                          {isFirstDayColumn ? (
                            <button
                              type="button"
                              aria-label="Previous day"
                              onClick={(event) => {
                                event.stopPropagation();
                                goToPreviousRange();
                              }}
                              className="flex shrink-0 cursor-pointer items-center justify-center self-center pl-0.5"
                            >
                              <MdKeyboardArrowLeft
                                className="size-[22px] text-[#c0c4cd] hover:text-[#90949e]"
                                aria-hidden="true"
                              />
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => handleDaySelect(day)}
                            className="min-w-0 flex-1 cursor-pointer text-center"
                          >
                            {dayHeaderLabel}
                          </button>
                          {isLastDayColumn ? (
                            <button
                              type="button"
                              aria-label="Next day"
                              onClick={(event) => {
                                event.stopPropagation();
                                goToNextRange();
                              }}
                              className="flex shrink-0 cursor-pointer items-center mr-1 justify-center self-center pr-0.5"
                            >
                              <MdKeyboardArrowRight
                                className="size-[22px] text-[#c0c4cd] hover:text-[#90949e]"
                                aria-hidden="true"
                              />
                            </button>
                          ) : null}
                        </div>
                      );
                    }

                    return (
                      <button
                        key={`head-${toDateKey(day)}`}
                        type="button"
                        onClick={() => handleDaySelect(day)}
                        className={`cursor-pointer ${headerCellClassName}`}
                      >
                        {dayHeaderLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div
                className={CALENDAR_DAYS_ALLDAY_STICKY_CLASS}
                style={{ top: CALENDAR_DAYS_HEADER_HEIGHT_PX }}
              >
                <div
                  className="grid w-full"
                  style={{ gridTemplateColumns, minWidth: minGridWidth }}
                >
                  <div
                    className={calendarAllDayLabelCellClassName(
                      `bg-white dark:bg-zinc-950 ${CALENDAR_DAYS_HOUR_COLUMN_DIVIDER_CLASS}`,
                    )}
                    style={{ height: allDayRowHeightPx }}
                  >
                    All day
                  </div>
                  {visibleDays.map((day, dayIndex) => {
                    const dateKey = toDateKey(day);
                    const dayTasks = tasksByDate.get(dateKey)?.allDay ?? [];
                    const activeDropSlot = getActiveCalendarDropSlot(
                      getCalendarDropSlotForRender(dropTargetSlot, dropSettle),
                      externalDropTargetDateKey,
                      externalDropTargetTimeMinutes,
                    );
                    const showAllDayInternalDropPreview =
                      shouldShowCalendarAllDayInternalDropPreview(
                        activeDropSlot,
                        dateKey,
                        draggingTask,
                        activeDragPreview,
                        dropSettle,
                      );
                    const showAllDayExternalDropPreview =
                      shouldShowCalendarAllDayExternalDropPreview(
                        activeDropSlot,
                        dateKey,
                        externalDraggingTaskId,
                        draggingTaskPreview,
                      );
                    const isDaySelected = isSelectedDay(day);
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
                        className={`${calendarAllDayCellClassName(
                          `transition-colors ${getSelectedDayColumnDividerClass(dayIndex, visibleDays, isSelectedDay)} ${
                            isDaySelected
                              ? `${SELECTED_DAY_COLUMN_CLASS} ${getSelectedDayColumnOutlineClass("middle")} ${SELECTED_DAY_ROW_BORDER_CLASS}`
                              : `${SELECTED_DAY_ROW_BORDER_CLASS} ${getSidebarGridDayColumnSurfaceClass(dateKey, isDaySelected)} ${
                                  sidebarGridHighlightDateKeys.has(dateKey)
                                    ? ""
                                    : "hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
                                }`
                          }`,
                        )}`}
                        style={{ height: allDayRowHeightPx }}
                      >
                        <div className={CALENDAR_ALL_DAY_CELL_CONTENT_CLASS}>
                          {dayTasks.map((task) => {
                            const hideDuringDrag =
                              shouldHideCalendarAllDayTaskDuringInternalDrag(
                                task,
                                dateKey,
                                activeDragPreview,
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
                                activeDragPreview,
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
                              calendarColor={externalDraggingTask?.calendarColor}
                              recurrenceRule={externalDraggingTask?.recurrenceRule}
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
                style={{ gridTemplateColumns, minWidth: minGridWidth }}
              >
            <div
              ref={hourColumnRef}
              className={`relative ${CALENDAR_DAYS_HOUR_COLUMN_DIVIDER_CLASS}`}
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

            {visibleDays.map((day, dayIndex) => {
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
                  GRID_HOUR_START,
                );
              const isDaySelected = isSelectedDay(day);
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
                  : getTopForMinutes(selectedSlotMinutes);
              const showSelectedSlotMarker =
                resizingTaskId === null &&
                selectedSlotTop !== null &&
                selectedSlotTop >= GRID_TOP_OFFSET_PX &&
                selectedSlotTop <=
                  GRID_TOP_OFFSET_PX + hours.length * hourHeightPx &&
                showDragSlotMarker;

              return (
                <div
                  key={`time-${dateKey}`}
                  data-calendar-day={dateKey}
                  data-calendar-time-grid="true"
                  data-calendar-hour-metrics-ready={
                    isHourHeightMeasured ? "true" : undefined
                  }
                  data-hour-start={GRID_HOUR_START}
                  data-hour-height={hourHeightPx}
                  data-grid-top-offset={GRID_TOP_OFFSET_PX}
                  className={`relative ${getSelectedDayColumnDividerClass(dayIndex, visibleDays, isSelectedDay)} ${
                    isTimedDropTarget
                      ? "bg-blue-50/40 dark:bg-blue-950/20"
                      : isDaySelected
                        ? `${SELECTED_DAY_COLUMN_CLASS} ${getSelectedDayColumnOutlineClass("footer")}`
                        : getSidebarGridDayColumnSurfaceClass(
                            dateKey,
                            isDaySelected,
                          )
                  }`}
                  onPointerDown={(event) => handleTimeGridPointerDown(event, day)}
                  onMouseMove={(event) => handleTimedGridMouseMove(event, day)}
                  onMouseLeave={() => {
                    if (newTaskCreateGestureActiveRef.current) {
                      return;
                    }
                    clearNewTaskHoverSlot();
                  }}
                >
                  {hours.map((hour) => (
                    <div
                      key={hour}
                      className={`relative border-b ${CALENDAR_DAYS_GRID_SOLID_BORDER_CLASS}`}
                      style={{ height: hourHeightPx }}
                    >
                      <div
                        className={`pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed ${CALENDAR_DAYS_GRID_DASHED_BORDER_CLASS}`}
                      />
                    </div>
                  ))}

                  {canCreateTimedTask &&
                  newTaskDragRange?.dateKey === dateKey ? (
                    <div
                      aria-hidden="true"
                      className={CALENDAR_NEW_TASK_PREVIEW_CLASS}
                      style={getCalendarTimedGridCreateDragPreviewLayout({
                        startMinutes: newTaskDragRange.startMinutes,
                        endMinutes: newTaskDragRange.endMinutes,
                        hourStart: GRID_HOUR_START,
                        hourHeightPx,
                        gridTopOffsetPx: GRID_TOP_OFFSET_PX,
                      })}
                    />
                  ) : canCreateTimedTask &&
                    newTaskHoverSlot?.dateKey === dateKey ? (
                    <div
                      aria-hidden="true"
                      className={CALENDAR_NEW_TASK_PREVIEW_CLASS}
                      style={{
                        top: getCalendarNewTaskPreviewTop(
                          getTopForMinutes(newTaskHoverSlot.dueTimeMinutes),
                        ),
                        height: getCalendarNewTaskPreviewHeight(hourHeightPx),
                      }}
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
                    const baseTop = getTopForMinutes(timing.dueTimeMinutes);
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
                        : getTopForMinutes(
                            activeDragPreview.sourceTimeMinutes,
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
                          top={sourcePlaceholderTop}
                          height={getCalendarTimedTaskBlockHeight(
                            sourcePlaceholderDuration,
                            hourHeightPx,
                            consecutiveHeightAdjustment,
                          )}
                          taskName={task.name}
                          startMinutes={
                            activeDragPreview?.sourceTimeMinutes ??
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
                      hourStart: GRID_HOUR_START,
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
                          day={day}
                          top={top}
                          height={height}
                          isDragging={isDraggingTask}
                          startMinutes={timing.dueTimeMinutes}
                          durationMinutes={timing.dueDurationMinutes}
                          hideImageThumbs={timing.dueDurationMinutes === 120}
                          overlapLayout={
                            timedTaskOverlapLayout.get(getCalendarTaskKey(task))
                          }
                          hourStart={GRID_HOUR_START}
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
                        />
                      ) : showDragSlotMarker &&
                        externalDraggingTaskId &&
                        externalDraggingTaskName &&
                        selectedSlotMinutes !== null ? (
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
                        />
                      ) : null}
                    </>
                  ) : null}
                </div>
              );
            })}

            {showGlobalNowLine && nowLineTop !== null ? (
              <CalendarCurrentTimeLine
                now={now}
                top={nowLineTop}
                variant="accent"
                todayColumnIndex={todayIndex}
                columnCount={dayCount}
                className="absolute inset-x-0 z-20"
                dimmedColumns={nowLineDimmedColumns}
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
