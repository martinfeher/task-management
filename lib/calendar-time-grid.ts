import type { MouseEvent, MutableRefObject, PointerEvent as ReactPointerEvent } from "react";
import {
  CALENDAR_TASK_FONT_CLASS,
  CALENDAR_TASK_TITLE_TEXT_CLASS,
} from "@/lib/calendar-layout";
import { formatMinutesForDisplay } from "@/lib/display-time-format";
import type { CalendarTaskModalAnchorRect } from "@/lib/calendar-task-modal-position";
import type { TimeFormatPreference } from "@/lib/time-format-preference";
import { normalizeDueTimeMinutes } from "@/lib/task-due-time";

export const CALENDAR_TIME_SLOT_MINUTES = 15;

export const CALENDAR_NEW_TASK_PREVIEW_EXTRA_HEIGHT_PX = 4;
export const CALENDAR_NEW_TASK_PREVIEW_BASE_MIN_HEIGHT_PX = 16;

export function getCalendarNewTaskPreviewHeight(hourHeightPx: number) {
  const baseHeight = Math.max(
    CALENDAR_NEW_TASK_PREVIEW_BASE_MIN_HEIGHT_PX,
    (CALENDAR_TIME_SLOT_MINUTES / 60) * hourHeightPx,
  );

  return baseHeight + CALENDAR_NEW_TASK_PREVIEW_EXTRA_HEIGHT_PX;
}

export function getCalendarNewTaskPreviewTop(slotTop: number) {
  return slotTop - CALENDAR_NEW_TASK_PREVIEW_EXTRA_HEIGHT_PX / 2;
}

export function getCalendarTaskPreviewHeight(
  durationMinutes: number,
  hourHeightPx: number,
  minHeightPx = 24,
) {
  return Math.max(minHeightPx, (durationMinutes / 60) * hourHeightPx);
}

export function normalizeCalendarTimedGridCreateDragRange(
  startMinutes: number,
  endMinutes: number,
): { startMinutes: number; endMinutes: number; durationMinutes: number } {
  const start = Math.min(startMinutes, endMinutes);
  let end = Math.max(startMinutes, endMinutes);
  if (end === start) {
    end = Math.min(start + CALENDAR_TIME_SLOT_MINUTES, 24 * 60);
  }

  return {
    startMinutes: start,
    endMinutes: end,
    durationMinutes: end - start,
  };
}

export function getCalendarTimedGridCreateDragPreviewLayout({
  startMinutes,
  endMinutes,
  hourStart,
  hourHeightPx,
  gridTopOffsetPx,
}: {
  startMinutes: number;
  endMinutes: number;
  hourStart: number;
  hourHeightPx: number;
  gridTopOffsetPx: number;
}) {
  const range = normalizeCalendarTimedGridCreateDragRange(
    startMinutes,
    endMinutes,
  );
  const slotTop = getTopForCalendarMinutes(
    range.startMinutes,
    hourStart,
    hourHeightPx,
    gridTopOffsetPx,
  );

  return {
    top: getCalendarNewTaskPreviewTop(slotTop),
    height: getCalendarTaskPreviewHeight(
      range.durationMinutes,
      hourHeightPx,
      getCalendarNewTaskPreviewHeight(hourHeightPx),
    ),
  };
}

/** Visual gap between timed tasks that start exactly when the previous one ends. */
export const CALENDAR_CONSECUTIVE_TASK_GAP_PX = 2;

export type CalendarConsecutiveTaskTiming = {
  id: string;
  dueTimeMinutes: number;
  dueDurationMinutes: number;
};

/** Negative height delta (px) when a task is immediately followed by another in the same column. */
export function getConsecutiveTimedTaskHeightAdjustments(
  tasks: readonly CalendarConsecutiveTaskTiming[],
): ReadonlyMap<string, number> {
  if (tasks.length === 0) return new Map();

  const startMinutes = new Set(tasks.map((task) => task.dueTimeMinutes));
  const heightDeltaById = new Map<string, number>();

  for (const task of tasks) {
    const endMinutes = task.dueTimeMinutes + task.dueDurationMinutes;
    heightDeltaById.set(
      task.id,
      startMinutes.has(endMinutes) ? -CALENDAR_CONSECUTIVE_TASK_GAP_PX : 0,
    );
  }

  return heightDeltaById;
}

/** Default timed block floor: vertical padding (5px×2) + one 16px title line. */
export const CALENDAR_TIMED_TASK_MIN_BLOCK_HEIGHT_PX = 26;

