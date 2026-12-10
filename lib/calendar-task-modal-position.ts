import type { CSSProperties } from "react";
import { peekCalendarTaskEditorSession } from "@/lib/calendar-task-editor-context";
import { parseRecurrenceRule } from "@/lib/task-recurrence";

export const CALENDAR_TASK_MODAL_GAP_PX = 8;
export const CALENDAR_TASK_MODAL_VIEWPORT_PADDING_PX = 24;
export const CALENDAR_TASK_MODAL_WIDTH_PX = 750;
export const CALENDAR_TASK_MODAL_MIN_HEIGHT_PX = 590;
/** Preferred modal height as a fraction of viewport height (non-recurring tasks). */
export const CALENDAR_TASK_MODAL_HEIGHT_VH = 65;
export const CALENDAR_TASK_MODAL_MAX_VIEWPORT_OFFSET_PX = 48;

export function getCalendarTaskModalHeightPx(
  viewportHeight: number,
): number {
  const maxAllowed = Math.max(
    0,
    viewportHeight - CALENDAR_TASK_MODAL_MAX_VIEWPORT_OFFSET_PX,
  );
  const preferred = Math.max(
    CALENDAR_TASK_MODAL_MIN_HEIGHT_PX,
    viewportHeight * (CALENDAR_TASK_MODAL_HEIGHT_VH / 100),
  );
  return Math.min(preferred, maxAllowed);
}

/** Scale width with height so the 750×590 base aspect ratio is preserved above 590px. */
export function getCalendarTaskModalWidthPx(
  viewportHeight: number,
  viewportWidth = typeof window !== "undefined" ? window.innerWidth : 1200,
): number {
  const height = getCalendarTaskModalHeightPx(viewportHeight);
  const maxWidth = Math.max(
    CALENDAR_TASK_MODAL_WIDTH_PX,
    viewportWidth - CALENDAR_TASK_MODAL_VIEWPORT_PADDING_PX * 2,
  );

  if (height <= CALENDAR_TASK_MODAL_MIN_HEIGHT_PX) {
    return Math.min(CALENDAR_TASK_MODAL_WIDTH_PX, maxWidth);
  }

  const scaledWidth = Math.round(
    CALENDAR_TASK_MODAL_WIDTH_PX *
      (height / CALENDAR_TASK_MODAL_MIN_HEIGHT_PX),
  );

  return Math.min(scaledWidth, maxWidth);
}
/** Extra narrowing applied only to recurring task modals in calendar view. */
export const CALENDAR_RECURRING_TASK_MODAL_WIDTH_OFFSET_PX = 15;
/** Recurring task modal: 40% narrower than the standard calendar task modal. */
export const CALENDAR_RECURRING_TASK_POPUP_WIDTH_PX =
  Math.round(CALENDAR_TASK_MODAL_WIDTH_PX * 0.6) -
  CALENDAR_RECURRING_TASK_MODAL_WIDTH_OFFSET_PX;
/** Fixed height of the recurring task popup shown beside a calendar event. */
export const CALENDAR_RECURRING_TASK_POPUP_HEIGHT_PX = 312;
/** Horizontal gap between a calendar task block and the recurring task popup. */
export const CALENDAR_RECURRING_TASK_POPUP_GAP_PX = 2;
/** Side gap for Complete/Delete/Schedule repeating scope menus beside timed blocks. */
export const CALENDAR_RECURRENCE_SCOPE_POPOVER_GAP_PX = -2;
/** Extra editor height so the note area fills the modal body (calendar view). */
export const CALENDAR_TASK_MODAL_EDITOR_MIN_HEIGHT_EXTRA_PX = 47;
/** Bottom action row height in the calendar task modal (icons vertically centered). */
export const CALENDAR_TASK_MODAL_FOOTER_MIN_HEIGHT_PX = 44;
/** Recurring calendar task modal footer: 15% shorter than the standard modal footer. */
export const CALENDAR_RECURRING_TASK_MODAL_FOOTER_MIN_HEIGHT_PX = Math.round(
  CALENDAR_TASK_MODAL_FOOTER_MIN_HEIGHT_PX * 0.85,
);
/** Fade/blur out and in when navigating between tasks in the modal (each phase). */
export const CALENDAR_TASK_MODAL_CONTENT_SWITCH_MS = 125;
export const CALENDAR_TASK_MODAL_CONTENT_SWITCH_TOTAL_MS = 250;
export const CALENDAR_TASK_MODAL_MIN_WIDTH_PX = CALENDAR_TASK_MODAL_WIDTH_PX;
export const CALENDAR_TASK_MODAL_MAX_WIDTH_PX = CALENDAR_TASK_MODAL_WIDTH_PX;

