import type { CSSProperties } from "react";
import {
  appendCalendarTaskTitleColorVars,
  getCalendarTaskColorItemStyle,
  getCalendarTaskTimeColorFromBackground,
} from "@/lib/calendar-task-colors";
import { getCalendarTaskDefaultColor } from "@/lib/calendar-task-default-color";
import { formatHourLabelForDisplay } from "@/lib/display-time-format";
import { mixHexWithWhite, normalizeHexColor } from "@/lib/sidebar-background-types";
import type { TimeFormatPreference } from "@/lib/time-format-preference";
import { getCalendarTaskDisplayDateKey } from "@/lib/calendar-task-date-key";
import { getTodayDateKey, toDateKey } from "@/lib/task-due-date";
import { normalizeDueTimeMinutes } from "@/lib/task-due-time";
import { parseRecurrenceRule } from "@/lib/task-recurrence";

export const CALENDAR_TASK_FONT_CLASS = "calendar-task-font-size";
export const CALENDAR_TASK_ITEM_CLASS = "calendar-task-item";
export const CALENDAR_TASK_BACKGROUND_CLASS = "calendar-task-item-background";
export const CALENDAR_TASK_TITLE_TEXT_CLASS = "calendar-task-item-text";
export const CALENDAR_TASK_TIME_TEXT_CLASS = "calendar-task-time-text";

export const CALENDAR_WEEKDAY_LABELS = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
] as const;

export function getCalendarMondayFirstDayIndex(date: Date) {
  return (date.getDay() + 6) % 7;
}

export function getCalendarWeekStart(date: Date) {
  const normalized = new Date(date);
  normalized.setHours(12, 0, 0, 0);
  const mondayOffset = getCalendarMondayFirstDayIndex(normalized);

  return new Date(
    normalized.getFullYear(),
    normalized.getMonth(),
    normalized.getDate() - mondayOffset,
  );
}

function calendarLayoutStartOfDay(date: Date) {
  const normalized = new Date(date);
  normalized.setHours(0, 0, 0, 0);
  return normalized;
}

/** Monday–Sunday week that contains `referenceDay`. */
export function isCalendarDateInSameWeek(day: Date, referenceDay: Date) {
  const dayStart = calendarLayoutStartOfDay(day);
  const weekStart = calendarLayoutStartOfDay(getCalendarWeekStart(referenceDay));
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);

  const startMs = weekStart.getTime();
  const endMs = weekEnd.getTime();
  const dayMs = dayStart.getTime();

  return dayMs >= startMs && dayMs <= endMs;
}

/** Multi-week grids show weeks forward from the week that contains `today`. */
export function getCalendarMultiWeekRangeStart(
  weekCount: number,
  today: Date,
  focusDate: Date,
): Date {
  if (weekCount <= 1) {
    return getCalendarWeekStart(focusDate);
  }

  return getCalendarWeekStart(today);
}

export function getCalendarWeekdayLabel(
  date: Date,
  labels: readonly string[] = CALENDAR_WEEKDAY_LABELS,
) {
  return labels[getCalendarMondayFirstDayIndex(date)];
}

export const CALENDAR_ALL_DAY_ROW_HEIGHT_PX = 54;
export const CALENDAR_ALL_DAY_ROW_HEIGHT_TALL_GRID_PX = 61;
/** When timed grid content height exceeds this, use the taller all-day row. */
export const CALENDAR_TIMED_GRID_TALL_HEIGHT_THRESHOLD_PX = 750;
export const CALENDAR_ALL_DAY_ROW_MIN_HEIGHT_PX = CALENDAR_ALL_DAY_ROW_HEIGHT_PX;
export const CALENDAR_ALL_DAY_ROW_MAX_HEIGHT_PX =
  CALENDAR_ALL_DAY_ROW_HEIGHT_TALL_GRID_PX;