/** Timed blocks at 30+ minutes size strictly from the grid (duration / hour height). */
export function getCalendarTimedTaskBlockMinHeightPx(durationMinutes: number) {
  return durationMinutes >= 30 ? 0 : CALENDAR_TIMED_TASK_MIN_BLOCK_HEIGHT_PX;
}

export function getCalendarTimedTaskBlockHeight(
  durationMinutes: number,
  hourHeightPx: number,
  heightAdjustmentPx = 0,
  minHeightPx = CALENDAR_TIMED_TASK_MIN_BLOCK_HEIGHT_PX,
) {
  return Math.max(
    minHeightPx,
    (durationMinutes / 60) * hourHeightPx + heightAdjustmentPx,
  );
}

/** Don't show the new-task hover pill within this distance of a task's top/bottom edge. */
export const CALENDAR_NEW_TASK_HOVER_TASK_EDGE_SUPPRESS_PX = 14;

export type CalendarNewTaskHoverSuppressTask = {
  dueTimeMinutes: number;
  dueDurationMinutes: number;
  heightAdjustmentPx?: number;
};

export function shouldSuppressCalendarNewTaskHoverAtGridY(
  gridY: number,
  tasks: readonly CalendarNewTaskHoverSuppressTask[],
  hourStart: number,
  hourHeightPx: number,
  gridTopOffsetPx: number,
  edgeSuppressPx = CALENDAR_NEW_TASK_HOVER_TASK_EDGE_SUPPRESS_PX,
): boolean {
  for (const task of tasks) {
    const top = getTopForCalendarMinutes(
      task.dueTimeMinutes,
      hourStart,
      hourHeightPx,
      gridTopOffsetPx,
    );
    const height = getCalendarTimedTaskBlockHeight(
      task.dueDurationMinutes,
      hourHeightPx,
      task.heightAdjustmentPx ?? 0,
    );
    const bottom = top + height;

    if (
      (gridY >= top - edgeSuppressPx && gridY <= top + edgeSuppressPx) ||
      (gridY >= bottom - edgeSuppressPx && gridY <= bottom + edgeSuppressPx)
    ) {
      return true;
    }
  }

  return false;
}

export const CALENDAR_NEW_TASK_PREVIEW_CLASS =
  `calendar-new-task-hover-preview pointer-events-none absolute z-10 flex items-center overflow-hidden rounded-[7px] border border-[#EAEAF2] bg-[#e9e9f2] px-1.5 text-left leading-none ${CALENDAR_TASK_TITLE_TEXT_CLASS} ${CALENDAR_TASK_FONT_CLASS}`;

export const CALENDAR_NEW_TASK_MARKER_LINE_CLASS = "relative h-px bg-[#aaaaaa]";

export const CALENDAR_NEW_TASK_MARKER_LABEL_CLASS =
  "absolute -left-14 -top-2.5 text-[10px] font-semibold text-[#4f4f4f]";

export const CALENDAR_NEW_TASK_MARKER_DOT_CLASS =
  "absolute -right-1 -top-1 size-2 rounded-full bg-[#aaaaaa]";

/** First labeled hour in day/week timed grids (inclusive). */
export const CALENDAR_HOUR_START = 0;
/** Last labeled hour in day/week timed grids (inclusive). Grid ends at this hour + 1. */
export const CALENDAR_HOUR_END = 23;

/** Collapse early-morning hours up to (but not including) this hour when empty. */
export const CALENDAR_COLLAPSE_EARLY_END_HOUR = 6;
export const CALENDAR_COLLAPSE_EARLY_START_MINUTES = 1;
export const CALENDAR_COLLAPSE_EARLY_END_MINUTES =
  CALENDAR_COLLAPSE_EARLY_END_HOUR * 60;
export const CALENDAR_COLLAPSED_EARLY_HOURS_ROW_HEIGHT_PX = 24;

const DEFAULT_TIMED_TASK_DURATION_MINUTES = 60;

export type CalendarTimedTaskSlice = {
  dueDate: string | null;
  dueTimeMinutes: number | null;
  dueDurationMinutes: number | null;
};

export function getCalendarTimedGridHourStart(earlyHoursCollapsed: boolean) {
  return earlyHoursCollapsed
    ? CALENDAR_COLLAPSE_EARLY_END_HOUR
    : CALENDAR_HOUR_START;
}