/** Calendar task item -> task modal (Focus Blur open). */
export const CALENDAR_TASK_MODAL_OPEN_TRANSITION_MS = 80;
export const CALENDAR_TASK_MODAL_OPEN_TRANSITION_EASING =
  "cubic-bezier(0.2, 0.8, 0.2, 1)";
/** A remembered click origin is only valid for the modal that opens right after it. */
const CALENDAR_TASK_OPEN_ORIGIN_MAX_AGE_MS = 1000;

export type CalendarTaskModalAnchorRect = Pick<
  DOMRect,
  "top" | "left" | "right" | "bottom" | "width" | "height"
>;

export type CalendarTaskOpenOrigin = {
  rect: CalendarTaskModalAnchorRect;
  backgroundColor: string;
  borderRadius: string;
  capturedAt: number;
};

let lastCalendarTaskOpenOrigin: CalendarTaskOpenOrigin | null = null;

/**
 * Records the geometry/color of the calendar task item that was just activated
 * so the task modal can grow out of it. Call from a capture-phase listener so it
 * runs before the click handler opens the modal.
 */
export function rememberCalendarTaskOpenOrigin(target: EventTarget | null) {
  if (typeof window === "undefined" || !(target instanceof Element)) return;
  if (target.closest(".calendar-task-checkbox")) return;

  const item = target.closest<HTMLElement>(".calendar-task-item");
  if (!item) return;

  const rect = item.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  const style = window.getComputedStyle(item);
  lastCalendarTaskOpenOrigin = {
    rect: {
      top: rect.top,
      left: rect.left,
      right: rect.right,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
    },
    backgroundColor: style.backgroundColor,
    borderRadius: style.borderTopLeftRadius,
    capturedAt: performance.now(),
  };
}

/**
 * Returns the most recent click origin if it is fresh. Intentionally not
 * cleared on read so React Strict Mode's double effect run still animates.
 */
/** Transform-origin for Origin Zoom, in coordinates local to the modal element. */
export function computeCalendarTaskModalTransformOrigin(
  dialogRect: Pick<DOMRectReadOnly, "left" | "top">,
  anchorRect: CalendarTaskModalAnchorRect,
): string {
  const centerX = anchorRect.left + anchorRect.width / 2;
  const centerY = anchorRect.top + anchorRect.height / 2;
  return `${centerX - dialogRect.left}px ${centerY - dialogRect.top}px`;
}

export function peekCalendarTaskOpenOrigin(): CalendarTaskOpenOrigin | null {
  if (!lastCalendarTaskOpenOrigin) return null;
  if (
    performance.now() - lastCalendarTaskOpenOrigin.capturedAt >
    CALENDAR_TASK_OPEN_ORIGIN_MAX_AGE_MS
  ) {
    lastCalendarTaskOpenOrigin = null;
    return null;
  }
  return lastCalendarTaskOpenOrigin;
}

/** Modal close (Focus Blur on the panel; backdrop opacity only). */
export const CALENDAR_TASK_MODAL_CLOSE_TRANSITION_MS = 140;
export const CALENDAR_TASK_MODAL_CLOSE_TRANSITION_EASING = "ease-in";
/** Modal shrinks to bottom-right while a task image preview is open. */
export const CALENDAR_TASK_MODAL_IMAGE_PREVIEW_MINIMIZE_MS = 294;
export const CALENDAR_TASK_MODAL_IMAGE_PREVIEW_MINIMIZE_EASING =
  "cubic-bezier(0.22, 1, 0.36, 1)";
/** Expand from the preview chip back to center (40% faster than minimize). */
export const CALENDAR_TASK_MODAL_IMAGE_PREVIEW_RESTORE_MS = Math.round(
  CALENDAR_TASK_MODAL_IMAGE_PREVIEW_MINIMIZE_MS * 0.6,
);
export const CALENDAR_TASK_MODAL_IMAGE_PREVIEW_RESTORE_EASING =
  "cubic-bezier(0.16, 1, 0.3, 1)";

