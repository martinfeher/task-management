"use client";

import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { CALENDAR_TODAY_DATE_CIRCLE_CLASS } from "@/lib/calendar-layout";
import { BiChevronLeft, BiChevronRight } from "react-icons/bi";
import type { TaskListItem } from "./todo-app";
import {
  APP_HOVER_TOOLTIP_ABOVE_END,
  APP_HOVER_TOOLTIP_ABOVE_START,
} from "@/lib/app-hover-tooltip-classes";
import {
  buildTasksByDateForRange,
  type CalendarDateRange,
  type CalendarTaskOccurrence,
} from "@/lib/calendar-recurring-tasks";
import { CalendarMiniMonthDayPreview } from "./calendar-mini-month-day-preview";

const MINI_WEEKDAY_LABELS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function getMondayFirstWeekdayIndex(date: Date) {
  return (date.getDay() + 6) % 7;
}

export function startOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(12, 0, 0, 0);
  return next;
}

export function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function fromDateKey(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : startOfDay(date);
}

const FULL_MONTH_GRID_MAX_ROWS = 6;
const FULL_MONTH_GRID_EXTRA_ROWS = 2;

export function getFullMonthDays(year: number, month: number) {
  const firstDay = new Date(year, month, 1, 12, 0, 0, 0);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leadingPadding = (firstDay.getDay() + 6) % 7;
  const cells: Date[] = [];

  for (let index = 0; index < leadingPadding; index += 1) {
    cells.push(new Date(year, month, index - leadingPadding + 1, 12, 0, 0, 0));
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(new Date(year, month, day, 12, 0, 0, 0));
  }

  const minimumRows = Math.ceil(cells.length / 7);
  const targetRows = Math.min(
    FULL_MONTH_GRID_MAX_ROWS,
    minimumRows + FULL_MONTH_GRID_EXTRA_ROWS,
  );
  const targetCellCount = targetRows * 7;

  let nextMonthDay = 1;
  while (cells.length < targetCellCount) {
    cells.push(new Date(year, month + 1, nextMonthDay, 12, 0, 0, 0));
    nextMonthDay += 1;
  }

  return cells;
}

const MINI_CALENDAR_LOCALE = "en-US";

export { MINI_CALENDAR_LOCALE };

export function formatMonthYear(date: Date) {
  return new Intl.DateTimeFormat(MINI_CALENDAR_LOCALE, {
    month: "long",
    year: "numeric",
  }).format(date);
}

export function formatDayMonthYear(date: Date) {
  const day = date.getDate();
  const month = new Intl.DateTimeFormat(MINI_CALENDAR_LOCALE, {
    month: "long",
  }).format(date);

  return `${day} ${month} ${date.getFullYear()}`;
}