export function getCalendarDisplayHours(
  earlyHoursCollapsed: boolean,
  hourEnd = CALENDAR_HOUR_END,
) {
  const hourStart = getCalendarTimedGridHourStart(earlyHoursCollapsed);
  return Array.from(
    { length: hourEnd - hourStart + 1 },
    (_, index) => hourStart + index,
  );
}

export function getCalendarTimedGridTopOffset(
  gridTopOffsetPx: number,
  earlyHoursCollapsed: boolean,
) {
  return (
    gridTopOffsetPx +
    (earlyHoursCollapsed ? CALENDAR_COLLAPSED_EARLY_HOURS_ROW_HEIGHT_PX : 0)
  );
}

function timedTaskOverlapsEarlyCollapseWindow(task: CalendarTimedTaskSlice) {
  const startMinutes = normalizeDueTimeMinutes(task.dueTimeMinutes);
  if (startMinutes === null) return false;

  const durationMinutes =
    task.dueDurationMinutes && task.dueDurationMinutes > 0
      ? task.dueDurationMinutes
      : DEFAULT_TIMED_TASK_DURATION_MINUTES;
  const endMinutes = startMinutes + durationMinutes;

  return (
    startMinutes < CALENDAR_COLLAPSE_EARLY_END_MINUTES &&
    endMinutes > CALENDAR_COLLAPSE_EARLY_START_MINUTES
  );
}

export function shouldCollapseCalendarEarlyHours({
  timedTasks,
  visibleDateKeys,
  nowMinutesOnVisibleToday,
}: {
  timedTasks: CalendarTimedTaskSlice[];
  visibleDateKeys: ReadonlySet<string>;
  nowMinutesOnVisibleToday: number | null;
}) {
  if (
    nowMinutesOnVisibleToday !== null &&
    nowMinutesOnVisibleToday >= CALENDAR_COLLAPSE_EARLY_START_MINUTES &&
    nowMinutesOnVisibleToday < CALENDAR_COLLAPSE_EARLY_END_MINUTES
  ) {
    return false;
  }

  for (const task of timedTasks) {
    if (!task.dueDate) continue;

    const dateKey = task.dueDate.slice(0, 10);
    if (!visibleDateKeys.has(dateKey)) continue;
    if (timedTaskOverlapsEarlyCollapseWindow(task)) {
      return false;
    }
  }

  return true;
}

export function isCalendarGridYInCollapsedEarlyBand(
  y: number,
  gridTopOffsetPx: number,
  earlyHoursCollapsed: boolean,
) {
  if (!earlyHoursCollapsed) return false;

  return (
    y >= gridTopOffsetPx &&
    y <
      gridTopOffsetPx + CALENDAR_COLLAPSED_EARLY_HOURS_ROW_HEIGHT_PX
  );
}

export function formatCalendarCollapsedEarlyHoursLabel(
  hourStart = CALENDAR_HOUR_START,
) {
  return `00:00 - ${String(hourStart).padStart(2, "0")}:00`;
}

export function formatCalendarCollapsedLateHoursLabel(
  hourEnd = CALENDAR_HOUR_END,
) {
  return `${String(hourEnd + 1).padStart(2, "0")}:00 - 00:00`;
}

export type CalendarDropSlot = {
  dateKey: string;
  dueTimeMinutes: number | null;
};

export type CalendarExternalDragTarget = CalendarDropSlot & {
  taskId: string;
  taskName: string;
};

export function snapToCalendarTimeSlot(
  minutes: number,
  timeSlotMinutes = CALENDAR_TIME_SLOT_MINUTES,
) {
  const snapped = Math.round(minutes / timeSlotMinutes) * timeSlotMinutes;
  return Math.max(0, Math.min(24 * 60 - timeSlotMinutes, snapped));
}

export function getMinutesFromCalendarGridY(
  y: number,
  hourStart: number,
  hourHeightPx: number,
  timeSlotMinutes = CALENDAR_TIME_SLOT_MINUTES,
  gridTopOffsetPx?: number,
) {
  const offset = gridTopOffsetPx ?? hourHeightPx;
  const rawMinutes = ((y - offset) / hourHeightPx + hourStart) * 60;
  return snapToCalendarTimeSlot(rawMinutes, timeSlotMinutes);
}