/** Matches `CALENDAR_TASK_ID_DATA_ATTR` in `calendar-task-color-menu.tsx`. */
const CALENDAR_TASK_ID_ATTR = "data-calendar-task-id";

export type CalendarTaskCloseTarget = {
  rect: CalendarTaskModalAnchorRect;
  backgroundColor: string;
  borderRadius: string;
};

/**
 * Finds the on-screen calendar item for a task so the closing modal can shrink
 * back into it. Returns null when the item isn't rendered or is out of view.
 */
export function findCalendarTaskCloseTarget(
  taskId: string,
  occurrenceDateKey?: string | null,
): CalendarTaskCloseTarget | null {
  if (typeof document === "undefined") return null;

  let candidates = Array.from(
    document.querySelectorAll<HTMLElement>(
      `[${CALENDAR_TASK_ID_ATTR}="${CSS.escape(taskId)}"]`,
    ),
  );

  if (occurrenceDateKey) {
    const scoped = candidates.filter((candidate) => {
      const dayColumn = candidate.closest<HTMLElement>("[data-calendar-day]");
      return dayColumn?.getAttribute("data-calendar-day") === occurrenceDateKey;
    });
    if (scoped.length > 0) {
      candidates = scoped;
    }
  }

  for (const candidate of candidates) {
    const item =
      candidate.matches(".calendar-task-item") ||
      candidate.matches("[data-calendar-timed-task-block]")
        ? candidate
        : candidate.closest<HTMLElement>(
            ".calendar-task-item, [data-calendar-timed-task-block]",
          );
    if (!item) continue;

    const rect = item.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    const isInViewport =
      rect.bottom > 0 &&
      rect.right > 0 &&
      rect.top < window.innerHeight &&
      rect.left < window.innerWidth;
    if (!isInViewport) continue;

    const style = window.getComputedStyle(item);
    return {
      rect: {
        top: rect.top,
        left: rect.left,
        right: rect.right,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
      },
      backgroundColor: style.backgroundColor,
      borderRadius: style.borderTopLeftRadius,
    };
  }

  return null;
}

/**
 * Recurring task editor shown beside the calendar grid (no backdrop). The grid
 * still receives clicks; the first click should dismiss this popup, not create
 * a new task.
 */
export function isCalendarRecurringSidePopupOpen(
  openTaskId: string | null,
  task: { recurrenceRule?: string | null } | null | undefined,
  options: { isNewTaskDraft?: boolean } = {},
): boolean {
  if (!openTaskId || !task || options.isNewTaskDraft) {
    return false;
  }
  if (!parseRecurrenceRule(task.recurrenceRule)) {
    return false;
  }

  const session = peekCalendarTaskEditorSession(openTaskId);
  const occurrenceKey = session?.occurrenceDateKey;
  const liveTarget = findCalendarTaskCloseTarget(openTaskId, occurrenceKey);
  return Boolean(liveTarget?.rect ?? session?.anchorRect);
}

export function getCalendarTaskClickAnchorRect(
  element: HTMLElement,
): CalendarTaskModalAnchorRect {
  const anchor =
    element.closest<HTMLElement>("[data-calendar-timed-task-block]") ?? element;
  const rect = anchor.getBoundingClientRect();

  return {
    top: rect.top,
    left: rect.left,
    right: rect.right,
    bottom: rect.bottom,
    width: rect.width,
    height: rect.height,
  };
}

export function getCalendarTaskModalWidth(
  viewportWidth = window.innerWidth,
  viewportHeight = window.innerHeight,
) {
  return getCalendarTaskModalWidthPx(viewportHeight, viewportWidth);
}

export function resolveCalendarGridContentBounds():
  | { left: number; right: number }
  | undefined {
  if (typeof document === "undefined") return undefined;

  const gridView = document.querySelector<HTMLElement>(
    "[data-calendar-grid-view]",
  );
  if (!gridView) return undefined;

  const rect = gridView.getBoundingClientRect();
  if (rect.width <= 0) return undefined;

  return { left: rect.left, right: rect.right };
}