export const CALENDAR_HOUR_COLUMN_WIDTH_PX = 49;
export const CALENDAR_ALL_DAY_CELL_PADDING_CLASS =
  "pt-1.5 pr-[7px] pb-1.5 pl-1.5";
export const CALENDAR_ALL_DAY_TASK_HEIGHT_PX = 19;
export const CALENDAR_ALL_DAY_TASK_STACK_HEIGHT_PX = 24;
export const CALENDAR_ALL_DAY_TASK_STACK_GAP_PX = 4;
/** Vertical padding from `pt-1.5` + `pb-1.5` on all-day cells. */
export const CALENDAR_ALL_DAY_CELL_VERTICAL_PADDING_PX = 12;

export function getCalendarTimedGridContentHeightPx(
  hourHeightPx: number,
  hourCount: number,
) {
  if (!Number.isFinite(hourHeightPx) || !Number.isFinite(hourCount)) {
    return 0;
  }

  return Math.max(0, hourHeightPx * hourCount);
}

export function getCalendarAllDayRowHeightPx(
  _maxStackedItemCount = 1,
  options?: { timedGridHeightPx?: number },
) {
  const timedGridHeightPx = options?.timedGridHeightPx;
  if (
    timedGridHeightPx !== undefined &&
    timedGridHeightPx > CALENDAR_TIMED_GRID_TALL_HEIGHT_THRESHOLD_PX
  ) {
    return CALENDAR_ALL_DAY_ROW_HEIGHT_TALL_GRID_PX;
  }

  return CALENDAR_ALL_DAY_ROW_HEIGHT_PX;
}

export function getCalendarAllDayCellSlotCount(
  taskCount: number,
  options?: {
    internalDropPreview?: boolean;
    externalDropPreview?: boolean;
  },
) {
  return (
    taskCount +
    (options?.internalDropPreview ? 1 : 0) +
    (options?.externalDropPreview ? 1 : 0)
  );
}

export function getCalendarAllDayCellContentHeightPx(
  slotCount: number,
  rowHeightPx = CALENDAR_ALL_DAY_ROW_HEIGHT_PX,
) {
  if (slotCount <= 0) {
    return rowHeightPx;
  }

  return (
    CALENDAR_ALL_DAY_CELL_VERTICAL_PADDING_PX +
    slotCount * CALENDAR_ALL_DAY_TASK_STACK_HEIGHT_PX +
    (slotCount - 1) * CALENDAR_ALL_DAY_TASK_STACK_GAP_PX
  );
}

export function calendarAllDayCellHasOverflowingTasks(
  slotCount: number,
  rowHeightPx = CALENDAR_ALL_DAY_ROW_HEIGHT_PX,
) {
  return getCalendarAllDayCellContentHeightPx(slotCount, rowHeightPx) > rowHeightPx;
}

export function calendarAllDayLabelCellClassName(extra = "") {
  return `flex items-center justify-center text-center ${CALENDAR_ALL_DAY_CELL_PADDING_CLASS} text-[11px] text-zinc-400 ${extra}`.trim();
}

export const CALENDAR_ALL_DAY_CELL_CONTENT_CLASS =
  "calendar-all-day-cell-content flex min-w-0 w-full flex-col items-stretch gap-1";

export function calendarAllDayCellClassName(extra = "") {
  return `calendar-all-day-cell overflow-x-hidden overflow-y-hidden ${CALENDAR_ALL_DAY_CELL_PADDING_CLASS} ${extra}`.trim();
}

/** Repeating tasks — title-only hover font bump (see globals.css). */
export const CALENDAR_TASK_ITEM_RECURRING_CLASS =
  "calendar-task-item--recurring";

/** Past occurrences of repeating tasks (calendar grid desaturation). */
export const CALENDAR_TASK_ITEM_RECURRING_PAST_CLASS =
  "calendar-task-item--recurring-past";