export function formatSelectedDay(date: Date) {
  return new Intl.DateTimeFormat(MINI_CALENDAR_LOCALE, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(date);
}

function formatMiniCalendarNavMonthLabel(date: Date) {
  return new Intl.DateTimeFormat(MINI_CALENDAR_LOCALE, {
    month: "long",
    year: "numeric",
  }).format(date);
}

function MiniMonthNavButton({
  direction,
  monthLabel,
  tooltipId,
  onClick,
  children,
}: {
  direction: "previous" | "next";
  monthLabel: string;
  tooltipId: string;
  onClick: () => void;
  children: ReactNode;
}) {
  const tooltipPositionClass =
    direction === "previous"
      ? `${APP_HOVER_TOOLTIP_ABOVE_END} right-0 task-context-menu-tooltip-end`
      : `${APP_HOVER_TOOLTIP_ABOVE_START} left-0 task-context-menu-tooltip-start`;

  return (
    <div className="group/mini-month-nav relative">
      <button
        type="button"
        aria-label={`Go to ${monthLabel}`}
        aria-describedby={tooltipId}
        onClick={onClick}
        className={`flex size-6 items-center justify-center rounded-full text-zinc-450 transition-colors hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer ${
          direction === "previous" ? "mr-[2px]" : ""
        }`}
      >
        {children}
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className={`add-task-date-tooltip pointer-events-none absolute bottom-[calc(100%+6px)] z-50 whitespace-nowrap px-3 py-1.5 text-[11.5px] font-medium ${tooltipPositionClass}`}
      >
        {monthLabel}
      </span>
    </div>
  );
}

export function buildTasksByDate(
  tasks: TaskListItem[],
  range?: CalendarDateRange,
) {
  if (!range) {
    const map = new Map<string, CalendarTaskOccurrence[]>();

    for (const task of tasks) {
      if (!task.dueDate || !task.name.trim()) continue;

      const date = fromDateKey(task.dueDate.slice(0, 10));
      if (!date) continue;

      const key = toDateKey(date);
      const existing = map.get(key) ?? [];
      existing.push({
        ...task,
        calendarOccurrenceDateKey: key,
      });
      map.set(key, existing);
    }

    return map;
  }

  return buildTasksByDateForRange(tasks, range);
}

export function getMonthCalendarRange(monthDate: Date): CalendarDateRange {
  const days = getFullMonthDays(
    monthDate.getFullYear(),
    monthDate.getMonth(),
  );

  if (days.length === 0) {
    const fallback = startOfDay(
      new Date(monthDate.getFullYear(), monthDate.getMonth(), 1),
    );
    return { start: fallback, end: fallback };
  }

  return {
    start: days[0],
    end: days[days.length - 1],
  };
}

export function CalendarMiniMonth({
  monthDate,
  selectedDate,
  today,
  tasksByDate,
  onPreviousMonth,
  onNextMonth,
  onGoToToday,
  onSelectDate,
}: {
  monthDate: Date;
  selectedDate: Date;
  today: Date;
  tasksByDate: Map<string, TaskListItem[]>;
  onPreviousMonth: () => void;
  onNextMonth: () => void;
  onGoToToday: () => void;
  onSelectDate: (day: Date) => void;
}) {
  const [hoverPreview, setHoverPreview] = useState<{
    dateKey: string;
    day: Date;
    anchorRect: DOMRect;
  } | null>(null);
  const hidePreviewTimeoutRef = useRef<number | null>(null);

  function clearHidePreviewTimeout() {
    if (hidePreviewTimeoutRef.current !== null) {
      window.clearTimeout(hidePreviewTimeoutRef.current);
      hidePreviewTimeoutRef.current = null;
    }
  }

  function openDayPreview(day: Date, dateKey: string, anchor: HTMLElement) {
    clearHidePreviewTimeout();
    setHoverPreview({
      dateKey,
      day,
      anchorRect: anchor.getBoundingClientRect(),
    });
  }

  function scheduleCloseDayPreview() {
    clearHidePreviewTimeout();
    hidePreviewTimeoutRef.current = window.setTimeout(() => {
      setHoverPreview(null);
    }, 120);
  }

  const miniMonthDays = useMemo(
    () => getFullMonthDays(monthDate.getFullYear(), monthDate.getMonth()),
    [monthDate],
  );
  const previousMonthLabel = useMemo(
    () =>
      formatMiniCalendarNavMonthLabel(
        new Date(monthDate.getFullYear(), monthDate.getMonth() - 1, 1, 12, 0, 0, 0),
      ),
    [monthDate],
  );
  const nextMonthLabel = useMemo(
    () =>
      formatMiniCalendarNavMonthLabel(
        new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 1, 12, 0, 0, 0),
      ),
    [monthDate],
  );
  const tooltipBaseId = useId();
  const todayWeekdayIndex = getMondayFirstWeekdayIndex(today);
  const isViewingCurrentMonth =
    monthDate.getFullYear() === today.getFullYear() &&
    monthDate.getMonth() === today.getMonth();

  return (
    <div className="border-b border-zinc-100 pl-[9.5px] pr-[6px] pb-1 dark:border-zinc-800">
      <div className="mb-1.5 flex items-center justify-between gap-1.5 pt-[2px]">
        <div className="flex min-w-0 items-end gap-1.5">
          <h4 className="min-w-0 truncate text-[17.5px] font-semibold leading-none text-[#3f3f3f] pt-[2px] dark:text-zinc-50">
            {formatMonthYear(monthDate)}
          </h4>
          {!isViewingCurrentMonth ? (
            <button
              type="button"
              onClick={onGoToToday}
              className="mb-[1px] shrink-0 cursor-pointer text-[9px] leading-none text-[#bebecd] transition-colors hover:text-[#a9a9b6] dark:text-[#bebecd] dark:hover:text-zinc-500"
            >
              today
            </button>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <MiniMonthNavButton
            direction="previous"
            monthLabel={previousMonthLabel} 
            tooltipId={`${tooltipBaseId}-previous-month`}
            onClick={onPreviousMonth}
          >
            <BiChevronLeft className="size-5" />
          </MiniMonthNavButton>
          <MiniMonthNavButton
            direction="next"
            monthLabel={nextMonthLabel}
            tooltipId={`${tooltipBaseId}-next-month`}
            onClick={onNextMonth}
          >
            <BiChevronRight className="size-5" />
          </MiniMonthNavButton>
        </div>
      </div>

      <div className="grid grid-cols-7 overflow-visible">
        {MINI_WEEKDAY_LABELS.map((label, index) => (
          <div
            key={`${label}-${index}`}
            className={`flex h-[21px] items-center justify-center text-[12px] mb-2 ${
              index === todayWeekdayIndex
                ? "text-[#618fea] font-500 dark:text-[#7da2ff]"
                : "text-zinc-500"
            }`}
          >
            {label}
          </div>
        ))}

        {miniMonthDays.map((day, index) => {
          const dateKey = toDateKey(day);
          const isCurrentMonth = day.getMonth() === monthDate.getMonth();
          const isSelected = isSameDay(day, selectedDate);
          const isToday = isSameDay(day, today);
          const dayTasks = tasksByDate.get(dateKey) ?? [];
          const hasTasks = dayTasks.length > 0;
          const showCircle = isToday || isSelected;

          return (
            <button
              key={dateKey}
              type="button"
              onClick={() => onSelectDate(day)}
              onMouseEnter={(event) => {
                if (hasTasks) {
                  openDayPreview(day, dateKey, event.currentTarget);
                }
              }}
              onMouseLeave={() => {
                if (hasTasks) {
                  scheduleCloseDayPreview();
                }
              }}
              aria-label={formatSelectedDay(day)}
              aria-pressed={isSelected}
              aria-current={isToday ? "date" : undefined}
              className="group relative flex h-7 flex-col items-center justify-end overflow-visible pb-0.5"
            >
              <span className="relative flex size-[25px] shrink-0 items-center justify-center cursor-pointer">
                {showCircle ? (
                  <span
                    className={`absolute inset-0 rounded-full transition-[box-shadow,transform] group-hover:scale-105 ${
                      isToday
                        ? CALENDAR_TODAY_DATE_CIRCLE_CLASS
                        : "bg-[#d6d2d8]"
                    }`}
                    aria-hidden="true"
                  />
                ) : (
                  <span
                    className="absolute inset-0 rounded-full bg-zinc-150 opacity-0 transition-opacity group-hover:opacity-100 dark:bg-zinc-700/90"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`relative z-10 text-[12.5px] leading-none ${
                    showCircle
                      ? "font-semibold text-white"
                      : isCurrentMonth
                        ? "text-zinc-700 dark:text-zinc-200"
                        : "text-zinc-400 dark:text-zinc-500"
                  }`}
                >
                  {day.getDate()}
                </span>
              </span>
              {hasTasks ? (
                <span
                  className={`relative z-10 mt-0.5 size-[3px] shrink-0 -translate-y-[6px] rounded-full transition-opacity group-hover:opacity-0 ${
                    showCircle ? "" : "bg-[#d7dde9]"
                  }`}
                />
              ) : (
                <span
                  className="mt-0.5 size-[3px] shrink-0"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>
      {hoverPreview && (tasksByDate.get(hoverPreview.dateKey)?.length ?? 0) > 0 ? (
        <CalendarMiniMonthDayPreview
          day={hoverPreview.day}
          tasks={tasksByDate.get(hoverPreview.dateKey) ?? []}
          anchorRect={hoverPreview.anchorRect}
          onMouseEnter={clearHidePreviewTimeout}
          onMouseLeave={scheduleCloseDayPreview}
        />
      ) : null}
    </div>
  );
}