export function getTopForCalendarMinutes(
  minutes: number,
  hourStart: number,
  hourHeightPx: number,
  gridTopOffsetPx?: number,
) {
  const offset = gridTopOffsetPx ?? hourHeightPx;
  return offset + (minutes / 60 - hourStart) * hourHeightPx;
}

function readLiveHourHeightPxFromTimedGrid(timeColumn: HTMLElement): number | null {
  const firstHourInColumn = timeColumn.firstElementChild;
  if (firstHourInColumn instanceof HTMLElement) {
    const height = firstHourInColumn.getBoundingClientRect().height;
    if (height > 0) {
      return height;
    }
  }

  const grid = timeColumn.parentElement;
  const hourColumn = grid?.firstElementChild;
  if (hourColumn instanceof HTMLElement && hourColumn !== timeColumn) {
    const firstHour = hourColumn.firstElementChild;
    if (firstHour instanceof HTMLElement) {
      const height = firstHour.getBoundingClientRect().height;
      if (height > 0) {
        return height;
      }
    }
  }

  const fromAttribute = Number(timeColumn.getAttribute("data-hour-height"));
  return Number.isFinite(fromAttribute) && fromAttribute > 0
    ? fromAttribute
    : null;
}

export function readCalendarTimedGridColumnMetrics(column: HTMLElement): CalendarGridMetrics | null {
  const hourHeightPx = readLiveHourHeightPxFromTimedGrid(column);

  const resolvedHourHeightPx =
    hourHeightPx ?? Number(column.getAttribute("data-hour-height"));
  if (!Number.isFinite(resolvedHourHeightPx) || resolvedHourHeightPx <= 0) {
    return null;
  }

  const hourStart = Number(
    column.getAttribute("data-hour-start") ?? String(CALENDAR_COLLAPSE_EARLY_END_HOUR),
  );
  const gridTopOffsetRaw = column.getAttribute("data-grid-top-offset");
  const gridTopOffsetPx =
    gridTopOffsetRaw === null || gridTopOffsetRaw === ""
      ? resolvedHourHeightPx
      : Number(gridTopOffsetRaw);

  if (
    !Number.isFinite(hourStart) ||
    !Number.isFinite(gridTopOffsetPx)
  ) {
    return null;
  }

  return {
    hourStart,
    hourHeightPx: resolvedHourHeightPx,
    gridTopOffsetPx,
  };
}

/** Click-to-create timed tasks: same DOM metrics as drag/drop slot resolution. */
export function resolveCalendarTimedGridClickMinutesAtClientY(
  column: HTMLElement,
  clientY: number,
  hourCount: number,
): number | null {
  const metrics = readCalendarTimedGridColumnMetrics(column);
  if (!metrics) {
    return null;
  }

  const { hourStart, hourHeightPx, gridTopOffsetPx } = metrics;
  const rect = column.getBoundingClientRect();
  const y = clientY - rect.top;
  const dueTimeMinutes = getMinutesFromCalendarGridY(
    y,
    hourStart,
    hourHeightPx,
    CALENDAR_TIME_SLOT_MINUTES,
    gridTopOffsetPx,
  );
  const top = getTopForCalendarMinutes(
    dueTimeMinutes,
    hourStart,
    hourHeightPx,
    gridTopOffsetPx,
  );

  if (
    top < gridTopOffsetPx ||
    top > gridTopOffsetPx + hourCount * hourHeightPx
  ) {
    return null;
  }

  return dueTimeMinutes;
}

export function resolveCalendarTimedGridClickMinutes(
  event: MouseEvent<HTMLElement>,
  hourCount: number,
): number | null {
  const column = event.currentTarget;
  if (!(column instanceof HTMLElement)) {
    return null;
  }

  return resolveCalendarTimedGridClickMinutesAtClientY(
    column,
    event.clientY,
    hourCount,
  );
}

const CALENDAR_TIMED_GRID_CLICK_RETRY_MAX_ATTEMPTS = 32;

/** Retry on the next frames when hour metrics are still settling after a view mount. */
export function runCalendarTimedGridClickCreate(
  column: HTMLElement,
  clientY: number,
  hourCount: number,
  create: (dueTimeMinutes: number) => void,
) {
  let attemptsLeft = CALENDAR_TIMED_GRID_CLICK_RETRY_MAX_ATTEMPTS;

  const attempt = () => {
    const dueTimeMinutes = resolveCalendarTimedGridClickMinutesAtClientY(
      column,
      clientY,
      hourCount,
    );
    if (dueTimeMinutes !== null) {
      create(dueTimeMinutes);
      return;
    }

    attemptsLeft -= 1;
    if (attemptsLeft > 0) {
      requestAnimationFrame(attempt);
    }
  };

  attempt();
}