export function calendarAllDayTaskClassName(
  selected = false,
  draggable = false,
  recurrenceRule?: string | null,
  pastOccurrence = false,
) {
  return `flex h-[24px] w-full shrink-0 items-center truncate rounded-[10px] px-[5px] text-left leading-none transition-colors ${
    draggable ? "cursor-move touch-none" : ""
  } ${calendarTaskItemClassName(selected, recurrenceRule, pastOccurrence)}`;
}

export function calendarAllDayDraftClassName() {
  return "flex h-[24px] w-full shrink-0 items-center truncate rounded-[6px] bg-zinc-200/50 px-[5px] text-[11px] text-zinc-400 dark:bg-zinc-700";
}

export function calendarTaskItemClassName(
  selected = false,
  recurrenceRule?: string | null,
  pastOccurrence = false,
) {
  const base = `${CALENDAR_TASK_ITEM_CLASS} ${CALENDAR_TASK_BACKGROUND_CLASS} ${CALENDAR_TASK_TITLE_TEXT_CLASS} ${CALENDAR_TASK_FONT_CLASS}`;
  const withSelected = selected ? `${base} font-medium` : base;
  const isRecurring = Boolean(parseRecurrenceRule(recurrenceRule));
  const recurring = isRecurring ? CALENDAR_TASK_ITEM_RECURRING_CLASS : "";
  const recurringPast =
    pastOccurrence && isRecurring
      ? CALENDAR_TASK_ITEM_RECURRING_PAST_CLASS
      : "";
  return [withSelected, recurring, recurringPast].filter(Boolean).join(" ");
}

const CALENDAR_PAST_TASK_BACKGROUND_BRIGHTNESS_INCREASE = 0.18;
export const CALENDAR_PAST_RECURRING_TASK_BACKGROUND_OPACITY = 0.7;
/** Shorter timed task drawn on top of a longer overlapping one. */
export const CALENDAR_OVERLAP_SHORTER_TASK_BACKGROUND_OPACITY = 0.9;

/** Stacked shorter overlap block width as a fraction of the default column span. */
export const CALENDAR_OVERLAP_STACKED_SHORT_WIDTH_RATIO = 0.85;
const DEFAULT_CALENDAR_TASK_DURATION_MINUTES = 60;

function startOfCalendarDay(date: Date): Date {
  const normalized = new Date(date);
  normalized.setHours(0, 0, 0, 0);
  return normalized;
}

function withPastCalendarTaskBackgroundBrightness(background: string): string {
  return mixHexWithWhite(background, CALENDAR_PAST_TASK_BACKGROUND_BRIGHTNESS_INCREASE);
}

