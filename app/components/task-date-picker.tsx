"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import {
  BiChevronDown,
  BiChevronLeft,
  BiChevronRight,
  BiTimeFive,
} from "react-icons/bi";
import {
  AlarmClock,
  CalendarPlus,
  Check,
  Clock,
  Repeat,
  Sofa,
  Sparkles,
  Sun,
  Sunrise,
} from "lucide-react";
import {
  APP_HOVER_TOOLTIP_ABOVE_END,
  APP_HOVER_TOOLTIP_ABOVE_START,
} from "@/lib/app-hover-tooltip-classes";
import { getNextWeekendSaturdayDate } from "@/lib/task-due-date";
import {
  formatDueTimeLabel,
  formatDurationInputText,
  generateTimeListOptions,
  DEFAULT_TIME_PICKER_DURATION_MINUTES,
  isPresetDurationMinutes,
  normalizeDueDurationMinutes,
  normalizeDueTimeMinutes,
  normalizeDueTimeZone,
  parseTypedDuration,
  parseTypedTime,
  TIME_PICKER_DURATION_OPTIONS,
  TIME_PRESETS,
  type TaskDueTime,
} from "@/lib/task-due-time";
import { formatDueTimeRangeForDisplay } from "@/lib/display-time-format";
import { useTimeFormatPreference } from "@/lib/time-format-settings";
import {
  formatRecurrenceLabel,
  getRecurrenceMenuSelectionId,
  getRecurringOccurrenceDateKeys,
  parseRecurrenceRule,
  RECURRENCE_MENU_OPTIONS,
  type TaskRecurrenceRule,
} from "@/lib/task-recurrence";
import {
  formatReminderLabel,
  getReminderMenuSelectionId,
  REMINDER_CLEAR_MENU_ID,
  REMINDER_MENU_ENTRIES,
  type TaskReminderOptionId,
} from "@/lib/task-reminder";
import {
  PICKER_ACCENT,
  PICKER_ACCENT_SOFT,
  PICKER_BORDER,
  PICKER_DURATION_SCROLL_THUMB,
  PICKER_DURATION_SCROLL_THUMB_DARK,
  PICKER_DURATION_SCROLL_THUMB_HOVER,
  PICKER_DURATION_SCROLL_TRACK,
  PICKER_DURATION_SCROLL_TRACK_DARK,
  PICKER_FOOTER_BUTTON_BORDER,
  PICKER_FOOTER_BUTTON_EMPTY_BG,
  PICKER_FOREGROUND,
  PICKER_MUTED,
  PICKER_MUTED_FG,
  PICKER_POPOVER_SHADOW,
  PICKER_WEEKEND,
  TASK_DATE_PICKER_DESIGN_HEIGHT,
  TASK_DATE_PICKER_DESIGN_WIDTH,
  TASK_DATE_PICKER_GAP,
  TASK_DATE_PICKER_HEIGHT,
  TASK_DATE_PICKER_LIST_PANEL_BESIDE_GAP,
  TASK_DATE_PICKER_LIST_PANEL_DESIGN_WIDTH,
  TASK_DATE_PICKER_LIST_PANEL_HEIGHT,
  TASK_DATE_PICKER_LIST_PANEL_SCALE,
  TASK_DATE_PICKER_LIST_PANEL_SHELL_BORDER_RADIUS_PX,
  TASK_DATE_PICKER_LIST_PANEL_WIDTH,
  TASK_DATE_PICKER_SCALE,
  TASK_DATE_PICKER_SHELL_BORDER_COLOR,
  TASK_DATE_PICKER_SHELL_BORDER_RADIUS_PX,
  TASK_DATE_PICKER_SHELL_BOTTOM_BORDER_RADIUS_PX,
  TASK_DATE_PICKER_TASK_DETAILS_DESIGN_WIDTH,
  TASK_DATE_PICKER_WIDTH,
  TASK_TIME_MENU_BORDER_COLOR,
  TASK_TIME_MENU_BORDER_RADIUS_PX,
  TASK_PICKER_FOOTER_HOVER_CLOSE_DELAY_MS,
  TASK_PICKER_FOOTER_SUBMENU_SCALE,
  TASK_PICKER_FOOTER_SUBMENU_SELECTED_OPTION_BG,
  TASK_PICKER_FOOTER_SUBMENU_VIEWPORT_PADDING_PX,
  TASK_PICKER_QUICK_OPTION_ICON_COLOR,
  TASK_PICKER_QUICK_OPTION_ICON_SIZE_PX,
  TASK_PICKER_RECURRENCE_MENU_ABOVE_NUDGE_DOWN_SCREEN_PX,
  TASK_PICKER_RECURRENCE_MENU_ABOVE_RIGHT_SHIFT_LAYOUT_PX,
  TASK_PICKER_RECURRENCE_MENU_BELOW_NUDGE_LEFT_SCREEN_PX,
  TASK_PICKER_RECURRENCE_MENU_BELOW_NUDGE_UP_SCREEN_PX,
  TASK_PICKER_RECURRENCE_MENU_BELOW_RIGHT_SHIFT_LAYOUT_PX,
  TASK_PICKER_RECURRENCE_MENU_ESTIMATED_HEIGHT_PX,
  TASK_PICKER_RECURRENCE_MENU_FONT_SIZE_PX,
  TASK_PICKER_RECURRENCE_MENU_LEFT_OFFSET_LAYOUT_PX,
  TASK_PICKER_RECURRENCE_MENU_UP_OFFSET_LAYOUT_PX,
  TASK_PICKER_RECURRENCE_MENU_WIDTH_DECREASE_SCREEN_PX,
  TASK_PICKER_REMINDER_MENU_BELOW_GAP_LAYOUT_PX,
  TASK_PICKER_REMINDER_MENU_BELOW_NUDGE_LEFT_SCREEN_PX,
  TASK_PICKER_REMINDER_MENU_BELOW_NUDGE_UP_SCREEN_PX,
  TASK_PICKER_REMINDER_MENU_ESTIMATED_HEIGHT_PX,
  TASK_PICKER_REMINDER_MENU_EXTRA_WIDTH_PX,
  TASK_PICKER_REMINDER_MENU_FONT_SIZE_PX,
  TASK_TIME_MENU_HEIGHT,
  TASK_TIME_MENU_LIST_PANEL_BESIDE_GAP_PX,
  TASK_TIME_MENU_LIST_PANEL_DESIGN_WIDTH,
  TASK_TIME_MENU_LIST_PANEL_INPUT_FONT_PX,
  TASK_TIME_MENU_LIST_PANEL_INPUT_MIN_HEIGHT_PX,
  TASK_TIME_MENU_LIST_PANEL_LEFT_NUDGE_PX,
  TASK_TIME_MENU_LIST_PANEL_TIME_LIST_FONT_PX,
  TASK_TIME_MENU_LIST_PANEL_TIME_LIST_MAX_HEIGHT_PX,
  TASK_TIME_MENU_OFFSET,
  TASK_TIME_MENU_RIGHT_SHIFT_PX,
  TASK_TIME_MENU_TOP_SHIFT_PX,
  type TaskDatePickerDevPinnedPanels,
} from "@/lib/task-date-picker-tokens";
import { disarmTaskDatePickerHoverDismiss } from "@/lib/task-date-picker-hover-zone";
type TaskDueTimeSaveOptions = {
  keepOpen?: boolean;
};

type TaskDatePickerProps = {
  dueDate: string | null;
  dueTimeMinutes?: number | null;
  dueDurationMinutes?: number | null;
  dueTimeZone?: string | null;
  recurrenceRule?: string | null;
  onSelectDate: (dateValue: string | null) => void;
  onSaveDueTime?: (dueTime: TaskDueTime, options?: TaskDueTimeSaveOptions) => void;
  onSaveRecurrence?: (
    rule: TaskRecurrenceRule | null,
  ) => void | Promise<void>;
  onRecurrenceMenuOpenChange?: (open: boolean) => void;
  onReminderMenuOpenChange?: (open: boolean) => void;
  onTimeMenuOpenChange?: (open: boolean) => void;
  reminderOptionId?: TaskReminderOptionId | null;
  onSaveReminder?: (optionId: TaskReminderOptionId | null) => void;
  /** Clears date, time, and related schedule fields (preferred over separate callbacks). */
  onClearDateAndTime?: () => void | Promise<void>;
  onDateInputFocusChange?: (focused: boolean) => void;
  /** Clears parent hover-dismiss timers so the shell stays open after picking a date. */
  onKeepPickerOpen?: () => void;
  /** Called when the user confirms with Done (e.g. to close a floating picker). */
  onDone?: () => void;
  className?: string;
  /** Task list row / add-task popover — 12% smaller than the default picker scale. */
  compactForTaskList?: boolean;
  /** Additional horizontal offset for the time submenu portal (task detail layout). */
  timeMenuExtraRightOffsetPx?: number;
  /** Task details panel — 12% more transparent frosted chrome (date + time menus). */
  fromTaskDetails?: boolean;
  /** Calendar task modal — frosted chrome 15% brighter than task-details picker. */
  fromCalendarTaskModal?: boolean;
  /** Default false — hover-opened pickers should not grab focus (allows dismiss on mouse leave). */
  autoFocusDateInput?: boolean;
  /** Development lab only — keeps sub-panels open without hover. Ignored in production. */
  devPinnedPanels?: TaskDatePickerDevPinnedPanels;
};

export {
  TASK_DATE_PICKER_WIDTH,
  TASK_DATE_PICKER_GAP,
  TASK_DATE_PICKER_LIST_PANEL_BESIDE_GAP,
  TASK_DATE_PICKER_HEIGHT,
  TASK_DATE_PICKER_LIST_PANEL_WIDTH,
  TASK_DATE_PICKER_LIST_PANEL_HEIGHT,
} from "@/lib/task-date-picker-tokens";

export type { TaskDatePickerDevPinnedPanels } from "@/lib/task-date-picker-tokens";

export { TASK_DATE_PICKER_HOVER_BUFFER_PX } from "@/lib/task-date-picker-hover-zone";

export const TASK_DATE_PICKER_DATE_INPUT_SELECTOR =
  "[data-task-date-picker-date-input]";

export function isTaskDatePickerDateInputFocused(): boolean {
  const active = document.activeElement;
  return (
    active instanceof HTMLElement &&
    Boolean(active.closest(TASK_DATE_PICKER_DATE_INPUT_SELECTOR))
  );
}

export function blurTaskDatePickerDateInput() {
  const active = document.activeElement;
  if (
    active instanceof HTMLElement &&
    active.matches(TASK_DATE_PICKER_DATE_INPUT_SELECTOR)
  ) {
    active.blur();
  }
}

type TaskTimeMenuPositionOptions = {
  extraRightOffsetPx?: number;
  compactForTaskList?: boolean;
  menuZoom?: number;
};