export type CalendarTimedGridCreateResult = {
  dueTimeMinutes: number;
  dueDurationMinutes: number | null;
  anchorRect: CalendarTaskModalAnchorRect | null;
};

export function getCalendarTimedGridCreateAnchorRect(
  column: HTMLElement,
  dueTimeMinutes: number,
  hourCount: number,
  dueDurationMinutes: number | null,
): CalendarTaskModalAnchorRect | null {
  const metrics = readCalendarTimedGridColumnMetrics(column);
  if (!metrics) {
    return null;
  }

  const { hourStart, hourHeightPx, gridTopOffsetPx } = metrics;
  const slotTop = getTopForCalendarMinutes(
    dueTimeMinutes,
    hourStart,
    hourHeightPx,
    gridTopOffsetPx,
  );
  if (
    slotTop < gridTopOffsetPx ||
    slotTop > gridTopOffsetPx + hourCount * hourHeightPx
  ) {
    return null;
  }

  const previewTop = getCalendarNewTaskPreviewTop(slotTop);
  const previewHeight =
    dueDurationMinutes != null && dueDurationMinutes > 0
      ? getCalendarTaskPreviewHeight(
          dueDurationMinutes,
          hourHeightPx,
          getCalendarNewTaskPreviewHeight(hourHeightPx),
        )
      : getCalendarNewTaskPreviewHeight(hourHeightPx);

  const columnRect = column.getBoundingClientRect();
  const top = columnRect.top + previewTop;
  const left = columnRect.left;
  const width = columnRect.width;
  const height = previewHeight;

  return {
    top,
    left,
    right: left + width,
    bottom: top + height,
    width,
    height,
  };
}

/** Resolves a drag-release or click on the timed grid, retrying while hour metrics settle. */
export function runCalendarTimedGridCreateCommit(
  column: HTMLElement,
  startClientY: number,
  endClientY: number,
  hourCount: number,
  dragged: boolean,
  commit: (result: CalendarTimedGridCreateResult) => void,
) {
  let attemptsLeft = CALENDAR_TIMED_GRID_CLICK_RETRY_MAX_ATTEMPTS;

  const attempt = () => {
    const startMinutes = resolveCalendarTimedGridClickMinutesAtClientY(
      column,
      startClientY,
      hourCount,
    );
    const endMinutes = resolveCalendarTimedGridClickMinutesAtClientY(
      column,
      endClientY,
      hourCount,
    );

    if (startMinutes === null || endMinutes === null) {
      attemptsLeft -= 1;
      if (attemptsLeft > 0) {
        requestAnimationFrame(attempt);
      }
      return;
    }

    if (dragged) {
      const range = normalizeCalendarTimedGridCreateDragRange(
        startMinutes,
        endMinutes,
      );
      commit({
        dueTimeMinutes: range.startMinutes,
        dueDurationMinutes: range.durationMinutes,
        anchorRect: getCalendarTimedGridCreateAnchorRect(
          column,
          range.startMinutes,
          hourCount,
          range.durationMinutes,
        ),
      });
      return;
    }

    commit({
      dueTimeMinutes: endMinutes,
      dueDurationMinutes: null,
      anchorRect: getCalendarTimedGridCreateAnchorRect(
        column,
        endMinutes,
        hourCount,
        null,
      ),
    });
  };

  attempt();
}

const CALENDAR_TIMED_GRID_CREATE_DRAG_THRESHOLD_PX = 3;

export type BindCalendarTimedGridCreateGestureOptions = {
  hourCount: number;
  suppressTaskClickRef: MutableRefObject<boolean>;
  isBlocked?: () => boolean;
  onGestureStart?: () => void;
  onGestureEnd?: () => void;
  onRangeChange?: (
    range: { startMinutes: number; endMinutes: number } | null,
  ) => void;
  onCommit: (result: CalendarTimedGridCreateResult) => void;
};