function withHexBackgroundOpacity(background: string, opacity: number): string {
  const normalized = normalizeHexColor(background);
  if (!normalized) return background;

  const alpha = Math.max(0, Math.min(1, opacity));
  const red = Number.parseInt(normalized.slice(1, 3), 16);
  const green = Number.parseInt(normalized.slice(3, 5), 16);
  const blue = Number.parseInt(normalized.slice(5, 7), 16);

  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

export function getCalendarTaskPastStyleOptions(
  task: { recurrenceRule?: string | null },
  past: boolean,
): { past?: boolean; isRecurring?: boolean } {
  if (!past) return {};

  const isRecurring = Boolean(parseRecurrenceRule(task.recurrenceRule));
  return {
    past: true,
    ...(isRecurring ? { isRecurring: true } : {}),
  };
}

export function isCalendarTimedTaskPast(
  day: Date,
  endMinutes: number,
  now: Date,
): boolean {
  const taskDay = startOfCalendarDay(day);
  const today = startOfCalendarDay(now);
  if (taskDay.getTime() < today.getTime()) return true;
  if (taskDay.getTime() > today.getTime()) return false;

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  return endMinutes <= currentMinutes;
}

export function isCalendarAllDayTaskPast(day: Date, now: Date): boolean {
  const taskDay = startOfCalendarDay(day);
  const today = startOfCalendarDay(now);
  return taskDay.getTime() < today.getTime();
}

/** Repeating tasks: desaturate only on calendar dates before today (yesterday and earlier). */
export function isCalendarOccurrenceDateKeyBeforeToday(
  occurrenceDateKey: string,
  now: Date,
): boolean {
  return occurrenceDateKey < getTodayDateKey(now);
}

export function isCalendarRecurringPastOccurrence(
  occurrenceDateKey: string,
  now: Date,
): boolean {
  return isCalendarOccurrenceDateKeyBeforeToday(occurrenceDateKey, now);
}

function getCalendarTaskOccurrenceDateKeyForDisplay(
  task: {
    dueDate?: string | null;
    calendarOccurrenceDateKey?: string;
  },
  day: Date,
): string {
  return (
    getCalendarTaskDisplayDateKey(task) ?? toDateKey(startOfCalendarDay(day))
  );
}

export function isCalendarTaskPastForDisplay(
  day: Date,
  now: Date,
  task: {
    recurrenceRule?: string | null;
    dueDate?: string | null;
    calendarOccurrenceDateKey?: string;
    dueTimeMinutes?: number | null;
    dueDurationMinutes?: number | null;
  },
): boolean {
  if (parseRecurrenceRule(task.recurrenceRule)) {
    return isCalendarRecurringPastOccurrence(
      getCalendarTaskOccurrenceDateKeyForDisplay(task, day),
      now,
    );
  }
  return isCalendarTaskPast(day, now, task);
}

export function isCalendarTaskPast(
  day: Date,
  now: Date,
  task: {
    dueTimeMinutes?: number | null;
    dueDurationMinutes?: number | null;
  },
): boolean {
  const normalizedStart = normalizeDueTimeMinutes(task.dueTimeMinutes);
  if (normalizedStart != null) {
    const duration =
      task.dueDurationMinutes && task.dueDurationMinutes > 0
        ? task.dueDurationMinutes
        : DEFAULT_CALENDAR_TASK_DURATION_MINUTES;
    return isCalendarTimedTaskPast(day, normalizedStart + duration, now);
  }

  return isCalendarAllDayTaskPast(day, now);
}

/** Month grid: recurring occurrences outside the week of “today”. */
export const CALENDAR_MONTH_OUT_OF_WEEK_RECURRING_BRIGHTEN = 0.3;

export function getCalendarMonthTaskItemStyleOptions(
  task: {
    recurrenceRule?: string | null;
    dueDate?: string | null;
    calendarOccurrenceDateKey?: string;
    dueTimeMinutes?: number | null;
    dueDurationMinutes?: number | null;
  },
  day: Date,
  today: Date,
  now: Date | null,
): { past?: boolean; brightenBy?: number; isRecurring?: boolean } {
  const isRecurring = Boolean(parseRecurrenceRule(task.recurrenceRule));
  const past =
    now !== null &&
    (isRecurring
      ? isCalendarRecurringPastOccurrence(
          getCalendarTaskOccurrenceDateKeyForDisplay(task, day),
          now,
        )
      : isCalendarTaskPast(day, now, task));
  const brightenBy =
    isRecurring && !past && !isCalendarDateInSameWeek(day, today)
      ? CALENDAR_MONTH_OUT_OF_WEEK_RECURRING_BRIGHTEN
      : undefined;

  return {
    ...(past ? { past: true, ...(isRecurring ? { isRecurring: true } : {}) } : {}),
    ...(brightenBy ? { brightenBy } : {}),
  };
}

export function getCalendarTaskItemStyle(
  _priority: number | null | undefined,
  calendarColor?: string | null,
  defaultCalendarColor?: string | null,
  options?: {
    past?: boolean;
    brightenBy?: number;
    isRecurring?: boolean;
    backgroundOpacity?: number;
  },
): CSSProperties | undefined {
  const style =
    getCalendarTaskColorItemStyle(calendarColor) ??
    getCalendarTaskColorItemStyle(
      defaultCalendarColor ?? getCalendarTaskDefaultColor(),
    );
  if (!style) return style;

  if (
    !options?.past &&
    !options?.brightenBy &&
    options?.backgroundOpacity == null
  ) {
    return style;
  }

  const background =
    typeof style.backgroundColor === "string"
      ? style.backgroundColor
      : undefined;
  if (!background) return style;

  let solidBackground = background;
  if (options.past && !options.isRecurring) {
    solidBackground = withPastCalendarTaskBackgroundBrightness(solidBackground);
  }
  if (options.brightenBy && options.brightenBy > 0) {
    solidBackground = mixHexWithWhite(solidBackground, options.brightenBy);
  }

  let displayBackground = solidBackground;
  if (options.past && options.isRecurring) {
    displayBackground = withHexBackgroundOpacity(
      solidBackground,
      CALENDAR_PAST_RECURRING_TASK_BACKGROUND_OPACITY,
    );
  }
  if (options.backgroundOpacity != null) {
    displayBackground = withHexBackgroundOpacity(
      solidBackground,
      options.backgroundOpacity,
    );
  }

  return appendCalendarTaskTitleColorVars(
    {
      ...style,
      backgroundColor: displayBackground,
      ["--calendar-task-item-background" as string]: displayBackground,
      ["--calendar-task-title-source-color" as string]: solidBackground,
      ["--calendar-task-time-color" as string]:
        getCalendarTaskTimeColorFromBackground(solidBackground),
    },
    solidBackground,
  );
}

export function calendarTaskSecondaryTextClassName() {
  return CALENDAR_TASK_TIME_TEXT_CLASS;
}

export function calendarTaskTimeRangeClassName(extra = "") {
  return `shrink-0 leading-none ${CALENDAR_TASK_TIME_TEXT_CLASS} ${extra}`.trim();
}

export function getCalendarShellClassName(
  _fullWidth = true,
  _maxWidthClass?: string,
) {
  return "flex h-full w-full min-h-0 flex-col";
}

export const CALENDAR_VIEW_WRAPPER_CLASS = "flex min-h-0 flex-1 flex-col";
export const CALENDAR_DAY_GRID_MAX_WIDTH_PX = 950;
export const CALENDAR_DAY_GRID_CENTERED_CLASS =
  "mx-auto w-full max-w-[950px]";
export const CALENDAR_VIEW_SURFACE_CLASS =
  "flex min-h-0 flex-1 flex-col overflow-hidden bg-white dark:bg-zinc-950 ml-1";

/** Week/day grid surface: drop extra left inset when the panel spans full width. */
export function getCalendarViewSurfaceClassName(fullWidth = false) {
  const base =
    "flex min-h-0 flex-1 flex-col overflow-hidden bg-white dark:bg-zinc-950";
  return fullWidth ? `${base} min-w-0` : `${base} ml-1`;
}

/** Timed grid scroll: fit-width adds min-w-0 so the grid fills a wide panel. */
export function getCalendarTimedGridScrollClassName(fullWidth = false) {
  return fullWidth
    ? `${CALENDAR_TIMED_GRID_SCROLL_CLASS} calendar-grid-scroll--fit-width min-w-0 w-full`
    : CALENDAR_TIMED_GRID_SCROLL_CLASS;
}
/** Sticky offset for all-day rows sitting below day headers in week view. */
export const CALENDAR_WEEK_HEADER_HEIGHT_PX = 62;
export const CALENDAR_WEEK_HEADER_STICKY_CLASS = "sticky top-0 z-30 bg-white dark:bg-zinc-950";
export const CALENDAR_WEEK_ALLDAY_STICKY_CLASS =
  "calendar-all-day-sticky-row sticky z-20 bg-white dark:bg-zinc-950";
/** Sticky offset for all-day rows sitting below day headers in multi-day view. */
export const CALENDAR_DAYS_HEADER_HEIGHT_PX = 62;
export const CALENDAR_DAYS_HEADER_STICKY_CLASS =
  "sticky top-0 z-30 bg-white dark:bg-zinc-950";
export const CALENDAR_DAYS_ALLDAY_STICKY_CLASS =
  "calendar-all-day-sticky-row sticky z-20 bg-white dark:bg-zinc-950";
export const CALENDAR_GRID_SCROLL_CLASS =
  "calendar-grid-scroll min-h-0 flex-1 overflow-auto mb-[40px]";

/** Month grid day cells: many stacked tasks scroll inside the cell. */
export const CALENDAR_MONTH_CELL_TASKS_SCROLL_CLASS =
  "calendar-month-cell-tasks-scroll";

export const KANBAN_BOARD_SCROLL_CLASS =
  "kanban-board-scroll min-h-0 min-w-0 w-full flex-1 overflow-x-auto overflow-y-hidden";
export const CALENDAR_TIMED_GRID_SCROLL_CLASS = CALENDAR_GRID_SCROLL_CLASS;

export const CALENDAR_DAY_COLUMN_DIVIDER_CLASS =
  "border-r border-zinc-200 dark:border-zinc-800";

export const CALENDAR_MONTH_CELL_BORDER_CLASS =
  "border-b border-[#E4E7EA] dark:border-zinc-800";

export const CALENDAR_MONTH_COLUMN_DIVIDER_CLASS =
  "border-r border-[#E4E7EA] dark:border-zinc-800";

export function getCalendarMonthDayColumnDividerClass(
  dayIndex: number,
  dayCount: number,
) {
  return dayIndex < dayCount - 1
    ? CALENDAR_MONTH_COLUMN_DIVIDER_CLASS
    : "";
}

export const CALENDAR_MONTH_SELECTED_CELL_CLASS = "bg-[#f6f6f9]";

export const CALENDAR_HOUR_COLUMN_DIVIDER_CLASS =
  "border-r border-zinc-200 dark:border-zinc-800";

export function formatCalendarHourLabel(
  hour: number,
  preference?: TimeFormatPreference,
) {
  return formatHourLabelForDisplay(hour, preference);
}

export function shouldShowCalendarHourLabel(hour: number) {
  return hour !== 0;
}

export function getCalendarTimedGridTemplateColumns(dayCount: number) {
  return `${CALENDAR_HOUR_COLUMN_WIDTH_PX}px repeat(${dayCount}, minmax(0, 1fr))`;
}

export function getCalendarSingleDayGridTemplateColumns() {
  return `${CALENDAR_HOUR_COLUMN_WIDTH_PX}px minmax(0, 1fr)`;
}

export function calendarHourLabelCellClassName(extra = "") {
  return `relative text-[11px] leading-none tabular-nums text-zinc-400 dark:text-zinc-500 ${extra}`.trim();
}

export function calendarHourLabelClassName(extra = "") {
  return `absolute w-[32px] flex justify-end items-center right-[11px] top-0 -translate-y-1/2 bg-white px-0 dark:bg-zinc-950 ${extra}`.trim();
}

export function getCalendarDayColumnDividerClass(
  dayIndex: number,
  dayCount: number,
) {
  return dayIndex < dayCount - 1 ? CALENDAR_DAY_COLUMN_DIVIDER_CLASS : "";
}

export const CALENDAR_TODAY_DATE_CIRCLE_CLASS =
  "bg-[#7483CD] text-white";
  // "bg-[#7782BA] text-white";

/** Base month day number color (#b2b6bf) darkened by 15%. */
export const CALENDAR_CURRENT_MONTH_DAY_NUMBER_CLASS =
  "font-medium text-[#414A66] dark:text-zinc-100";

/** Outside-month day number color (#a1a1aa) brightened by 15%. */
export const CALENDAR_FOLLOWING_MONTH_DAY_NUMBER_CLASS = "text-[#afafb7]";

/** Horizontal placement for timed tasks inside a day column. */
export const CALENDAR_TASK_TIMED_COLUMN_INSET_CLASS =
  "calendar-task-timed-column-inset";
