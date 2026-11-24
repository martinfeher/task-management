export type CalendarTimedTaskOverlapSegment = {
  id: string;
  startMinutes: number;
  endMinutes: number;
  durationMinutes: number;
};

export type CalendarTimedTaskOverlapLayoutEntry = {
  isNarrow: boolean;
};

function timedSegmentsOverlap(
  a: CalendarTimedTaskOverlapSegment,
  b: CalendarTimedTaskOverlapSegment,
) {
  return a.startMinutes < b.endMinutes && b.startMinutes < a.endMinutes;
}

export function getCalendarTimedTaskOverlapLayout(
  segments: readonly CalendarTimedTaskOverlapSegment[],
): Map<string, CalendarTimedTaskOverlapLayoutEntry> {
  const layout = new Map<string, CalendarTimedTaskOverlapLayoutEntry>();

  for (const task of segments) {
    const overlapping = segments.filter(
      (other) => other.id !== task.id && timedSegmentsOverlap(task, other),
    );

    if (overlapping.length === 0) {
      layout.set(task.id, { isNarrow: false });
      continue;
    }

    const maxDuration = Math.max(
      task.durationMinutes,
      ...overlapping.map((other) => other.durationMinutes),
    );

    layout.set(task.id, {
      isNarrow: task.durationMinutes < maxDuration,
    });
  }

  return layout;
}

export function buildCalendarTimedTaskOverlapLayout<T>(
  tasks: readonly T[],
  getTiming: (task: T) => {
    dueTimeMinutes: number;
    dueDurationMinutes: number;
  },
  getLayoutKey: (task: T) => string,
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
  return getCalendarTimedTaskOverlapLayout(segments);
}