/** Pointer drag/click on empty grid space — commits on pointer up (click often won't fire after drag). */
export function bindCalendarTimedGridCreateGesture(
  event: ReactPointerEvent<HTMLElement>,
  options: BindCalendarTimedGridCreateGestureOptions,
) {
  if (event.button !== 0) return;

  const column = event.currentTarget;
  if (!(column instanceof HTMLElement)) return;

  if (
    event.target instanceof Element &&
    event.target.closest("[data-calendar-timed-task-block]")
  ) {
    return;
  }

  if (options.isBlocked?.()) return;

  const pointerId = event.pointerId;
  const startClientY = event.clientY;
  const startClientX = event.clientX;
  let dragStarted = false;

  try {
    column.setPointerCapture(pointerId);
  } catch {
    // Pointer capture is best-effort (e.g. disabled in some test environments).
  }

  options.onGestureStart?.();

  function cleanup() {
    try {
      if (column.hasPointerCapture(pointerId)) {
        column.releasePointerCapture(pointerId);
      }
    } catch {
      // ignore
    }

    options.onGestureEnd?.();
    options.onRangeChange?.(null);
    document.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerup", onPointerUp);
    document.removeEventListener("pointercancel", onPointerUp);
  }

  function onPointerMove(moveEvent: PointerEvent) {
    if (moveEvent.pointerId !== pointerId) return;

    if (!dragStarted) {
      const dx = moveEvent.clientX - startClientX;
      const dy = moveEvent.clientY - startClientY;
      if (Math.hypot(dx, dy) < CALENDAR_TIMED_GRID_CREATE_DRAG_THRESHOLD_PX) {
        return;
      }
      dragStarted = true;
    }

    const startMinutes = resolveCalendarTimedGridClickMinutesAtClientY(
      column,
      startClientY,
      options.hourCount,
    );
    const endMinutes = resolveCalendarTimedGridClickMinutesAtClientY(
      column,
      moveEvent.clientY,
      options.hourCount,
    );
    if (startMinutes === null || endMinutes === null) return;

    const range = normalizeCalendarTimedGridCreateDragRange(
      startMinutes,
      endMinutes,
    );
    options.onRangeChange?.({
      startMinutes: range.startMinutes,
      endMinutes: range.endMinutes,
    });
  }

  function onPointerUp(upEvent: PointerEvent) {
    if (upEvent.pointerId !== pointerId) return;

    cleanup();

    if (options.isBlocked?.()) return;

    runCalendarTimedGridCreateCommit(
      column,
      startClientY,
      upEvent.clientY,
      options.hourCount,
      dragStarted,
      (result) => {
        options.suppressTaskClickRef.current = true;
        options.onCommit(result);
      },
    );
  }

  document.addEventListener("pointermove", onPointerMove);
  document.addEventListener("pointerup", onPointerUp);
  document.addEventListener("pointercancel", onPointerUp);
}

export function getCalendarTimedGridHeightPx(
  hourCount: number,
  hourHeightPx: number,
  gridTopOffsetPx = 0,
) {
  return gridTopOffsetPx + hourCount * hourHeightPx;
}

export function getCalendarTimedGridScrollTop({
  scrollContainerHeightPx,
  gridHeightPx,
  firstTaskTopPx,
  currentTimeTopPx,
  preferCurrentTime = false,
  topPaddingPx = 8,
  anchorTopPx = null,
  anchorHeightPx = 0,
  anchorAlignment = "start",
}: {
  scrollContainerHeightPx: number;
  gridHeightPx: number;
  firstTaskTopPx: number | null;
  currentTimeTopPx: number | null;
  preferCurrentTime?: boolean;
  topPaddingPx?: number;
  anchorTopPx?: number | null;
  anchorHeightPx?: number;
  anchorAlignment?: "start" | "center" | "end";
}) {
  let targetScrollTop = 0;

  if (anchorTopPx !== null) {
    if (anchorAlignment === "end") {
      targetScrollTop =
        anchorTopPx + anchorHeightPx - scrollContainerHeightPx + topPaddingPx;
    } else if (anchorAlignment === "center") {
      targetScrollTop =
        anchorTopPx +
        anchorHeightPx / 2 -
        scrollContainerHeightPx / 2;
    } else {
      targetScrollTop = anchorTopPx - topPaddingPx;
    }
    targetScrollTop = Math.max(0, targetScrollTop);
  } else if (firstTaskTopPx !== null) {
    targetScrollTop = Math.max(0, firstTaskTopPx - topPaddingPx);
  } else if (
    preferCurrentTime &&
    currentTimeTopPx !== null &&
    currentTimeTopPx >= 0 &&
    currentTimeTopPx <= gridHeightPx
  ) {
    targetScrollTop = Math.max(
      0,
      currentTimeTopPx - scrollContainerHeightPx / 3,
    );
  }

  const maxScrollTop = Math.max(0, gridHeightPx - scrollContainerHeightPx);
  return Math.min(targetScrollTop, maxScrollTop);
}