function computeTaskTimeMenuPosition(
  anchor: HTMLElement,
  menuHeight = TASK_TIME_MENU_HEIGHT,
  options: TaskTimeMenuPositionOptions = {},
) {
  const {
    extraRightOffsetPx = 0,
    compactForTaskList = false,
    menuZoom = TASK_DATE_PICKER_SCALE,
  } = options;
  const viewportPadding = 8;
  const menuWidth = TASK_DATE_PICKER_DESIGN_WIDTH * menuZoom;

  if (compactForTaskList) {
    const pickerRoot = anchor.closest<HTMLElement>(
      "[data-task-date-picker-root]",
    );
    const pickerRect =
      pickerRoot?.getBoundingClientRect() ?? anchor.getBoundingClientRect();
    const anchorRect = anchor.getBoundingClientRect();
    const gap = TASK_TIME_MENU_LIST_PANEL_BESIDE_GAP_PX;

    let left =
      pickerRect.right + gap + TASK_TIME_MENU_LIST_PANEL_LEFT_NUDGE_PX;
    let top = anchorRect.top + anchorRect.height / 2 - menuHeight / 2;

    if (left + menuWidth > window.innerWidth - viewportPadding) {
      left =
        pickerRect.left -
        menuWidth -
        gap +
        TASK_TIME_MENU_LIST_PANEL_LEFT_NUDGE_PX;
    }

    left = Math.max(
      viewportPadding,
      Math.min(left, window.innerWidth - menuWidth - viewportPadding),
    );

    top = Math.max(
      viewportPadding,
      Math.min(top, window.innerHeight - menuHeight - viewportPadding),
    );

    return { top, left };
  }

  const rect = anchor.getBoundingClientRect();
  const gap = TASK_TIME_MENU_OFFSET;

  let left =
    rect.right + gap + TASK_TIME_MENU_RIGHT_SHIFT_PX + extraRightOffsetPx;
  let top = rect.top + rect.height / 2 - menuHeight / 2;

  if (left + menuWidth > window.innerWidth - viewportPadding) {
    left = rect.left - menuWidth - gap;
  }

  left = Math.max(
    viewportPadding,
    Math.min(left, window.innerWidth - menuWidth - viewportPadding),
  );

  top += TASK_TIME_MENU_TOP_SHIFT_PX;

  top = Math.max(
    viewportPadding,
    Math.min(top, window.innerHeight - menuHeight - viewportPadding),
  );

  return { top, left };
}

export function computeTaskDatePickerMenuPosition(
  anchor: HTMLElement,
  options?: {
    align?: "left" | "right" | "center";
    placementBounds?: { top: number; bottom: number };
    menuHeight?: number;
  },
) {
  const rect = anchor.getBoundingClientRect();
  const viewportPadding = 8;
  const menuHeight = options?.menuHeight ?? TASK_DATE_PICKER_HEIGHT;
  let left: number;
  if (options?.align === "right") {
    left = rect.right - TASK_DATE_PICKER_WIDTH;
  } else if (options?.align === "center") {
    left = rect.left + rect.width / 2 - TASK_DATE_PICKER_WIDTH / 2;
  } else {
    left = rect.left;
  }

  left = Math.max(
    viewportPadding,
    Math.min(
      left,
      window.innerWidth - TASK_DATE_PICKER_WIDTH - viewportPadding,
    ),
  );

  const belowTop = rect.bottom + TASK_DATE_PICKER_GAP;
  let top = belowTop;

  if (options?.placementBounds) {
    const bounds = options.placementBounds;
    const fitsBelowInPanel = belowTop + menuHeight <= bounds.bottom;

    if (!fitsBelowInPanel) {
      top = rect.top - menuHeight - TASK_DATE_PICKER_GAP;
      if (top < bounds.top) {
        top = Math.max(
          bounds.top,
          Math.min(belowTop, bounds.bottom - menuHeight),
        );
      }
    }
  }

  top = Math.max(
    viewportPadding,
    Math.min(top, window.innerHeight - menuHeight - viewportPadding),
  );

  return {
    top,
    left,
  };
}

const WEEKDAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"];

function getMondayFirstWeekdayIndex(date: Date) {
  return (date.getDay() + 6) % 7;
}

function startOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(12, 0, 0, 0);
  return next;
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return startOfDay(next);
}

function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function toDateValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function fromDateValue(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : startOfDay(date);
}

function isPastDay(day: Date, today: Date) {
  return toDateValue(day) < toDateValue(today);
}

type DateInputFormat = "european" | "american";

const DATE_FORMAT_OPTIONS: {
  value: DateInputFormat;
  label: string;
  placeholder: string;
  example: string;
}[] = [
  {
    value: "european",
    label: "dd/mm/yyyy",
    placeholder: "next monday or dd/mm/yyyy ",
    example: "07/05/2026 or 15.09.2026",
  },
  {
    value: "american",
    label: "mm/dd/yyyy",
    placeholder: "mm/dd/yyyy",
    example: "07/05/2026",
  },
];

function getDateFormatConfig(format: DateInputFormat) {
  return DATE_FORMAT_OPTIONS.find((option) => option.value === format)!;
}

type ParsedTypedDate = {
  date: Date;
  normalized: string;
};

function formatNormalizedDate(date: Date, format: DateInputFormat) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const year = date.getFullYear();
  return format === "european"
    ? `${day}/${month}/${year}`
    : `${month}/${day}/${year}`;
}

function parseOrderedDateParts(
  first: number,
  second: number,
  year: number,
  format: DateInputFormat,
) {
  if (first > 12) {
    return buildDate(year, second, first);
  }

  if (second > 12) {
    return buildDate(year, first, second);
  }

  if (format === "european") {
    return buildDate(year, second, first);
  }

  return buildDate(year, first, second);
}

function normalizeYear(year: number) {
  if (year < 100) {
    return 2000 + year;
  }
  return year;
}

function buildDate(year: number, month: number, day: number) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

function parseNumericDateInput(
  input: string,
  today: Date,
  format: DateInputFormat,
) {
  const trimmed = input.trim();

  const isoMatch = trimmed.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
  if (isoMatch) {
    return buildDate(
      parseInt(isoMatch[1], 10),
      parseInt(isoMatch[2], 10),
      parseInt(isoMatch[3], 10),
    );
  }

  const dottedFullMatch = trimmed.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
  if (dottedFullMatch) {
    return buildDate(
      normalizeYear(parseInt(dottedFullMatch[3], 10)),
      parseInt(dottedFullMatch[2], 10),
      parseInt(dottedFullMatch[1], 10),
    );
  }

  const dottedShortMatch = trimmed.match(/^(\d{1,2})\.(\d{1,2})$/);
  if (dottedShortMatch) {
    return buildDate(
      today.getFullYear(),
      parseInt(dottedShortMatch[2], 10),
      parseInt(dottedShortMatch[1], 10),
    );
  }

  const fullMatch = trimmed.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})$/);
  if (fullMatch) {
    return parseOrderedDateParts(
      parseInt(fullMatch[1], 10),
      parseInt(fullMatch[2], 10),
      normalizeYear(parseInt(fullMatch[3], 10)),
      format,
    );
  }

  const shortMatch = trimmed.match(/^(\d{1,2})[\/-](\d{1,2})$/);
  if (shortMatch) {
    return parseOrderedDateParts(
      parseInt(shortMatch[1], 10),
      parseInt(shortMatch[2], 10),
      today.getFullYear(),
      format,
    );
  }

  return null;
}

function parseTypedDate(
  input: string,
  today: Date,
  format: DateInputFormat,
): ParsedTypedDate | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const lowered = trimmed.toLowerCase();

  if (lowered === "today") {
    return {
      date: today,
      normalized: formatNormalizedDate(today, format),
    };
  }

  if (lowered === "tomorrow") {
    const date = addDays(today, 1);
    return { date, normalized: formatNormalizedDate(date, format) };
  }

  const numericDate = parseNumericDateInput(trimmed, today, format);
  if (numericDate && !isPastDay(numericDate, today)) {
    return {
      date: numericDate,
      normalized: formatNormalizedDate(numericDate, format),
    };
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const date = startOfDay(parsed);
    if (!isPastDay(date, today)) {
      return { date, normalized: formatNormalizedDate(date, format) };
    }
  }

  return null;
}

const PICKER_MONTH_YEAR_HEADING_CLASS =
  "text-base font-semibold text-zinc-800 dark:text-zinc-50";

function formatMonthYear(date: Date) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatPickerCalendarMonthLabel(date: Date) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
  }).format(date);
}

function toPickerCalendarMonthKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth()}`;
}

function pickerCalendarMonthFromKey(key: string) {
  const [yearText, monthIndexText] = key.split("-");
  const year = Number.parseInt(yearText, 10);
  const monthIndex = Number.parseInt(monthIndexText, 10);
  if (!Number.isFinite(year) || !Number.isFinite(monthIndex)) {
    return null;
  }
  return new Date(year, monthIndex, 1, 12, 0, 0, 0);
}

function pickerCalendarMonthKeyFromDateKey(dateKey: string) {
  const date = fromDateValue(dateKey);
  if (!date) return null;
  return toPickerCalendarMonthKey(date);
}

const TASK_DATE_PICKER_TOP_WEEK_ROW_HEIGHT_PX = 42;

function resolvePickerCalendarHeaderMonthFromScroll(
  container: HTMLDivElement,
  viewMonth: Date,
  nextMonth: Date,
): Date {
  const weekdayRow = container.querySelector(".task-date-picker-weekday-row");
  const weekdayHeight =
    weekdayRow instanceof HTMLElement ? weekdayRow.offsetHeight : 44;
  const scrollTop = container.scrollTop;
  const topWeekStart = scrollTop + weekdayHeight;
  const topWeekEnd = topWeekStart + TASK_DATE_PICKER_TOP_WEEK_ROW_HEIGHT_PX;

  const dayButtons = Array.from(
    container.querySelectorAll("[data-task-date-picker-day]"),
  ).filter((node): node is HTMLButtonElement => node instanceof HTMLButtonElement);

  const topWeekButtons = dayButtons.filter((button) => {
    const top = button.offsetTop;
    const bottom = top + button.offsetHeight;
    return bottom > topWeekStart && top < topWeekEnd;
  });

  const viewMonthKey = toPickerCalendarMonthKey(viewMonth);
  const nextMonthKey = toPickerCalendarMonthKey(nextMonth);

  if (topWeekButtons.length > 0) {
    const topWeekMonthKeys = new Set(
      topWeekButtons
        .map((button) =>
          pickerCalendarMonthKeyFromDateKey(
            button.getAttribute("data-task-date-picker-day") ?? "",
          ),
        )
        .filter((key): key is string => Boolean(key)),
    );

    if (topWeekMonthKeys.has(nextMonthKey)) {
      return nextMonth;
    }
    return viewMonth;
  }

  const sections = Array.from(
    container.querySelectorAll("[data-task-date-picker-month-section]"),
  ).filter((node): node is HTMLElement => node instanceof HTMLElement);

  if (sections.length === 0) return viewMonth;

  const activationOffset = weekdayHeight;
  let activeSection = sections[0];

  for (const section of sections) {
    if (section.offsetTop - scrollTop <= activationOffset) {
      activeSection = section;
    }
  }

  const monthKey = activeSection.getAttribute(
    "data-task-date-picker-month-section",
  );
  if (!monthKey) return viewMonth;

  if (monthKey === nextMonthKey) return nextMonth;
  if (monthKey === viewMonthKey) return viewMonth;

  return pickerCalendarMonthFromKey(monthKey) ?? viewMonth;
}

function formatPickerNavMonthLabel(date: Date) {
  return new Intl.DateTimeFormat(undefined, {
    month: "long",
    year: "numeric",
  }).format(date);
}

function TaskDatePickerMonthNavButton({
  direction,
  monthLabel,
  tooltipId,
  disabled,
  onClick,
  children,
}: {
  direction: "previous" | "next";
  monthLabel: string;
  tooltipId: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const tooltipPositionClass =
    direction === "previous"
      ? `${APP_HOVER_TOOLTIP_ABOVE_END} right-0 task-context-menu-tooltip-end`
      : `${APP_HOVER_TOOLTIP_ABOVE_START} left-0 task-context-menu-tooltip-start`;

  return (
    <div className="group/task-date-picker-month-nav relative">
      <button
        type="button"
        aria-label={`Go to ${monthLabel}`}
        aria-describedby={tooltipId}
        disabled={disabled}
        onClick={onClick}
        className="grid size-8 cursor-pointer place-items-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 disabled:opacity-30 disabled:cursor-not-allowed dark:hover:bg-zinc-800"
      >
        {children}
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className={`add-task-date-tooltip pointer-events-none absolute bottom-[calc(100%+6px)] z-50 whitespace-nowrap px-3 py-1.5 text-[13px] font-medium ${tooltipPositionClass}`}
      >
        {monthLabel}
      </span>
    </div>
  );
}

function formatWeekdayShort(date: Date) {
  return new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(date);
}

function formatPickerFooterDate(date: Date) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

function formatPickerFooterLongDate(date: Date) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatPickerSummary(
  selectedDate: Date | null,
  today: Date,
  tomorrow: Date,
  dueTimeMinutes: number | null,
  dueDurationMinutes: number | null,
  timeFormatPreference: import("@/lib/time-format-preference").TimeFormatPreference,
) {
  let dateLabel = "No date";
  if (selectedDate) {
    if (isSameDay(selectedDate, today)) {
      dateLabel = "Today";
    } else if (isSameDay(selectedDate, tomorrow)) {
      dateLabel = "Tomorrow";
    } else {
      dateLabel = formatPickerFooterDate(selectedDate);
    }
  }

  const timeLabel =
    formatDueTimeRangeForDisplay(
      dueTimeMinutes,
      dueDurationMinutes,
      timeFormatPreference,
    ) ?? formatDueTimeLabel(dueTimeMinutes, timeFormatPreference);
  if (timeLabel && selectedDate) {
    return `${dateLabel}, ${timeLabel}`;
  }
  if (timeLabel && !selectedDate) {
    return timeLabel;
  }
  return dateLabel;
}

function getMonthDays(year: number, month: number) {
  const firstOfMonth = new Date(year, month, 1, 12, 0, 0, 0);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const padding = getMondayFirstWeekdayIndex(firstOfMonth);
  const cells: (Date | null)[] = Array.from({ length: padding }, () => null);

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(new Date(year, month, day, 12, 0, 0, 0));
  }

  return cells;
}

function getVisiblePickerCalendarRange(
  viewMonth: Date,
  nextMonth: Date,
  today: Date,
) {
  const monthStart = startOfDay(
    new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1),
  );
  const rangeStart = monthStart > today ? monthStart : today;
  const rangeEnd = startOfDay(
    new Date(nextMonth.getFullYear(), nextMonth.getMonth() + 1, 0),
  );

  return { start: rangeStart, end: rangeEnd };
}

function MonthGrid({
  monthDate,
  today,
  selectedDate,
  recurringDateKeys,
  onSelectDate,
  showHeading = true,
}: {
  monthDate: Date;
  today: Date;
  selectedDate: Date | null;
  recurringDateKeys?: Set<string>;
  onSelectDate: (date: Date) => void;
  showHeading?: boolean;
}) {
  const days = useMemo(
    () => getMonthDays(monthDate.getFullYear(), monthDate.getMonth()),
    [monthDate],
  );

  if (days.length === 0) {
    return null;
  }

  return (
    <div
      className="px-3 pb-2"
      data-task-date-picker-month-section={toPickerCalendarMonthKey(monthDate)}
    >
      {showHeading ? (
        <div
          className={`flex items-center px-1 pb-1 pt-1.5 ${PICKER_MONTH_YEAR_HEADING_CLASS}`}
        >
          {formatPickerCalendarMonthLabel(monthDate)}
        </div>
      ) : null}

      <div className="grid grid-cols-7">
        {days.map((day, index) => {
          if (!day) {
            return <span key={`empty-${index}`} className="h-9" />;
          }

          const isWeekend = day.getDay() === 0 || day.getDay() === 6;
          const isToday = isSameDay(day, today);
          const isSelected = selectedDate ? isSameDay(day, selectedDate) : false;
          const isPast = isPastDay(day, today);
          const dateKey = toDateValue(day);
          const isRecurring = recurringDateKeys?.has(dateKey) ?? false;

          return (
            <button
              key={day.toISOString()}
              type="button"
              disabled={isPast}
              data-task-date-picker-day={dateKey}
              data-task-date-picker-today-cell={isToday ? "" : undefined}
              data-task-date-picker-selected-cell={
                isSelected ? "" : undefined
              }
              onMouseDown={(event) => {
                if (isPast) return;
                event.preventDefault();
              }}
              onClick={() => onSelectDate(day)}
              className={`relative mx-auto my-0.5 grid size-9 place-items-center rounded-full text-sm transition-colors ${
                isSelected
                  ? "cursor-pointer bg-[#5b84b1] font-semibold text-white shadow-sm hover:bg-[#5b84b1]"
                  : isPast
                    ? "cursor-not-allowed text-zinc-400/60"
                    : isToday
                      ? "cursor-pointer bg-[#dbe3eb] font-medium hover:bg-[#e8e8f2] dark:hover:bg-zinc-800"
                      : "cursor-pointer font-medium hover:bg-[#e8e8f2] dark:hover:bg-zinc-800"
              } ${
                isSelected
                  ? ""
                  : isToday
                    ? "text-zinc-700 dark:text-zinc-50"
                    : isPast
                      ? ""
                      : isWeekend
                        ? ""
                        : "text-zinc-700 dark:text-zinc-100"
              }`}
              style={
                isSelected
                  ? { color: "#ffffff" }
                  : !isPast && isWeekend
                    ? { color: PICKER_WEEKEND }
                    : undefined
              }
            >
              {day.getDate()}
              {isRecurring && !isSelected ? (
                <span className="absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-zinc-300" />
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TaskReminderMenu({
  activeReminder,
  disabled,
  isOpen,
  onSelectReminder,
  onOpenChange,
}: {
  activeReminder: TaskReminderOptionId | null;
  disabled?: boolean;
  isOpen: boolean;
  onSelectReminder: (optionId: TaskReminderOptionId | null) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const submenuRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const activeMenuOptionId = getReminderMenuSelectionId(activeReminder);
  const triggerLabel = formatReminderLabel(activeReminder);
  const hasActiveReminder = activeReminder !== null;

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(event: MouseEvent) {
      if (menuRef.current?.contains(event.target as Node)) return;
      onOpenChange(false);
    }

    document.addEventListener("mousedown", handlePointerDown, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown, true);
    };
  }, [isOpen, onOpenChange]);

  function openMenu() {
    if (disabled || isOpen) return;
    onOpenChange(true);
  }

  function closeMenu() {
    if (!isOpen) return;
    onOpenChange(false);
  }

  function scheduleCloseMenu() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }

    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      closeMenu();
    }, TASK_PICKER_FOOTER_HOVER_CLOSE_DELAY_MS);
  }

  function cancelScheduledClose() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function handleSelectOption(menuOptionId: string) {
    if (menuOptionId === REMINDER_CLEAR_MENU_ID) {
      if (!activeReminder) {
        closeMenu();
        return;
      }

      onSelectReminder(null);
      closeMenu();
      return;
    }

    const optionId = menuOptionId as TaskReminderOptionId;
    if (activeReminder === optionId) {
      closeMenu();
      return;
    }

    onSelectReminder(optionId);
    closeMenu();
  }

  return (
    <div
      ref={menuRef}
      className="relative"
      onMouseEnter={() => {
        cancelScheduledClose();
        openMenu();
      }}
      onMouseLeave={() => scheduleCloseMenu()}
    >
      <button
        type="button"
        disabled={disabled}
        aria-label={
          hasActiveReminder ? `Reminder: ${triggerLabel}` : "Reminder"
        }
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onPointerDown={(event) => {
          event.stopPropagation();
        }}
        onClick={() => {
          if (disabled) return;
          if (isOpen) {
            closeMenu();
            return;
          }
          openMenu();
        }}
        className={`flex h-10 w-full items-center gap-2 rounded-full cursor-pointer! border px-3 text-sm transition-colors hover:bg-zinc-50 ${
          disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
        } ${
          hasActiveReminder
            ? "bg-[#e6ebf4]/80 text-zinc-800"
            : "text-zinc-500"
        }`}
        style={{
          borderColor: PICKER_FOOTER_BUTTON_BORDER,
          ...(hasActiveReminder
            ? {}
            : { backgroundColor: PICKER_FOOTER_BUTTON_EMPTY_BG }),
        }}
      >
        <AlarmClock className="size-[17px] shrink-0 text-zinc-600" aria-hidden="true" />
        <span className="flex-1 truncate text-left font-medium text-zinc-700">
          {triggerLabel}
        </span>
        <BiChevronDown
          className={`size-3.5 shrink-0 opacity-60 transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen ? (
        <div
          ref={submenuRef}
          data-task-reminder-submenu
          className="absolute right-0 z-40"
          style={{
            top: `calc(100% + ${TASK_PICKER_REMINDER_MENU_BELOW_GAP_LAYOUT_PX}px - var(--task-picker-reminder-below-nudge-up, 0px))`,
            width:
              "calc(100% + var(--task-picker-reminder-submenu-extra-width, 0px))",
            transform:
              "translate(calc(-1 * var(--task-picker-reminder-below-nudge-left, 0px)), 0)",
          }}
          onPointerDown={(event) => {
            event.stopPropagation();
          }}
        >
          <div
            role="listbox"
            aria-label="Reminder options"
            data-task-picker-footer-submenu-surface
            data-task-reminder-submenu
            className="overflow-hidden"
          >
            {REMINDER_MENU_ENTRIES.map((option) => {
              const isSelected = option.id === activeMenuOptionId;

              return (
                <button
                  key={option.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    handleSelectOption(option.id);
                  }}
                  className={`flex w-full rounded-none pl-4 hover:font-medium! pr-3 py-2 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "font-medium text-zinc-700"
                      : "text-zinc-700 hover:bg-[#eeeef4]"
                  }`}
                  style={{
                    fontSize: `${
                      TASK_PICKER_REMINDER_MENU_FONT_SIZE_PX /
                      TASK_DATE_PICKER_SCALE
                    }px`,
                    ...(isSelected
                      ? {
                          backgroundColor: TASK_PICKER_FOOTER_SUBMENU_SELECTED_OPTION_BG,
                        }
                      : {}),
                  }}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function TaskRecurrenceMenu({
  activeRecurrence,
  disabled,
  isOpen,
  onSaveRecurrence,
  onOpenChange,
}: {
  activeRecurrence: TaskRecurrenceRule | null;
  disabled?: boolean;
  isOpen: boolean;
  onSaveRecurrence: (rule: TaskRecurrenceRule | null) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const submenuRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const suppressHoverOpenUntilLeaveRef = useRef(false);
  const [openBelow, setOpenBelow] = useState(false);
  const menuSelectionId = getRecurrenceMenuSelectionId(activeRecurrence);
  const activeOptionId = menuSelectionId ?? "none";
  const triggerLabel =
    menuSelectionId !== null
      ? (RECURRENCE_MENU_OPTIONS.find((option) => option.id === menuSelectionId)
          ?.label ?? formatRecurrenceLabel(activeRecurrence))
      : formatRecurrenceLabel(activeRecurrence);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(event: MouseEvent) {
      if (menuRef.current?.contains(event.target as Node)) return;
      onOpenChange(false);
    }

    document.addEventListener("mousedown", handlePointerDown, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown, true);
    };
  }, [isOpen, onOpenChange]);

  useLayoutEffect(() => {
    if (!isOpen || !menuRef.current) {
      setOpenBelow(false);
      return;
    }

    const triggerRect = menuRef.current.getBoundingClientRect();
    const menuHeight =
      submenuRef.current?.offsetHeight ??
      TASK_PICKER_RECURRENCE_MENU_ESTIMATED_HEIGHT_PX;
    const padding = TASK_PICKER_FOOTER_SUBMENU_VIEWPORT_PADDING_PX;
    const spaceBelow = window.innerHeight - triggerRect.bottom - padding;
    const spaceAbove = triggerRect.top - padding;

    setOpenBelow(spaceBelow >= menuHeight);
  }, [isOpen, menuSelectionId, activeRecurrence]);

  function openMenu() {
    if (disabled || isOpen || suppressHoverOpenUntilLeaveRef.current) return;
    onOpenChange(true);
  }

  function closeMenu() {
    if (!isOpen) return;
    onOpenChange(false);
  }

  function scheduleCloseMenu() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }

    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      closeMenu();
    }, TASK_PICKER_FOOTER_HOVER_CLOSE_DELAY_MS);
  }

  function cancelScheduledClose() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function finishSelection() {
    suppressHoverOpenUntilLeaveRef.current = true;
    closeMenu();
  }

  function handleSelectOption(optionId: string) {
    const option = RECURRENCE_MENU_OPTIONS.find((entry) => entry.id === optionId);
    if (!option) return;

    if (optionId === "none") {
      if (!activeRecurrence) {
        finishSelection();
        return;
      }

      finishSelection();
      onSaveRecurrence(null);
      return;
    }

    if (menuSelectionId === optionId) {
      finishSelection();
      return;
    }

    finishSelection();
    onSaveRecurrence(option.rule);
  }

  return (
    <div
      ref={menuRef}
      className="relative"
      onMouseEnter={() => {
        cancelScheduledClose();
        openMenu();
      }}
      onMouseLeave={() => {
        suppressHoverOpenUntilLeaveRef.current = false;
        scheduleCloseMenu();
      }}
    >
      <button
        type="button"
        disabled={disabled}
        aria-label="Repeat"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onPointerDown={(event) => {
          event.stopPropagation();
        }}
        onClick={() => {
          if (disabled) return;
          if (isOpen) {
            closeMenu();
            return;
          }
          openMenu();
        }}
        className={`flex h-10 w-full items-center gap-2 cursor-pointer! rounded-full border px-3 text-sm font-medium transition-colors hover:bg-zinc-50 ${
          disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
        } ${
          activeRecurrence
            ? "bg-[#e6ebf4]/80 text-zinc-800"
            : "text-zinc-500"
        }`}
        style={{
          borderColor: PICKER_FOOTER_BUTTON_BORDER,
          ...(activeRecurrence
            ? {}
            : { backgroundColor: PICKER_FOOTER_BUTTON_EMPTY_BG }),
        }}
      >
        <Repeat className="size-[15px] shrink-0 text-zinc-650" strokeWidth={1.5} aria-hidden="true" />
        <span className="flex-1 truncate text-left text-zinc-650">{triggerLabel}</span>
        <BiChevronDown
          className={`size-3.5 shrink-0 opacity-60 transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen ? (
        <div
          ref={submenuRef}
          className={`absolute z-40 ${openBelow ? "" : "right-0"}`}
          style={{
            width:
              "calc(100% - var(--task-picker-recurrence-submenu-width-nudge, 0px))",
            ...(openBelow
              ? {
                  top: `calc(100% + 4px - ${TASK_PICKER_RECURRENCE_MENU_UP_OFFSET_LAYOUT_PX}px)`,
                }
              : {
                  bottom: `calc(100% + 4px + ${TASK_PICKER_RECURRENCE_MENU_UP_OFFSET_LAYOUT_PX}px - var(--task-picker-recurrence-above-nudge-down, 0px))`,
                }),
            right: openBelow
              ? `calc(0px - var(--task-picker-recurrence-submenu-below-right-shift) + ${TASK_PICKER_RECURRENCE_MENU_LEFT_OFFSET_LAYOUT_PX}px)`
              : `calc(0px - var(--task-picker-recurrence-submenu-above-right-shift) + ${TASK_PICKER_RECURRENCE_MENU_LEFT_OFFSET_LAYOUT_PX}px)`,
            transform: openBelow
              ? `scale(${TASK_PICKER_FOOTER_SUBMENU_SCALE}) translate(calc(-1 * var(--task-picker-recurrence-below-nudge-left, 0px)), calc(-1 * var(--task-picker-recurrence-below-nudge-up, 0px)))`
              : `scale(${TASK_PICKER_FOOTER_SUBMENU_SCALE})`,
            transformOrigin: openBelow ? "top right" : "bottom right",
          }}
          onPointerDown={(event) => {
            event.stopPropagation();
          }}
        >
          <div
            role="listbox"
            aria-label="Repeat options"
            data-task-picker-footer-submenu-surface
            data-task-recurrence-submenu
            className="overflow-hidden"
          >
          {RECURRENCE_MENU_OPTIONS.map((option) => {
            const isSelected = option.id === activeOptionId;

            return (
              <button
                key={option.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => handleSelectOption(option.id)}
                className={`flex w-full rounded-none pl-[15px] hover:font-medium! py-2 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? "font-medium text-zinc-700"
                    : "text-zinc-700 hover:bg-[#eeeef4]"
                }`}
                style={{
                  fontSize: `${TASK_PICKER_RECURRENCE_MENU_FONT_SIZE_PX}px`,
                  ...(isSelected
                    ? {
                        backgroundColor: TASK_PICKER_FOOTER_SUBMENU_SELECTED_OPTION_BG,
                      }
                    : {}),
                }}
              >
                {option.label}
              </button>
            );
          })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function snapMinutesToTimeListOption(
  minutes: number,
  timeOptions: readonly number[],
): number {
  if (timeOptions.length === 0) return minutes;

  let nearest = timeOptions[0];
  let nearestDistance = Infinity;
  for (const option of timeOptions) {
    const distance = Math.abs(option - minutes);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = option;
    }
  }
  return nearest;
}

function getTimeListScrollTargetMinutes(
  dueMinutes: number | null,
  timeOptions: readonly number[],
): number {
  const minutes =
    dueMinutes ?? new Date().getHours() * 60 + new Date().getMinutes();
  return snapMinutesToTimeListOption(minutes, timeOptions);
}

function scrollTimeListToMinutes(
  container: HTMLDivElement,
  minutes: number,
  timeOptions: readonly number[],
) {
  const snappedMinutes = snapMinutesToTimeListOption(minutes, timeOptions);
  const targetRow = container.querySelector(
    `[data-minutes="${snappedMinutes}"]`,
  );
  if (!(targetRow instanceof HTMLElement)) return;

  const targetTop = targetRow.offsetTop;
  const targetHeight = targetRow.offsetHeight;
  const containerHeight = container.clientHeight;
  if (containerHeight <= 0) return;

  container.scrollTop =
    targetTop - containerHeight / 2 + targetHeight / 2;
}

function scheduleTimeListScrollToMinutes(
  container: HTMLDivElement,
  minutes: number,
  timeOptions: readonly number[],
) {
  const run = () => scrollTimeListToMinutes(container, minutes, timeOptions);

  run();
  const raf1 = requestAnimationFrame(run);
  const raf2 = requestAnimationFrame(() => {
    requestAnimationFrame(run);
  });

  return () => {
    cancelAnimationFrame(raf1);
    cancelAnimationFrame(raf2);
  };
}

function TaskTimeMenu({
  initialDueTime,
  onSave,
  compactForTaskList = false,
  fromCalendarTaskModal = false,
  scrollToTimeList = false,
}: {
  initialDueTime: TaskDueTime;
  onSave: (dueTime: TaskDueTime, options?: TaskDueTimeSaveOptions) => void;
  compactForTaskList?: boolean;
  fromCalendarTaskModal?: boolean;
  /** False until the time menu portal is positioned and visible (see TaskDatePicker). */
  scrollToTimeList?: boolean;
}) {
  const { timeFormatPreference } = useTimeFormatPreference();
  const formatPickerTime = useCallback(
    (minutes: number | null) =>
      formatDueTimeLabel(minutes, timeFormatPreference) ?? "",
    [timeFormatPreference],
  );
  const initialMinutes = normalizeDueTimeMinutes(initialDueTime.dueTimeMinutes);
  const [draftMinutes, setDraftMinutes] = useState<number | null>(initialMinutes);
  const [typedTime, setTypedTime] = useState(() =>
    initialMinutes != null ? formatPickerTime(initialMinutes) : "",
  );
  const [durationMinutes, setDurationMinutes] = useState(
    initialDueTime.dueDurationMinutes,
  );
  const [isCustomDurationOpen, setIsCustomDurationOpen] = useState(() =>
    isPresetDurationMinutes(initialDueTime.dueDurationMinutes)
      ? false
      : initialDueTime.dueDurationMinutes !== null,
  );
  const [typedDuration, setTypedDuration] = useState(() => {
    const initialDuration = initialDueTime.dueDurationMinutes;
    if (
      initialDuration !== null &&
      !isPresetDurationMinutes(initialDuration)
    ) {
      return formatDurationInputText(initialDuration);
    }

    return "";
  });
  const [durationInputError, setDurationInputError] = useState(false);
  const [timeInputError, setTimeInputError] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const timeInputRef = useRef<HTMLInputElement>(null);
  const customDurationInputRef = useRef<HTMLInputElement>(null);
  const hadTimeAtOpenRef = useRef(initialMinutes !== null);
  const hasAppliedDefaultDurationRef = useRef(false);
  const timeOptions = useMemo(() => generateTimeListOptions(), []);

  function resolveDurationWhenSettingTime(
    minutes: number | null,
    duration: number | null,
  ) {
    if (minutes === null) return duration;

    if (
      duration === null &&
      !hasAppliedDefaultDurationRef.current &&
      !hadTimeAtOpenRef.current &&
      initialDueTime.dueDurationMinutes === null
    ) {
      hasAppliedDefaultDurationRef.current = true;
      return DEFAULT_TIME_PICKER_DURATION_MINUTES;
    }

    return duration;
  }

  function applyDurationIfDefault(minutes: number | null, duration: number | null) {
    const nextDuration = resolveDurationWhenSettingTime(minutes, duration);
    if (nextDuration !== duration) {
      setDurationMinutes(nextDuration);
    }
    return nextDuration;
  }

  useLayoutEffect(() => {
    if (!scrollToTimeList || !listRef.current) return;

    const targetMinutes = getTimeListScrollTargetMinutes(
      initialMinutes,
      timeOptions,
    );
    return scheduleTimeListScrollToMinutes(
      listRef.current,
      targetMinutes,
      timeOptions,
    );
  }, [initialMinutes, scrollToTimeList, timeOptions]);

  useLayoutEffect(() => {
    if (draftMinutes == null || !listRef.current) return;
    if (document.activeElement === timeInputRef.current) return;

    return scheduleTimeListScrollToMinutes(
      listRef.current,
      draftMinutes,
      timeOptions,
    );
  }, [draftMinutes, timeOptions]);

  function persistDueTime(
    minutes: number | null,
    duration: number | null = durationMinutes,
    options?: TaskDueTimeSaveOptions,
  ) {
    onSave(
      {
        dueTimeMinutes: minutes,
        dueDurationMinutes: duration,
        dueTimeZone: initialDueTime.dueTimeZone,
      },
      options,
    );
  }

  function selectTime(minutes: number) {
    const nextDuration = applyDurationIfDefault(minutes, durationMinutes);
    setDraftMinutes(minutes);
    setTypedTime(formatPickerTime(minutes));
    setTimeInputError(false);
    persistDueTime(minutes, nextDuration, { keepOpen: true });
  }

  function commitTypedTime() {
    const parsed = parseTypedTime(typedTime);
    if (parsed === null) {
      if (typedTime.trim()) {
        setTimeInputError(true);
      }
      return false;
    }

    setDraftMinutes(parsed);
    setTypedTime(formatPickerTime(parsed));
    setTimeInputError(false);
    return true;
  }

  function resolveDraftMinutes() {
    if (typedTime.trim()) {
      const parsed = parseTypedTime(typedTime);
      if (parsed !== null) return parsed;
    }

    return draftMinutes;
  }

  function commitTypedTimeAndSave() {
    if (!typedTime.trim()) return;
    if (!commitTypedTime()) return;

    const minutes = resolveDraftMinutes();
    if (minutes !== null) {
      const nextDuration = applyDurationIfDefault(minutes, durationMinutes);
      persistDueTime(minutes, nextDuration, { keepOpen: true });
    }
  }

  function handleClearTime() {
    hadTimeAtOpenRef.current = false;
    hasAppliedDefaultDurationRef.current = false;
    setDurationMinutes(null);
    setIsCustomDurationOpen(false);
    setTypedDuration("");
    setDurationInputError(false);
    persistDueTime(null, null, { keepOpen: true });
  }

  function selectDuration(minutes: number) {
    setIsCustomDurationOpen(false);
    setTypedDuration("");
    setDurationInputError(false);
    setDurationMinutes(minutes);

    const draftMinutes = resolveDraftMinutes();
    if (draftMinutes !== null) {
      persistDueTime(draftMinutes, minutes, { keepOpen: true });
    }
  }

  function openCustomDuration() {
    setIsCustomDurationOpen(true);
    setDurationInputError(false);

    if (
      durationMinutes !== null &&
      !isPresetDurationMinutes(durationMinutes)
    ) {
      setTypedDuration(formatDurationInputText(durationMinutes));
    }

    requestAnimationFrame(() => customDurationInputRef.current?.focus());
  }

  function commitTypedDuration() {
    const parsed = parseTypedDuration(typedDuration);
    if (parsed === null) {
      if (typedDuration.trim()) {
        setDurationInputError(true);
      }
      return false;
    }

    setDurationMinutes(parsed);
    setTypedDuration(formatDurationInputText(parsed));
    setDurationInputError(false);

    const draftMinutes = resolveDraftMinutes();
    if (draftMinutes !== null) {
      persistDueTime(draftMinutes, parsed, { keepOpen: true });
    }

    return true;
  }

  const isCustomDurationSelected =
    isCustomDurationOpen ||
    (durationMinutes !== null && !isPresetDurationMinutes(durationMinutes));

  return (
    <div
      className="space-y-3 px-3 pt-3 pb-2"
    >
      <div
        className={`flex items-center gap-2 rounded-xl px-3 py-[6px] ${
          compactForTaskList ? "text-[17px]" : "text-[14px]"
        } ${timeInputError ? "" : ""}`}
        style={{
          backgroundColor: PICKER_MUTED,
          ...(compactForTaskList
            ? { minHeight: TASK_TIME_MENU_LIST_PANEL_INPUT_MIN_HEIGHT_PX }
            : {}),
          ...(draftMinutes != null &&
          !timeInputError &&
          !fromCalendarTaskModal
            ? {
                boxShadow: `inset 0 0 0 1px ${PICKER_ACCENT}`,
              }
            : {}),
        }}
      >
        <BiTimeFive
          className="size-[18px] mt-[2px] shrink-0 text-[#90a1b9]"
          aria-hidden="true"
        />
        <input
          ref={timeInputRef}
          type="text"
          data-task-time-input
          value={typedTime}
          onChange={(event) => {
            setTypedTime(event.target.value);
            if (timeInputError) setTimeInputError(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commitTypedTimeAndSave();
            }
          }}
          onPointerDown={(event) => event.stopPropagation()}
          placeholder="Type a time — 9, 930, 6pm"
          aria-invalid={timeInputError}
          className={`min-w-0 flex-1 bg-transparent outline-none placeholder:text-slate-400 ${
            compactForTaskList ? "" : "text-[16px]"
          }`}
          style={{
            ...(compactForTaskList
              ? { fontSize: TASK_TIME_MENU_LIST_PANEL_INPUT_FONT_PX }
              : {}),
            color:
              draftMinutes != null && !timeInputError
                ? PICKER_ACCENT
                : PICKER_FOREGROUND,
          }}
        />
      </div>
      {timeInputError ? (
        <p
          className={`text-red-500 ${
            compactForTaskList ? "text-[16px]" : "text-[14px]"
          }`}
        >
          Enter a valid time, e.g. 9, 930, 6pm, or 09:00
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        {TIME_PRESETS.map((preset) => {
          const isSelected = draftMinutes === preset.minutes;

          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => selectTime(preset.minutes)}
              className="rounded-xl border px-2.5 py-1.5 text-left transition-colors cursor-pointer"
              style={
                isSelected
                  ? {
                      borderColor: PICKER_BORDER,
                      backgroundColor: PICKER_ACCENT_SOFT,
                    }
                  : { borderColor: PICKER_BORDER }
              }
            >
              <span
                className={`block font-medium text-zinc-800 ${
                  compactForTaskList ? "text-[15.5px]" : "text-[13.5px]"
                }`}
              >
                {preset.label}
              </span>
              <span
                className={`block ${compactForTaskList ? "text-[14.5px]" : "text-[13.5px]"}`}
                style={{ color: PICKER_MUTED_FG }}
              >
                {formatPickerTime(preset.minutes)}
              </span>
            </button>
          );
        })}
      </div>

      <div
        ref={listRef}
        className={
          compactForTaskList
            ? "overflow-y-auto rounded-xl border"
            : "max-h-36 overflow-y-auto rounded-xl border"
        }
        style={{
          borderColor: PICKER_BORDER,
          ...(compactForTaskList
            ? { maxHeight: TASK_TIME_MENU_LIST_PANEL_TIME_LIST_MAX_HEIGHT_PX }
            : {}),
        }}
      >
        {timeOptions.map((minutes) => {
          const isSelected = draftMinutes === minutes;

          return (
            <button
              key={minutes}
              type="button"
              data-minutes={minutes}
              onClick={() => selectTime(minutes)}
              className={`block w-full px-3 py-1 text-left transition-colors cursor-pointer ${
                compactForTaskList ? "text-[16px]" : "text-[14px]"
              } ${isSelected ? "font-semibold" : "hover:bg-zinc-50"}`}
              style={{
                ...(compactForTaskList
                  ? { fontSize: TASK_TIME_MENU_LIST_PANEL_TIME_LIST_FONT_PX }
                  : {}),
                ...(isSelected
                  ? { backgroundColor: PICKER_ACCENT_SOFT, color: PICKER_ACCENT }
                  : { color: PICKER_FOREGROUND }),
              }}
            >
              {formatPickerTime(minutes)}
            </button>
          );
        })}
      </div>

      <div className="mt-1">
        <span
          className={`font-semibold uppercase tracking-[0.14em] ${
            compactForTaskList ? "text-[12.5px]" : "text-[12px]"
          }`}
          style={{ color: PICKER_MUTED_FG }}
        >
          Duration
        </span>
        <div
          className="task-picker-duration-scroll mt-2 flex flex-nowrap gap-2 pb-1"
          style={
            {
              "--duration-scroll-thumb": PICKER_DURATION_SCROLL_THUMB,
              "--duration-scroll-thumb-hover": PICKER_DURATION_SCROLL_THUMB_HOVER,
              "--duration-scroll-track": PICKER_DURATION_SCROLL_TRACK,
              "--duration-scroll-thumb-dark": PICKER_DURATION_SCROLL_THUMB_DARK,
              "--duration-scroll-track-dark": PICKER_DURATION_SCROLL_TRACK_DARK,
            } as CSSProperties
          }
        >
          {TIME_PICKER_DURATION_OPTIONS.map((option) => {
            const isSelected = durationMinutes === option.value;

            return (
              <button
                key={option.label}
                type="button"
                onClick={() => selectDuration(option.value)}
                className={`shrink-0 rounded-full border px-[11px] py-1 transition-colors cursor-pointer border-[#d5d5d5] ${
                  compactForTaskList ? "text-[14px]" : "text-[13px]"
                }`}
                style={
                  isSelected
                    ? {
                        backgroundColor: PICKER_ACCENT_SOFT,
                        color: "#111111",
                        // color: PICKER_ACCENT,
                      }
                    : {
                        borderColor: PICKER_BORDER,
                        color: PICKER_FOREGROUND,
                      }
                }
              >
                {option.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={openCustomDuration}
            className={`shrink-0 rounded-full border px-2.5 py-1 transition-colors cursor-pointer border-[#d5d5d5] ${
              compactForTaskList ? "text-[14px]" : "text-[13px]"
            }`}
            style={
              isCustomDurationSelected
                ? {
                    backgroundColor: PICKER_ACCENT_SOFT,
                    color: PICKER_ACCENT,
                  }
                : {
                    borderColor: PICKER_BORDER,
                    color: PICKER_FOREGROUND,
                  }
            }
          >
            Custom
          </button>
        </div>
        {isCustomDurationOpen ? (
          <div className="mt-2">
            <input
              ref={customDurationInputRef}
              type="text"
              value={typedDuration}
              onChange={(event) => {
                setTypedDuration(event.target.value);
                if (durationInputError) setDurationInputError(false);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitTypedDuration();
                }
              }}
              onBlur={() => {
                if (typedDuration.trim()) {
                  commitTypedDuration();
                }
              }}
              onPointerDown={(event) => event.stopPropagation()}
              placeholder="Type a duration — e.g. 45m, 1h"
              aria-invalid={durationInputError}
              className={`w-full rounded-xl border bg-white px-3 py-1.5 outline-none placeholder:text-zinc-400 ${
                compactForTaskList ? "text-[15.5px]" : "text-[15px]"
              }`}
              style={{
                borderColor: durationInputError ? "#ef4444" : PICKER_BORDER,
                color: durationInputError ? "#ef4444" : PICKER_FOREGROUND,
              }}
            />
            {durationInputError ? (
              <p
                className={`mt-1 text-red-500 ${
                  compactForTaskList ? "text-[14px]" : "text-[12px]"
                }`}
              >
                Enter a valid duration, e.g. 45m or 1h
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      <div
        className="group border-t pt-2 flex justify-center cursor-pointer"
        onClick={handleClearTime}
        style={{ borderColor: PICKER_BORDER }}
      >
        <button
          type="button"
          
          className={`ml-2 inline-flex items-center justify-center rounded-lg px-3 py-1.5 group-hover:text-slate-700! font-medium leading-none transition-colors cursor-pointer ${
            compactForTaskList ? "text-[16px]" : "text-[15.5px]"
          }`}
          style={{ color: PICKER_MUTED_FG }}
        >
          Clear time
        </button>
      </div>
    </div>
  );
}

export function TaskDatePicker({
  dueDate,
  dueTimeMinutes = null,
  dueDurationMinutes = null,
  dueTimeZone = "floating",
  recurrenceRule = null,
  onSelectDate,
  onSaveDueTime,
  onSaveRecurrence,
  onRecurrenceMenuOpenChange,
  onReminderMenuOpenChange,
  onTimeMenuOpenChange,
  reminderOptionId = null,
  onSaveReminder,
  onClearDateAndTime,
  onDateInputFocusChange,
  onKeepPickerOpen,
  onDone,
  className,
  compactForTaskList = false,
  autoFocusDateInput = false,
  timeMenuExtraRightOffsetPx = 0,
  fromTaskDetails = false,
  fromCalendarTaskModal = false,
  devPinnedPanels: devPinnedPanelsProp,
}: TaskDatePickerProps) {
  const devPinnedPanels =
    process.env.NODE_ENV === "development" ? devPinnedPanelsProp : undefined;
  const { timeFormatPreference } = useTimeFormatPreference();
  const pickerScale = compactForTaskList
    ? TASK_DATE_PICKER_LIST_PANEL_SCALE
    : TASK_DATE_PICKER_SCALE;
  const useTaskDetailsNarrowWidth =
    fromTaskDetails && !fromCalendarTaskModal && !compactForTaskList;
  const pickerDesignWidth = compactForTaskList
    ? TASK_DATE_PICKER_LIST_PANEL_DESIGN_WIDTH
    : useTaskDetailsNarrowWidth
      ? TASK_DATE_PICKER_TASK_DETAILS_DESIGN_WIDTH
      : TASK_DATE_PICKER_DESIGN_WIDTH;
  const timeMenuDesignWidth = compactForTaskList
    ? TASK_TIME_MENU_LIST_PANEL_DESIGN_WIDTH
    : TASK_DATE_PICKER_DESIGN_WIDTH;
  const pickerShellBorderRadiusPx = compactForTaskList
    ? Math.round(
        TASK_DATE_PICKER_LIST_PANEL_SHELL_BORDER_RADIUS_PX /
          TASK_DATE_PICKER_LIST_PANEL_SCALE,
      )
    : Math.round(
        TASK_DATE_PICKER_SHELL_BORDER_RADIUS_PX / TASK_DATE_PICKER_SCALE,
      );
  const pickerShellBottomBorderRadiusPx = compactForTaskList
    ? Math.round(
        TASK_DATE_PICKER_SHELL_BOTTOM_BORDER_RADIUS_PX /
          TASK_DATE_PICKER_LIST_PANEL_SCALE,
      )
    : Math.round(
        TASK_DATE_PICKER_SHELL_BOTTOM_BORDER_RADIUS_PX / TASK_DATE_PICKER_SCALE,
      );
  const monthNavTooltipBaseId = useId();
  const today = useMemo(() => startOfDay(new Date()), []);
  const selectedDate = fromDateValue(dueDate);
  const todayMonth = useMemo(
    () => new Date(today.getFullYear(), today.getMonth(), 1, 12, 0, 0, 0),
    [today],
  );
  const [typedDate, setTypedDate] = useState("");
  const [dateInputError, setDateInputError] = useState(false);
  const [isDateInputFocused, setIsDateInputFocused] = useState(false);
  const [dateInputFormat, setDateInputFormat] =
    useState<DateInputFormat>("european");
  const activeFormat = getDateFormatConfig(dateInputFormat);
  const [viewMonth, setViewMonth] = useState(todayMonth);
  const [calendarHeaderMonth, setCalendarHeaderMonth] = useState(todayMonth);
  const [isTimeMenuOpen, setIsTimeMenuOpen] = useState(
    () => Boolean(devPinnedPanels?.timeMenu),
  );
  const [displayReminder, setDisplayReminder] =
    useState<TaskReminderOptionId | null>(reminderOptionId);
  const [openFooterSubmenu, setOpenFooterSubmenu] = useState<
    "reminder" | "recurrence" | null
  >(() => {
    if (devPinnedPanels?.recurrence) return "recurrence";
    if (devPinnedPanels?.reminder) return "reminder";
    return null;
  });
  const activeRecurrence = parseRecurrenceRule(recurrenceRule);
  const [displayRecurrence, setDisplayRecurrence] =
    useState<TaskRecurrenceRule | null>(activeRecurrence);
  const timeButtonLabel =
    formatDueTimeLabel(dueTimeMinutes, timeFormatPreference) ?? "Add time";
  const dateInputRef = useRef<HTMLInputElement>(null);
  const calendarScrollRef = useRef<HTMLDivElement>(null);
  const timeMenuAnchorRef = useRef<HTMLButtonElement>(null);
  const timeMenuPortalRef = useRef<HTMLDivElement>(null);
  const timeMenuCloseTimerRef = useRef<number | null>(null);
  const [timeMenuPosition, setTimeMenuPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const hasAutoFocusedDateInputRef = useRef(false);
  const [isTimeMenuPortalMounted, setIsTimeMenuPortalMounted] = useState(false);

  useEffect(() => {
    setIsTimeMenuPortalMounted(true);
    return () => {
      if (timeMenuCloseTimerRef.current !== null) {
        window.clearTimeout(timeMenuCloseTimerRef.current);
      }
    };
  }, []);

  const updateTimeMenuPosition = useCallback(() => {
    const anchor = timeMenuAnchorRef.current;
    if (!anchor) return;
    const menuHeight =
      timeMenuPortalRef.current?.offsetHeight ?? TASK_TIME_MENU_HEIGHT;
    setTimeMenuPosition(
      computeTaskTimeMenuPosition(anchor, menuHeight, {
        extraRightOffsetPx: timeMenuExtraRightOffsetPx,
        compactForTaskList,
        menuZoom: pickerScale,
      }),
    );
  }, [compactForTaskList, pickerScale, timeMenuExtraRightOffsetPx]);

  const resetCalendarScroll = useCallback(() => {
    const container = calendarScrollRef.current;
    if (!container) return;
    container.scrollTop = 0;
  }, []);

  const syncCalendarHeaderMonthFromScroll = useCallback(() => {
    const container = calendarScrollRef.current;
    if (!container) return;

    const visibleNextMonth = new Date(
      viewMonth.getFullYear(),
      viewMonth.getMonth() + 1,
      1,
      12,
      0,
      0,
      0,
    );
    const headerMonth = resolvePickerCalendarHeaderMonthFromScroll(
      container,
      viewMonth,
      visibleNextMonth,
    );
    const headerMonthKey = toPickerCalendarMonthKey(headerMonth);

    setCalendarHeaderMonth((current) =>
      toPickerCalendarMonthKey(current) === headerMonthKey
        ? current
        : headerMonth,
    );
  }, [viewMonth]);

  useLayoutEffect(() => {
    setCalendarHeaderMonth(viewMonth);
    resetCalendarScroll();
    const frame = window.requestAnimationFrame(() => {
      resetCalendarScroll();
      syncCalendarHeaderMonthFromScroll();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [
    viewMonth,
    dueDate,
    resetCalendarScroll,
    syncCalendarHeaderMonthFromScroll,
  ]);

  useLayoutEffect(() => {
    if (!isTimeMenuOpen) {
      setTimeMenuPosition(null);
      return;
    }

    updateTimeMenuPosition();
    window.addEventListener("resize", updateTimeMenuPosition);
    window.addEventListener("scroll", updateTimeMenuPosition, true);

    const menuEl = timeMenuPortalRef.current;
    const resizeObserver =
      menuEl && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            updateTimeMenuPosition();
          })
        : null;
    resizeObserver?.observe(menuEl!);

    return () => {
      window.removeEventListener("resize", updateTimeMenuPosition);
      window.removeEventListener("scroll", updateTimeMenuPosition, true);
      resizeObserver?.disconnect();
    };
  }, [isTimeMenuOpen, updateTimeMenuPosition]);

  useEffect(() => {
    if (!autoFocusDateInput || hasAutoFocusedDateInputRef.current) return;

    const frame = requestAnimationFrame(() => {
      const pickerRoot = dateInputRef.current?.closest(
        "[data-task-date-picker-root]",
      );
      const activeElement = document.activeElement;
      if (
        pickerRoot instanceof Node &&
        activeElement instanceof Node &&
        pickerRoot.contains(activeElement) &&
        activeElement !== dateInputRef.current
      ) {
        hasAutoFocusedDateInputRef.current = true;
        return;
      }

      dateInputRef.current?.focus();
      hasAutoFocusedDateInputRef.current = true;
    });

    return () => {
      cancelAnimationFrame(frame);
    };
  }, [autoFocusDateInput]);

  useEffect(() => {
    setDisplayRecurrence(activeRecurrence);
  }, [recurrenceRule]);

  useEffect(() => {
    setDisplayReminder(reminderOptionId);
  }, [reminderOptionId]);

  useEffect(() => {
    onTimeMenuOpenChange?.(isTimeMenuOpen);
  }, [isTimeMenuOpen, onTimeMenuOpenChange]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "development" || !devPinnedPanels) return;

    if (devPinnedPanels.timeMenu !== undefined) {
      setIsTimeMenuOpen(devPinnedPanels.timeMenu);
    }
    if (devPinnedPanels.recurrence) {
      setOpenFooterSubmenu("recurrence");
    } else if (devPinnedPanels.reminder) {
      setOpenFooterSubmenu("reminder");
    } else if (!devPinnedPanels.recurrence && !devPinnedPanels.reminder) {
      setOpenFooterSubmenu(null);
    }
  }, [devPinnedPanels]);

  function handleReminderMenuOpenChange(open: boolean) {
    if (open) {
      setIsTimeMenuOpen(false);
      setOpenFooterSubmenu("reminder");
    } else {
      setOpenFooterSubmenu((current) =>
        current === "reminder" ? null : current,
      );
    }
    onReminderMenuOpenChange?.(open);
  }

  function handleRecurrenceMenuOpenChange(open: boolean) {
    if (open) {
      setIsTimeMenuOpen(false);
      setOpenFooterSubmenu("recurrence");
    } else {
      setOpenFooterSubmenu((current) =>
        current === "recurrence" ? null : current,
      );
    }
    onRecurrenceMenuOpenChange?.(open);
  }

  function cancelTimeMenuCloseTimer() {
    if (timeMenuCloseTimerRef.current !== null) {
      window.clearTimeout(timeMenuCloseTimerRef.current);
      timeMenuCloseTimerRef.current = null;
    }
  }

  function openTimeMenuFromHover() {
    if (!onSaveDueTime) return;
    cancelTimeMenuCloseTimer();
    setOpenFooterSubmenu(null);
    if (!isTimeMenuOpen) {
      setIsTimeMenuOpen(true);
    }
  }

  function scheduleCloseTimeMenu() {
    if (!isTimeMenuOpen) return;
    cancelTimeMenuCloseTimer();
    timeMenuCloseTimerRef.current = window.setTimeout(() => {
      timeMenuCloseTimerRef.current = null;
      setIsTimeMenuOpen(false);
    }, TASK_PICKER_FOOTER_HOVER_CLOSE_DELAY_MS);
  }

  function closeTimeMenu() {
    cancelTimeMenuCloseTimer();
    setIsTimeMenuOpen(false);
  }

  function handleSaveDueTime(
    dueTime: TaskDueTime,
    options?: TaskDueTimeSaveOptions,
  ) {
    setOpenFooterSubmenu(null);
    onSaveDueTime?.(dueTime, options);
    if (options?.keepOpen !== false) {
      setIsTimeMenuOpen(true);
    }
  }

  const tomorrow = addDays(today, 1);
  const previousMonth = useMemo(
    () =>
      new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1, 12, 0, 0, 0),
    [viewMonth],
  );
  const nextMonth = useMemo(
    () => new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1, 12, 0, 0, 0),
    [viewMonth],
  );

  useEffect(() => {
    const container = calendarScrollRef.current;
    if (!container) return;

    syncCalendarHeaderMonthFromScroll();
    container.addEventListener("scroll", syncCalendarHeaderMonthFromScroll, {
      passive: true,
    });

    return () => {
      container.removeEventListener("scroll", syncCalendarHeaderMonthFromScroll);
    };
  }, [viewMonth, nextMonth, syncCalendarHeaderMonthFromScroll]);

  const previousMonthNavLabel = formatPickerNavMonthLabel(previousMonth);
  const nextMonthNavLabel = formatPickerNavMonthLabel(nextMonth);

  const anchorDateKey =
    dueDate?.slice(0, 10) ??
    (selectedDate ? toDateValue(selectedDate) : null);
  const recurringDateKeys = useMemo(() => {
    if (!displayRecurrence || !anchorDateKey) {
      return new Set<string>();
    }

    const { start, end } = getVisiblePickerCalendarRange(
      viewMonth,
      nextMonth,
      today,
    );

    return new Set(
      getRecurringOccurrenceDateKeys(
        anchorDateKey,
        displayRecurrence,
        start,
        end,
      ),
    );
  }, [displayRecurrence, anchorDateKey, viewMonth, nextMonth, today, selectedDate]);

  const canGoToPreviousMonth = viewMonth > todayMonth;

  function commitSelectedDate(date: Date, normalizedTyped?: string) {
    disarmTaskDatePickerHoverDismiss();
    onKeepPickerOpen?.();
    setDateInputError(false);
    setTypedDate(
      normalizedTyped ?? formatNormalizedDate(date, dateInputFormat),
    );
    onSelectDate(toDateValue(date));
    requestAnimationFrame(() => {
      dateInputRef.current?.focus({ preventScroll: true });
      setIsDateInputFocused(true);
      onDateInputFocusChange?.(true);
    });
  }

  function selectDate(date: Date) {
    commitSelectedDate(date);
  }

  function handleTypedDateSubmit() {
    const parsed = parseTypedDate(typedDate, today, dateInputFormat);
    if (!parsed) {
      setDateInputError(true);
      return;
    }

    commitSelectedDate(parsed.date, parsed.normalized);
  }

  function shiftMonth(offset: number) {
    if (offset < 0 && !canGoToPreviousMonth) return;

    setViewMonth(
      (current) =>
        new Date(current.getFullYear(), current.getMonth() + offset, 1, 12, 0, 0, 0),
    );
  }

  const nextWeekend = useMemo(
    () => startOfDay(getNextWeekendSaturdayDate(today)),
    [today],
  );

  const nextWeekMonday = useMemo(() => {
    const day = today.getDay();
    const daysUntilMonday = (1 - day + 7) % 7 || 7;
    return addDays(today, daysUntilMonday);
  }, [today]);

  const parsedTypedDate = useMemo(
    () =>
      typedDate.trim()
        ? parseTypedDate(typedDate, today, dateInputFormat)
        : null,
    [typedDate, today, dateInputFormat],
  );

  const footerSummary = formatPickerSummary(
    selectedDate,
    today,
    tomorrow,
    normalizeDueTimeMinutes(dueTimeMinutes),
    normalizeDueDurationMinutes(dueDurationMinutes),
    timeFormatPreference,
  );

  const quickOptions = [
    {
      key: "today",
      label: "Today",
      hint: formatWeekdayShort(today),
      date: today,
      icon: Sun,
    },
    {
      key: "tomorrow",
      label: "Tomorrow",
      hint: formatWeekdayShort(tomorrow),
      date: tomorrow,
      icon: Sunrise,
    },
    {
      key: "weekend",
      label: "Weekend",
      hint: formatWeekdayShort(nextWeekend),
      date: nextWeekend,
      icon: Sofa,
    },
    {
      key: "next-week",
      label: "Next week",
      hint: formatWeekdayShort(nextWeekMonday),
      date: nextWeekMonday,
      icon: CalendarPlus,
    },
  ];

  function resetPickerScheduleState() {
    setTypedDate("");
    setDateInputError(false);
    setIsTimeMenuOpen(false);
    setDisplayRecurrence(null);
    setDisplayReminder(null);
    setOpenFooterSubmenu(null);
  }

  function handleClearDateAndTime(event?: SyntheticEvent) {
    event?.preventDefault();
    event?.stopPropagation();

    if (onClearDateAndTime) {
      void Promise.resolve(onClearDateAndTime()).finally(() => {
        resetPickerScheduleState();
      });
      return;
    }

    onSelectDate(null);
    resetPickerScheduleState();

    if (onSaveDueTime) {
      onSaveDueTime({
        dueTimeMinutes: null,
        dueDurationMinutes: null,
        dueTimeZone: normalizeDueTimeZone(dueTimeZone),
      });
    }

    if (onSaveRecurrence) {
      void Promise.resolve(onSaveRecurrence(null));
    }
  }

  function applyParsedTypedDate() {
    if (!parsedTypedDate) return;
    commitSelectedDate(
      parsedTypedDate.date,
      parsedTypedDate.normalized,
    );
  }

  const hasActiveTime = normalizeDueTimeMinutes(dueTimeMinutes) !== null;

  const timeMenuPortal =
    isTimeMenuPortalMounted && isTimeMenuOpen && onSaveDueTime
      ? createPortal(
          <div
            ref={timeMenuPortalRef}
            className="fixed z-[10080]"
            style={{
              top: timeMenuPosition?.top ?? 0,
              left: timeMenuPosition?.left ?? 0,
              visibility: timeMenuPosition ? "visible" : "hidden",
              width: timeMenuDesignWidth * pickerScale,
            }}
            onMouseEnter={cancelTimeMenuCloseTimer}
            onMouseLeave={scheduleCloseTimeMenu}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <div
              className="task-date-picker-zoom-host"
              style={{
                zoom: pickerScale,
                width: timeMenuDesignWidth,
              }}
            >
              <div
                className="task-time-menu-shadow-host"
                {...(fromTaskDetails
                  ? { "data-task-date-picker-from-task-details": "" }
                  : {})}
                {...(fromCalendarTaskModal
                  ? { "data-task-date-picker-from-calendar-modal": "" }
                  : {})}
                style={{
                  borderRadius: TASK_TIME_MENU_BORDER_RADIUS_PX,
                }}
              >
                <div
                  data-task-time-menu
                  {...(fromTaskDetails
                    ? { "data-task-date-picker-from-task-details": "" }
                    : {})}
                  {...(fromCalendarTaskModal
                    ? { "data-task-date-picker-from-calendar-modal": "" }
                    : {})}
                  className="overflow-hidden"
                  style={{
                    borderRadius: TASK_TIME_MENU_BORDER_RADIUS_PX,
                    border: `1px solid ${TASK_TIME_MENU_BORDER_COLOR}`,
                  }}
                >
                <div className="task-date-picker-shell-content">
                  <TaskTimeMenu
                    compactForTaskList={compactForTaskList}
                    fromCalendarTaskModal={fromCalendarTaskModal}
                    scrollToTimeList={timeMenuPosition !== null}
                    initialDueTime={{
                      dueTimeMinutes: normalizeDueTimeMinutes(dueTimeMinutes),
                      dueDurationMinutes: dueDurationMinutes ?? null,
                      dueTimeZone: normalizeDueTimeZone(dueTimeZone),
                    }}
                    onSave={handleSaveDueTime}
                  />
                </div>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
    <div
      className="task-date-picker-zoom-host"
      style={{
        zoom: pickerScale,
        width: pickerDesignWidth,
      }}
    >
      <div
        data-task-date-picker-root
        {...(fromTaskDetails
          ? { "data-task-date-picker-from-task-details": "" }
          : {})}
        {...(fromCalendarTaskModal
          ? { "data-task-date-picker-from-calendar-modal": "" }
          : {})}
        onPointerDownCapture={() => {
          disarmTaskDatePickerHoverDismiss();
          onKeepPickerOpen?.();
        }}
        className={
          className ??
          "relative z-[10050] overflow-visible text-zinc-900 dark:text-zinc-50"
        }
        style={{
          width: pickerDesignWidth,
          ["--task-picker-reminder-submenu-extra-width" as string]: `${
            TASK_PICKER_REMINDER_MENU_EXTRA_WIDTH_PX / pickerScale
          }px`,
          ["--task-picker-reminder-below-nudge-left" as string]: `${
            TASK_PICKER_REMINDER_MENU_BELOW_NUDGE_LEFT_SCREEN_PX / pickerScale
          }px`,
          ["--task-picker-reminder-below-nudge-up" as string]: `${
            TASK_PICKER_REMINDER_MENU_BELOW_NUDGE_UP_SCREEN_PX / pickerScale
          }px`,
          ["--task-picker-recurrence-submenu-below-right-shift" as string]: `${
            TASK_PICKER_RECURRENCE_MENU_BELOW_RIGHT_SHIFT_LAYOUT_PX / pickerScale
          }px`,
          ["--task-picker-recurrence-submenu-above-right-shift" as string]: `${
            TASK_PICKER_RECURRENCE_MENU_ABOVE_RIGHT_SHIFT_LAYOUT_PX / pickerScale
          }px`,
          ["--task-picker-recurrence-submenu-width-nudge" as string]: `${
            TASK_PICKER_RECURRENCE_MENU_WIDTH_DECREASE_SCREEN_PX /
            (TASK_PICKER_FOOTER_SUBMENU_SCALE * pickerScale)
          }px`,
          ["--task-picker-recurrence-below-nudge-left" as string]: `${
            TASK_PICKER_RECURRENCE_MENU_BELOW_NUDGE_LEFT_SCREEN_PX /
            (TASK_PICKER_FOOTER_SUBMENU_SCALE * pickerScale)
          }px`,
          ["--task-picker-recurrence-below-nudge-up" as string]: `${
            TASK_PICKER_RECURRENCE_MENU_BELOW_NUDGE_UP_SCREEN_PX /
            (TASK_PICKER_FOOTER_SUBMENU_SCALE * pickerScale)
          }px`,
          ["--task-picker-recurrence-above-nudge-down" as string]: `${
            TASK_PICKER_RECURRENCE_MENU_ABOVE_NUDGE_DOWN_SCREEN_PX / pickerScale
          }px`,
          borderRadius: `${pickerShellBorderRadiusPx}px ${pickerShellBorderRadiusPx}px ${pickerShellBottomBorderRadiusPx}px ${pickerShellBottomBorderRadiusPx}px`,
          borderColor: TASK_DATE_PICKER_SHELL_BORDER_COLOR,
        }}
      >
        <div className="task-date-picker-shell-content">
          <div
            className="date-time-header py-2.5 px-3"
            style={{
              borderTopLeftRadius: pickerShellBorderRadiusPx,
              borderTopRightRadius: pickerShellBorderRadiusPx,
            }}
          >
        <div
          className="flex h-10 items-center gap-2 rounded-[20px] px-"
          style={{ backgroundColor: PICKER_MUTED }}
        >
          <Sparkles
            className="size-[17px] shrink-0 ml-4"
            strokeWidth={1.2}
            style={{ color: PICKER_ACCENT }}
          />
          <input
            ref={dateInputRef}
            type="text"
            data-task-date-picker-date-input
            value={typedDate}
            onChange={(event) => {
              setTypedDate(event.target.value);
              if (dateInputError) {
                setDateInputError(false);
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                if (parsedTypedDate) {
                  applyParsedTypedDate();
                  return;
                }
                handleTypedDateSubmit();
              }
            }}
            onFocus={() => {
              setIsDateInputFocused(true);
              onDateInputFocusChange?.(true);
            }}
            onBlur={() => {
              setIsDateInputFocused(false);
              onDateInputFocusChange?.(false);
            }}
            placeholder={
              isDateInputFocused
                ? activeFormat.placeholder
                : "next monday or dd/mm/yyyy"
            }
            aria-invalid={dateInputError}
            className={`min-w-0 flex-1 ml-[2px] mt-[2px] bg-transparent text-[16px] placeholder:text-[17.5px] outline-none placeholder:text-zinc-400 ${
              dateInputError
                ? "text-red-600 placeholder:text-red-300"
                : "text-zinc-900 dark:text-zinc-50"
            }`}
          />
        </div>
        {typedDate.trim() && !dateInputError ? (
          <button
            type="button"
            disabled={!parsedTypedDate}
            onClick={applyParsedTypedDate}
            className="mt-2 flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-zinc-50 disabled:opacity-60"
          >
            <span>
              {parsedTypedDate
                ? formatPickerFooterLongDate(parsedTypedDate.date)
                : "Keep typing…"}
            </span>
            {parsedTypedDate ? (
              <kbd className="rounded bg-zinc-100 px-1.5 text-[10px] text-zinc-500">
                ↵
              </kbd>
            ) : null}
          </button>
        ) : null}
        {dateInputError ? (
          <p className="mt-1.5 text-sm text-red-500">
            Enter a valid future date, e.g. {activeFormat.example}
          </p>
        ) : null}
      </div>

      <div
        className="grid grid-cols-4 gap-1.5 border-y px-2 py-1.5"
        style={{ borderColor: PICKER_BORDER }}
      >
        {quickOptions.map((option) => {
          const isSelected =
            selectedDate !== null && isSameDay(option.date, selectedDate);
          const QuickIcon = option.icon;

          return (
            <button
              key={option.key}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => selectDate(option.date)}
              className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl px-1 py-[5px] rounded-[9px] transition-colors ${
                isSelected
                  ? "bg-[#e6ebf4]/80 text-zinc-800"
                  : "text-zinc-800 hover:bg-zinc-50 dark:text-zinc-100 dark:hover:bg-zinc-900"
              }`}
            >
              <QuickIcon
                className="shrink-0"
                style={{
                  width: TASK_PICKER_QUICK_OPTION_ICON_SIZE_PX,
                  height: TASK_PICKER_QUICK_OPTION_ICON_SIZE_PX,
                  color: TASK_PICKER_QUICK_OPTION_ICON_COLOR,
                }}
                strokeWidth={2}
                aria-hidden="true"
              />
              <span className="text-[11.5px] font-medium leading-none">
                {option.label}
              </span>
              <span className="text-[11px] leading-none text-zinc-500">
                {option.hint}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between px-4 pt-1.5">
        <span className={PICKER_MONTH_YEAR_HEADING_CLASS}>
          {formatMonthYear(calendarHeaderMonth)}
        </span>
        <div className="flex gap-1">
          <TaskDatePickerMonthNavButton
            direction="previous"
            monthLabel={previousMonthNavLabel}
            tooltipId={`${monthNavTooltipBaseId}-prev`}
            disabled={!canGoToPreviousMonth}
            onClick={() => shiftMonth(-1)}
          >
            <BiChevronLeft className="size-5" />
          </TaskDatePickerMonthNavButton>
          <TaskDatePickerMonthNavButton
            direction="next"
            monthLabel={nextMonthNavLabel}
            tooltipId={`${monthNavTooltipBaseId}-next`}
            onClick={() => shiftMonth(1)}
          >
            <BiChevronRight className="size-5" />
          </TaskDatePickerMonthNavButton>
        </div>
      </div>

      <div
        ref={calendarScrollRef}
        className="task-date-picker-calendar-scroll max-h-[230px] overflow-y-auto"
      >
        <div className="task-date-picker-weekday-row grid grid-cols-7 px-3 pt-[4px]">
          {WEEKDAY_LABELS.map((label, index) => (
            <span
              key={`${label}-${index}`}
              className="mx-auto grid size-9 place-items-center text-[13.5px] font-medium text-zinc-500"
              style={index > 4 ? { color: PICKER_WEEKEND } : undefined}
            >
              {label}
            </span>
          ))}
        </div>
        <MonthGrid
          monthDate={viewMonth}
          today={today}
          selectedDate={selectedDate}
          recurringDateKeys={recurringDateKeys}
          onSelectDate={selectDate}
          showHeading={false}
        />
        <MonthGrid
          monthDate={nextMonth}
          today={today}
          selectedDate={selectedDate}
          recurringDateKeys={recurringDateKeys}
          onSelectDate={selectDate}
        />
      </div>

      <div
        className="space-y-2 border-t p-3"
        style={{ borderColor: PICKER_BORDER }}
      >
        <div
          className="relative"
          onMouseEnter={openTimeMenuFromHover}
          onMouseLeave={scheduleCloseTimeMenu}
        >
          <button
            ref={timeMenuAnchorRef}
            type="button"
            data-task-date-picker-add-time-button
            aria-expanded={isTimeMenuOpen}
            aria-haspopup="dialog"
            onPointerDown={(event) => {
              event.stopPropagation();
            }}
            onClick={() => {
              if (isTimeMenuOpen) {
                closeTimeMenu();
                return;
              }
              openTimeMenuFromHover();
            }}
            className={`task-date-picker-add-time-button flex h-10 w-full items-center gap-2 cursor-pointer! rounded-full border px-3 text-sm transition-colors ${
              isTimeMenuOpen || hasActiveTime
                ? "bg-[#e6ebf4]/80 text-zinc-800"
                : "text-zinc-500"
            }`}
            style={{
              borderColor: PICKER_FOOTER_BUTTON_BORDER,
              backgroundColor:
                isTimeMenuOpen || hasActiveTime
                  ? undefined
                  : PICKER_FOOTER_BUTTON_EMPTY_BG,
            }}
          >
            <Clock className="size-[17px] shrink-0 text-zinc-600" aria-hidden="true" />
            <span className="flex-1 truncate text-left font-medium text-zinc-700">
              {timeButtonLabel}
            </span>
            <BiChevronDown
              className={`size-3.5 shrink-0 opacity-60 transition-transform ${
                isTimeMenuOpen ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </button>
        </div>

        <div
          className={`grid gap-2 ${onSaveReminder ? "grid-cols-2" : "grid-cols-1"}`}
        >
          {onSaveReminder ? (
            <TaskReminderMenu
              activeReminder={displayReminder}
              isOpen={openFooterSubmenu === "reminder"}
              onOpenChange={handleReminderMenuOpenChange}
              onSelectReminder={(optionId) => {
                setOpenFooterSubmenu(null);
                setIsTimeMenuOpen(false);
                setDisplayReminder(optionId);
                onSaveReminder(optionId);
              }}
            />
          ) : null}
          <TaskRecurrenceMenu
            activeRecurrence={displayRecurrence}
            disabled={!onSaveRecurrence}
            isOpen={openFooterSubmenu === "recurrence"}
            onOpenChange={handleRecurrenceMenuOpenChange}
            onSaveRecurrence={(rule) => {
              setOpenFooterSubmenu(null);
              setIsTimeMenuOpen(false);
              const previousRecurrence = displayRecurrence;
              setDisplayRecurrence(rule);

              void Promise.resolve(onSaveRecurrence?.(rule)).catch(() => {
                setDisplayRecurrence(previousRecurrence);
              });
            }}
          />
        </div>
      </div>

      <div
        className="date-time-footer flex items-center justify-between gap-2 border-t px-3 py-2.5"
        style={{
          borderBottomLeftRadius: pickerShellBottomBorderRadiusPx,
          borderBottomRightRadius: pickerShellBottomBorderRadiusPx,
          borderColor: PICKER_BORDER,
        }}
      >
        <span className="truncate pl-1 text-[16px] mt-[2px] font-medium text-slate-500">
          {footerSummary}
        </span>
        <div className="flex shrink-0 gap-1.5">
          <button
            type="button"
            onClick={handleClearDateAndTime}
            className="inline-flex items-center justify-center rounded-lg px-3 py-1.5 text-sm text-zinc-600 transition-colors hover:bg-[#e8e8f2] cursor-pointer"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => {
              blurTaskDatePickerDateInput();
              onDone?.();
            }}
            className="flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-medium text-white transition-colors hover:opacity-90"
            style={{ backgroundColor: PICKER_ACCENT }}
          >
            <Check className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
            Done
          </button>
        </div>
      </div>
        </div>
      </div>
    </div>
    {timeMenuPortal}
    </>
  );
}
