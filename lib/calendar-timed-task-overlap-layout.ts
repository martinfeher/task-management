export type CalendarTimedTaskOverlapSegment = {
  id: string;
  startMinutes: number;
  endMinutes: number;
  durationMinutes: number;
};

/** Above this max/min duration ratio, shorter tasks stack above longer (not 50/50 columns). */
export const CALENDAR_TIMED_TASK_OVERLAP_SIDE_BY_SIDE_MAX_RATIO = 2;

export type CalendarTimedTaskOverlapVariant =
  | "default"
  | "narrow"
  | "sideColumn"
  | "stackedShort"
  | "stackedLong";

export type CalendarTimedTaskOverlapLayoutEntry = {
  variant: CalendarTimedTaskOverlapVariant;
  columnIndex?: number;
  columnCount?: number;
};

/** @deprecated Use `entry.variant === "narrow"` */
export function isCalendarTimedTaskOverlapNarrow(
  entry: CalendarTimedTaskOverlapLayoutEntry,
): boolean {
  return entry.variant === "narrow";
}

function timedSegmentsOverlap(
  a: CalendarTimedTaskOverlapSegment,
  b: CalendarTimedTaskOverlapSegment,
) {
  return a.startMinutes < b.endMinutes && b.startMinutes < a.endMinutes;
}

function getDayViewOverlapLayout(
  segments: readonly CalendarTimedTaskOverlapSegment[],
): Map<string, CalendarTimedTaskOverlapLayoutEntry> {
  const layout = new Map<string, CalendarTimedTaskOverlapLayoutEntry>();

  for (const task of segments) {
    const overlapping = segments.filter(
      (other) => other.id !== task.id && timedSegmentsOverlap(task, other),
    );

    if (overlapping.length === 0) {
      layout.set(task.id, { variant: "default" });
      continue;
    }

    const maxDuration = Math.max(
      task.durationMinutes,
      ...overlapping.map((other) => other.durationMinutes),
    );

    layout.set(task.id, {
      variant: task.durationMinutes < maxDuration ? "narrow" : "default",
    });
  }

  return layout;
}

function getMultiDayOverlapLayout(
  segments: readonly CalendarTimedTaskOverlapSegment[],
): Map<string, CalendarTimedTaskOverlapLayoutEntry> {
  const layout = new Map<string, CalendarTimedTaskOverlapLayoutEntry>();

  for (const task of segments) {
    const overlapping = segments.filter(
      (other) => other.id !== task.id && timedSegmentsOverlap(task, other),
    );

    if (overlapping.length === 0) {
      layout.set(task.id, { variant: "default" });
      continue;
    }

    const groupIds = new Set([
      task.id,
      ...overlapping.map((other) => other.id),
    ]);
    const group = segments.filter((segment) => groupIds.has(segment.id));
    const maxDuration = Math.max(...group.map((segment) => segment.durationMinutes));
    const minDuration = Math.min(...group.map((segment) => segment.durationMinutes));
    const durationRatio = maxDuration / Math.max(1, minDuration);

    if (durationRatio > CALENDAR_TIMED_TASK_OVERLAP_SIDE_BY_SIDE_MAX_RATIO) {
      layout.set(task.id, {
        variant:
          task.durationMinutes < maxDuration ? "stackedShort" : "stackedLong",
      });
      continue;
    }

    const sortedGroup = [...group].sort(
      (left, right) =>
        left.startMinutes - right.startMinutes ||
        left.id.localeCompare(right.id),
    );
    const columnIndex = sortedGroup.findIndex((segment) => segment.id === task.id);

    layout.set(task.id, {
      variant: "sideColumn",
      columnIndex,
      columnCount: sortedGroup.length,
    });
  }

  return layout;
}

export function getCalendarTimedTaskOverlapLayout(
  segments: readonly CalendarTimedTaskOverlapSegment[],
  preset: "day" | "multiDay" = "multiDay",
): Map<string, CalendarTimedTaskOverlapLayoutEntry> {
  return preset === "day"
    ? getDayViewOverlapLayout(segments)
    : getMultiDayOverlapLayout(segments);
}

export type CalendarTimedTaskOverlapLayoutPreset = "day" | "multiDay";

export function buildCalendarTimedTaskOverlapLayout<T>(
  tasks: readonly T[],
  getTiming: (task: T) => {
    dueTimeMinutes: number;
    dueDurationMinutes: number;
  },
  getLayoutKey: (task: T) => string,
  preset: CalendarTimedTaskOverlapLayoutPreset = "multiDay",
) {
  const segments: CalendarTimedTaskOverlapSegment[] = tasks.map((task) => {
    const timing = getTiming(task);
    return {
      id: getLayoutKey(task),
      startMinutes: timing.dueTimeMinutes,
      endMinutes: timing.dueTimeMinutes + timing.dueDurationMinutes,
      durationMinutes: timing.dueDurationMinutes,
    };
  });
  return getCalendarTimedTaskOverlapLayout(segments, preset);
}