export function formatCalendarSlotTimeLabel(
  minutes: number,
  preference?: TimeFormatPreference,
) {
  return formatMinutesForDisplay(minutes, preference) ?? "";
}

export function isCalendarSlotWithinTimedGrid(
  dueTimeMinutes: number | null,
  hourStart: number,
  hourHeightPx: number,
  hourCount: number,
  gridTopOffsetPx?: number,
) {
  if (dueTimeMinutes === null) return false;

  const offset = gridTopOffsetPx ?? hourHeightPx;
  const top = getTopForCalendarMinutes(
    dueTimeMinutes,
    hourStart,
    hourHeightPx,
    gridTopOffsetPx,
  );
  return top >= offset && top <= offset + hourCount * hourHeightPx;
}

export type CalendarGridMetrics = {
  hourStart: number;
  hourHeightPx: number;
  gridTopOffsetPx: number;
};

export function resolveCalendarSlotFromPoint(
  clientX: number,
  clientY: number,
  hourStart = CALENDAR_HOUR_START,
  hourHeightPx = 52,
  timeAnchorClientY: number = clientY,
  /** When set, ignore live DOM grid metrics (keeps drag previews stable). */
  frozenGridMetrics?: CalendarGridMetrics | null,
): CalendarDropSlot | null {
  const element = document.elementFromPoint(clientX, clientY);
  if (!(element instanceof Element)) return null;

  const dayCell = element.closest("[data-calendar-day]");
  if (!(dayCell instanceof HTMLElement)) return null;

  const dateKey = dayCell.getAttribute("data-calendar-day");
  if (!dateKey) return null;

  if (!dayCell.hasAttribute("data-calendar-time-grid")) {
    // Explicit all-day row cells must stay all-day — do not project onto the
    // timed grid for the same date (that killed all-day drop preview/save).
    if (dayCell.hasAttribute("data-calendar-all-day")) {
      return { dateKey, dueTimeMinutes: null };
    }

    const timedGrid = dayCell.ownerDocument.querySelector<HTMLElement>(
      `[data-calendar-day="${CSS.escape(dateKey)}"][data-calendar-time-grid]`,
    );
    if (timedGrid) {
      const resolvedHourStart =
        frozenGridMetrics?.hourStart ??
        Number(
          timedGrid.getAttribute("data-hour-start") ?? String(hourStart),
        );
      const resolvedHourHeightPx =
        frozenGridMetrics?.hourHeightPx ??
        Number(
          timedGrid.getAttribute("data-hour-height") ?? String(hourHeightPx),
        );
      const gridTopOffsetPx =
        frozenGridMetrics?.gridTopOffsetPx ??
        Number(
          timedGrid.getAttribute("data-grid-top-offset") ??
            String(resolvedHourHeightPx),
        );
      const rect = timedGrid.getBoundingClientRect();
      const y = timeAnchorClientY - rect.top;

      return {
        dateKey,
        dueTimeMinutes: getMinutesFromCalendarGridY(
          y,
          resolvedHourStart,
          resolvedHourHeightPx,
          CALENDAR_TIME_SLOT_MINUTES,
          gridTopOffsetPx,
        ),
      };
    }

    return { dateKey, dueTimeMinutes: null };
  }

  const resolvedHourStart =
    frozenGridMetrics?.hourStart ??
    Number(dayCell.getAttribute("data-hour-start") ?? String(hourStart));
  const resolvedHourHeightPx =
    frozenGridMetrics?.hourHeightPx ??
    Number(dayCell.getAttribute("data-hour-height") ?? String(hourHeightPx));
  const gridTopOffsetPx =
    frozenGridMetrics?.gridTopOffsetPx ??
    Number(
      dayCell.getAttribute("data-grid-top-offset") ??
        String(resolvedHourHeightPx),
    );

  const rect = dayCell.getBoundingClientRect();
  const y = timeAnchorClientY - rect.top;

  return {
    dateKey,
    dueTimeMinutes: getMinutesFromCalendarGridY(
      y,
      resolvedHourStart,
      resolvedHourHeightPx,
      CALENDAR_TIME_SLOT_MINUTES,
      gridTopOffsetPx,
    ),
  };
}
