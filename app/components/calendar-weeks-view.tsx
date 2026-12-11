"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarTaskPriorityFlag } from "./calendar-task-title";
import type { CalendarStartTaskOptions } from "@/lib/calendar-start-task";
import { CalendarPeriodNavigation } from "./calendar-period-navigation";
import { type CalendarTaskEditorCallbacks } from "./calendar-task-modal";
import { openCalendarTaskEditorFromClick } from "@/lib/calendar-task-editor-context";
import type { TaskListItem, TodoList } from "./todo-app";
import type { TaskDueTime } from "@/lib/task-due-time";
import { resolveCalendarDayFromPoint } from "@/lib/calendar-drag";
import {
  CALENDAR_TASK_DRAGGING_CLASS,
  CALENDAR_TASK_DRAG_CURSOR,
  CALENDAR_TASK_DRAG_THRESHOLD_PX,
  getCalendarTaskDragSurface,
} from "@/lib/calendar-task-drag";
import {
  CALENDAR_WEEKDAY_LABELS,
  getCalendarShellClassName,
  CALENDAR_VIEW_WRAPPER_CLASS,
  getCalendarDayColumnDividerClass,
  calendarTaskItemClassName,
  getCalendarTaskItemStyle,
  getCalendarTaskPastStyleOptions,
  isCalendarTaskPastForDisplay,
  getCalendarMultiWeekRangeStart,
  getCalendarWeekStart,
  CALENDAR_TODAY_DATE_CIRCLE_CLASS,
  CALENDAR_GRID_SCROLL_CLASS,
} from "@/lib/calendar-layout";
import { useCalendarTaskDefaultColor } from "@/lib/calendar-task-default-color-settings";
import type { CalendarSidebarSyncProps } from "./calendar-view-sidebar-layout";
import {
  parseCalendarDateNavigationAnchor,
  useApplyCalendarDateNavigationRestore,
  useRecordCalendarDateNavigation,
  useSyncCalendarDateNavigationAnchor,
} from "./calendar-date-navigation-undo";
import type { CalendarDateNavigationSnapshot } from "@/lib/calendar-date-navigation-undo";
import { useCloseTaskModalWhenCalendarAnchorChanges } from "@/lib/calendar-close-task-modal-on-nav";
import {
  CalendarTaskHoverButton,
  useCalendarTaskDragPreview,
  useHideCalendarTaskHoverPreview,
} from "./calendar-task-hover-preview";
import {
  buildTasksByDateForRange,
  getCalendarRangeFromDays,
  getCalendarTaskKey,
} from "@/lib/calendar-recurring-tasks";

type CalendarMultiWeekViewProps = {
  tasks: TaskListItem[];
  lists: TodoList[];
  selectedTaskId: string | null;
  weekCount: number;
  onSelectTask: (taskId: string) => void;
  onOpenTaskEditor?: import("@/lib/calendar-task-editor-context").OpenCalendarTaskEditorFn;
  onCloseTaskEditor?: () => void;
  onToggleTask?: (taskId: string) => void;
  onSetTaskDueDate?: (taskId: string, dateValue: string | null) => void;
  onSetTaskDueTime?: (taskId: string, dueTime: TaskDueTime) => void;
} & CalendarTaskEditorCallbacks & {
  onStartCalendarTask?: (
    options: CalendarStartTaskOptions,
  ) => void | Promise<void>;
  defaultListId?: string | null;
  fullWidth?: boolean;
  externalDropTargetDateKey?: string | null;
  onPeriodLabelChange?: (label: string) => void;
} & CalendarSidebarSyncProps;

type CalendarTaskDragState = {
  taskId: string;
  sourceDateKey: string;
  pointerId: number;
  captureTarget: HTMLElement;
};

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