export function computeCalendarRecurrenceScopePopoverPosition(
  anchorRect: CalendarTaskModalAnchorRect,
  menuWidth: number,
  menuHeight: number,
  calendarBounds?: { left: number; right: number },
): { left: number; top: number } {
  const gap = CALENDAR_RECURRENCE_SCOPE_POPOVER_GAP_PX;
  const padding = CALENDAR_TASK_MODAL_VIEWPORT_PADDING_PX;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const boundsLeft = Math.max(calendarBounds?.left ?? 0, padding);
  const boundsRight = Math.min(
    calendarBounds?.right ?? viewportWidth,
    viewportWidth - padding,
  );

  const spaceRight = Math.max(0, boundsRight - (anchorRect.right + gap));
  const spaceLeft = Math.max(0, anchorRect.left - gap - boundsLeft);

  let placeOnRight: boolean;
  if (spaceRight >= menuWidth && spaceLeft >= menuWidth) {
    placeOnRight = spaceRight >= spaceLeft;
  } else if (spaceRight >= menuWidth) {
    placeOnRight = true;
  } else if (spaceLeft >= menuWidth) {
    placeOnRight = false;
  } else {
    placeOnRight = spaceRight >= spaceLeft;
  }

  let left = placeOnRight
    ? anchorRect.right + gap
    : anchorRect.left - gap - menuWidth;
  left = Math.max(boundsLeft, Math.min(left, boundsRight - menuWidth));

  let top = anchorRect.top;
  top = Math.max(padding, Math.min(top, viewportHeight - menuHeight - padding));

  return { left, top };
}

export function computeCalendarRecurringTaskPopupStyle(
  anchorRect: CalendarTaskModalAnchorRect,
  calendarBounds?: { left: number; right: number },
): CSSProperties {
  const gap = CALENDAR_RECURRING_TASK_POPUP_GAP_PX;
  const padding = CALENDAR_TASK_MODAL_VIEWPORT_PADDING_PX;
  const width = CALENDAR_RECURRING_TASK_POPUP_WIDTH_PX;
  const height = CALENDAR_RECURRING_TASK_POPUP_HEIGHT_PX;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const gridBounds = calendarBounds ?? resolveCalendarGridContentBounds();
  const boundsLeft = Math.max(gridBounds?.left ?? 0, padding);
  const boundsRight = Math.min(
    gridBounds?.right ?? viewportWidth,
    viewportWidth - padding,
  );

  const spaceRight = Math.max(0, boundsRight - (anchorRect.right + gap));
  const spaceLeft = Math.max(0, anchorRect.left - gap - boundsLeft);

  let placeOnRight: boolean;
  if (spaceRight >= width && spaceLeft >= width) {
    placeOnRight = spaceRight >= spaceLeft;
  } else if (spaceRight >= width) {
    placeOnRight = true;
  } else if (spaceLeft >= width) {
    placeOnRight = false;
  } else {
    placeOnRight = spaceRight >= spaceLeft;
  }

  let left = placeOnRight
    ? anchorRect.right + gap
    : anchorRect.left - gap - width;
  left = Math.max(boundsLeft, Math.min(left, boundsRight - width));

  let top = anchorRect.top + anchorRect.height / 2 - height / 2;
  top = Math.max(padding, Math.min(top, viewportHeight - height - padding));

  return {
    position: "fixed",
    left,
    top,
    width,
    height,
    maxHeight: Math.max(200, viewportHeight - padding * 2),
  };
}

export function computeCalendarTaskModalStyle(
  anchorRect: CalendarTaskModalAnchorRect,
  modalWidth: number,
): CSSProperties {
  const gap = CALENDAR_TASK_MODAL_GAP_PX;
  const padding = CALENDAR_TASK_MODAL_VIEWPORT_PADDING_PX;
  const viewportHeight = window.innerHeight;
  const viewportWidth = window.innerWidth;
  const anchorCenterY = anchorRect.top + anchorRect.height / 2;
  const placeAbove = anchorCenterY > viewportHeight / 2;

  let left = anchorRect.left + anchorRect.width / 2 - modalWidth / 2;
  left = Math.max(
    padding,
    Math.min(left, viewportWidth - modalWidth - padding),
  );

  if (placeAbove) {
    return {
      position: "fixed",
      left,
      bottom: viewportHeight - anchorRect.top + gap,
      width: modalWidth,
      maxHeight: Math.max(200, anchorRect.top - gap - padding),
    };
  }

  return {
    position: "fixed",
    left,
    top: anchorRect.bottom + gap,
    width: modalWidth,
    maxHeight: Math.max(
      200,
      viewportHeight - anchorRect.bottom - gap - padding,
    ),
  };
}