function getMultiWeekDays(rangeStart: Date, weekCount: number) {
  const totalDays = weekCount * 7;
  return Array.from({ length: totalDays }, (_, index) =>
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

  if (
    first.getMonth() === last.getMonth() &&
    first.getFullYear() === last.getFullYear()
  ) {
    return monthYear.format(first);
  }

  const monthOnly = new Intl.DateTimeFormat(undefined, { month: "short" });
  return `${monthOnly.format(first)} – ${monthYear.format(last)}`;
}

function getRowMinHeightPx(weekCount: number) {
  return Math.max(96, Math.min(180, Math.round(720 / weekCount)));
}

const SELECTED_WEEK_DAY_COLUMN_CLASS = "bg-[#f6f6f9]";

function getMultiWeekDayColumnDividerClass(
  dayIndex: number,
  visibleDays: Date[],
  isSelectedDay: (day: Date) => boolean,
) {
  const columnIndex = dayIndex % 7;
  if (columnIndex >= 6) return "";

  const nextIndex = dayIndex + 1;
  if (
    nextIndex < visibleDays.length &&
    (isSelectedDay(visibleDays[dayIndex]) ||
      isSelectedDay(visibleDays[nextIndex]))
  ) {
    return "";
  }

  return getCalendarDayColumnDividerClass(columnIndex, 7);
}

export function CalendarMultiWeekView({
  tasks,
  lists,
  selectedTaskId,
  weekCount,
  onSelectTask,
  onOpenTaskEditor,
  onCloseTaskEditor,
  onToggleTask,
  onSetTaskDueDate,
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
  onPeriodLabelChange,
  sidebarFocusDate,
  sidebarJumpRequestId,
  onSidebarFocusDateChange,
  dateNavigationRestoreRequestId,
  dateNavigationRestoreSnapshot,
}: CalendarMultiWeekViewProps) {
  const [today, setToday] = useState<Date | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [rangeStart, setRangeStart] = useState<Date | null>(null);
  const lastSidebarJumpRequestIdRef = useRef(0);
  function closeTaskModal() {
    onCloseTaskEditor?.();
  }
  const [dropTargetDateKey, setDropTargetDateKey] = useState<string | null>(
    null,
  );
  const dragStateRef = useRef<CalendarTaskDragState | null>(null);
  const suppressTaskClickRef = useRef(false);
  const hideTaskHoverPreview = useHideCalendarTaskHoverPreview();
  const openTaskEditor = onOpenTaskEditor ?? onSelectTask;
  const { beginTaskDrag, endDragPreview } = useCalendarTaskDragPreview();
  const { defaultColor: calendarTaskDefaultColor } =
    useCalendarTaskDefaultColor();
  const recordCalendarDateNavigation = useRecordCalendarDateNavigation();

  useSyncCalendarDateNavigationAnchor(rangeStart);

  const applyDateNavigationRestore = useCallback(
    (snapshot: CalendarDateNavigationSnapshot) => {
      const anchor = parseCalendarDateNavigationAnchor(snapshot);
      if (anchor) {
        setRangeStart(anchor);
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
    setRangeStart(getCalendarMultiWeekRangeStart(weekCount, current, focusDay));
    setNow(new Date());
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const visibleDays = useMemo(
    () => (rangeStart ? getMultiWeekDays(rangeStart, weekCount) : []),
    [rangeStart, weekCount],
  );

  const isViewingToday = useMemo(() => {
    if (!today) return true;
    return visibleDays.some((day) => isSameDay(day, today));
  }, [today, visibleDays]);
  const rowMinHeightPx = getRowMinHeightPx(weekCount);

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
    if (weekCount <= 1) {
      setRangeStart(getWeekStart(sidebarFocusDate));
    }
  }, [sidebarFocusDate, sidebarJumpRequestId, weekCount]);

  const calendarRange = useMemo(
    () => getCalendarRangeFromDays(visibleDays),
    [visibleDays],
  );

  const tasksByDate = useMemo(() => {
    if (!calendarRange) {
      return new Map<string, TaskListItem[]>();
    }

    return buildTasksByDateForRange(tasks, calendarRange);
  }, [tasks, calendarRange]);

  function syncSidebarFocusToVisibleRange(start: Date) {
    if (!today || !onSidebarFocusDateChange) return;

    const days = getMultiWeekDays(start, weekCount);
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
        rangeStart.getDate() - 7,
      ),
    );
    setRangeStart(nextRangeStart);
    syncSidebarFocusToVisibleRange(nextRangeStart);
  }

  function goToNextRange() {
    if (!rangeStart) return;
    recordCalendarDateNavigation?.();
    const nextRangeStart = startOfDay(
      new Date(
        rangeStart.getFullYear(),
        rangeStart.getMonth(),
        rangeStart.getDate() + 7,
      ),
    );
    setRangeStart(nextRangeStart);
    syncSidebarFocusToVisibleRange(nextRangeStart);
  }

  function goToToday() {
    recordCalendarDateNavigation?.();
    const current = startOfDay(new Date());
    const nextRangeStart = getWeekStart(current);
    setRangeStart(nextRangeStart);
    onSidebarFocusDateChange?.(current);
  }

  function isFocusedWeekDay(day: Date) {
    return sidebarFocusDate !== undefined && isSameDay(day, sidebarFocusDate);
  }

  function handleDayClick(
    _event:
      | React.MouseEvent<HTMLDivElement>
      | React.KeyboardEvent<HTMLDivElement>,
    day: Date,
  ) {
    closeTaskModal();

    if (!onStartCalendarTask || lists.length === 0) return;

    void onStartCalendarTask({ date: day, dueTimeMinutes: null });
  }

  function handleCalendarTaskClick(
    event: React.MouseEvent<HTMLButtonElement>,
    task: TaskListItem,
    day: Date,
  ) {
    openCalendarTaskEditorFromClick(event, task, day, toDateKey, {
      suppressTaskClickRef,
      openTaskEditor,
      hideHoverPreview: hideTaskHoverPreview,
    });
  }

  function handleCalendarTaskPointerDown(
    event: React.PointerEvent<HTMLButtonElement>,
    task: TaskListItem,
    day: Date,
  ) {
    if (event.button !== 0 || !onSetTaskDueDate) return;

    const sourceDateKey = toDateKey(day);
    const taskButton = event.currentTarget;
    const dragSurface = getCalendarTaskDragSurface(taskButton);
    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    let dragStarted = false;

    function clearPendingListeners() {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("pointercancel", onPointerUp);
    }

    function finishDrag(upEvent: PointerEvent) {
      document.body.style.cursor = "";
      dragSurface.classList.remove(CALENDAR_TASK_DRAGGING_CLASS);

      if (taskButton.hasPointerCapture(pointerId)) {
        taskButton.releasePointerCapture(pointerId);
      }

      const dragState = dragStateRef.current;
      const targetDateKey = resolveCalendarDayFromPoint(
        upEvent.clientX,
        upEvent.clientY,
      );
      const didMoveDay =
        Boolean(targetDateKey) && targetDateKey !== sourceDateKey;

      if (
        dragState &&
        onSetTaskDueDate &&
        targetDateKey &&
        didMoveDay
      ) {
        onSetTaskDueDate(dragState.taskId, targetDateKey);
        closeTaskModal();
      }

      dragStateRef.current = null;
      setDropTargetDateKey(null);
      if (dragStarted) {
        suppressTaskClickRef.current = didMoveDay;
      }
      endDragPreview?.();
    }

    function onPointerMove(moveEvent: PointerEvent) {
      if (moveEvent.pointerId !== pointerId) return;

      if (!dragStarted) {
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;
        if (Math.hypot(dx, dy) < CALENDAR_TASK_DRAG_THRESHOLD_PX) return;

        dragStarted = true;
        clearPendingListeners();
        beginTaskDrag?.();
        dragStateRef.current = {
          taskId: task.id,
          sourceDateKey,
          pointerId,
          captureTarget: taskButton,
        };
        taskButton.setPointerCapture(pointerId);
        dragSurface.classList.add(CALENDAR_TASK_DRAGGING_CLASS);
        document.body.style.cursor = CALENDAR_TASK_DRAG_CURSOR;
        document.addEventListener("pointermove", onActivePointerMove);
        document.addEventListener("pointerup", onActivePointerUp);
        document.addEventListener("pointercancel", onActivePointerUp);
      }
    }

    function onActivePointerMove(moveEvent: PointerEvent) {
      if (moveEvent.pointerId !== pointerId) return;
      setDropTargetDateKey(
        resolveCalendarDayFromPoint(moveEvent.clientX, moveEvent.clientY),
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
      clearPendingListeners();
    }

    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerUp);
  }

  useCloseTaskModalWhenCalendarAnchorChanges(
    rangeStart,
    closeTaskModal,
    String(weekCount),
  );

  if (!rangeStart || !today) {
    return (
      <div className="flex min-h-0 flex-1">
        <div className="min-h-0 flex-1 animate-pulse bg-zinc-50 dark:bg-zinc-900/40" />
      </div>
    );
  }

  return (
    <div className={CALENDAR_VIEW_WRAPPER_CLASS} data-calendar-grid-view="weeks">
      <div className={getCalendarShellClassName(fullWidth)}>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div
            className={`flex shrink-0 items-center justify-start mb-[10px] ${
              fullWidth ? "pr-2 pl-0" : "pr-3 pl-1"
            }`}
          >
            <CalendarPeriodNavigation
              onToday={goToToday}
              onPrevious={goToPreviousRange}
              onNext={goToNextRange}
              isViewingToday={isViewingToday}
              todayDate={today}
              enableArrowKeyNavigation
              previousLabel="Previous week"
              nextLabel="Next week"
            />
          </div>

        <div className="grid shrink-0 grid-cols-7 border-b border-zinc-200 pb-2 dark:border-zinc-800">
          {CALENDAR_WEEKDAY_LABELS.map((label, dayIndex) => (
            <div
              key={label}
              className={`px-2 text-center text-xs font-medium uppercase tracking-wide text-zinc-400 ${getCalendarDayColumnDividerClass(dayIndex, CALENDAR_WEEKDAY_LABELS.length)}`}
            >
              {label}
            </div>
          ))}
        </div>

        <div className={CALENDAR_GRID_SCROLL_CLASS}>
          <div
            className="grid grid-cols-7"
            style={{
              gridTemplateRows: `repeat(${weekCount}, minmax(${rowMinHeightPx}px, auto))`,
            }}
          >
            {visibleDays.map((day, dayIndex) => {
              const dateKey = toDateKey(day);
              const dayTasks = tasksByDate.get(dateKey) ?? [];
              const isToday = isSameDay(day, today);
              const isFocusedDay = isFocusedWeekDay(day);
              const isDropTarget =
                dropTargetDateKey === dateKey ||
                externalDropTargetDateKey === dateKey;
              const maxVisibleTasks = 3;

              return (
                <div
                  key={dateKey}
                  data-calendar-day={dateKey}
                  role="button"
                  tabIndex={0}
                  onClick={(event) => handleDayClick(event, day)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      handleDayClick(event, day);
                    }
                  }}
                  className={`h-full border-b border-zinc-200 p-2 text-left transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900/60 ${getMultiWeekDayColumnDividerClass(dayIndex, visibleDays, isFocusedWeekDay)} ${
                    isDropTarget
                      ? "bg-blue-50 ring-1 ring-inset ring-blue-400 dark:bg-blue-950/30 dark:ring-blue-500"
                      : isFocusedDay
                          ? `${SELECTED_WEEK_DAY_COLUMN_CLASS} rounded-t-[8px]`
                          : "bg-white dark:bg-zinc-950"
                  }`}
                >
                  <span
                    className={`inline-flex size-7 items-center justify-center rounded-full text-sm ${
                      isToday
                        ? CALENDAR_TODAY_DATE_CIRCLE_CLASS
                        : " text-zinc-700 dark:text-zinc-200"
                    }`}
                  >
                    {day.getDate()}
                  </span>

                  <div className="mt-1 space-y-0.5">
                    {dayTasks.slice(0, maxVisibleTasks).map((task) => (
                      <CalendarTaskHoverButton
                        key={getCalendarTaskKey(task)}
                        task={task}
                        onClick={(event) => {
                          event.stopPropagation();
                          handleCalendarTaskClick(event, task, day);
                        }}
                        onPointerDown={(event) => {
                          event.stopPropagation();
                          handleCalendarTaskPointerDown(event, task, day);
                        }}
                        className={`block w-full truncate rounded-[10px] py-0.5 pr-2 pl-3 text-left transition-colors touch-none ${
                          onSetTaskDueDate
                            ? "cursor-move"
                            : ""
                        } ${calendarTaskItemClassName(
                          task.id === selectedTaskId,
                          task.recurrenceRule,
                          now !== null &&
                            isCalendarTaskPastForDisplay(day, now, task),
                        )}`}
                        style={getCalendarTaskItemStyle(
                          task.priority,
                          task.calendarColor,
                          calendarTaskDefaultColor,
                          getCalendarTaskPastStyleOptions(
                            task,
                            now !== null &&
                              isCalendarTaskPastForDisplay(day, now, task),
                          ),
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-0.5">
                          <span className="min-w-0 flex-1 truncate">{task.name}</span>
                          <CalendarTaskPriorityFlag priority={task.priority} />
                        </span>
                      </CalendarTaskHoverButton>
                    ))}
                    {dayTasks.length > maxVisibleTasks && (
                      <span className="block px-1 text-[11px] text-zinc-400">
                        +{dayTasks.length - maxVisibleTasks} more
                      </span>
                    )}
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
