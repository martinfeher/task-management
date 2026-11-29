import type { CalendarViewTab } from "./calendar-view-settings";

export const CALENDAR_SIDEBAR_OPEN_BY_VIEW_SESSION_KEY =
  "todolist:calendar-sidebar-open-by-view";

/** First-open auto-close when the calendar grid is narrower than this. */
export const CALENDAR_SIDEBAR_AUTO_CLOSE_MAX_GRID_WIDTH_PX = 764;

const VALID_VIEWS = new Set<CalendarViewTab>([
  "day",
  "week",
  "month",
  "days",
  "weeks",
]);

export type CalendarSidebarOpenByView = Partial<Record<CalendarViewTab, boolean>>;

export function readCalendarSidebarOpenByView(): CalendarSidebarOpenByView {
  if (typeof window === "undefined") return {};

  try {
    const raw = window.sessionStorage.getItem(
      CALENDAR_SIDEBAR_OPEN_BY_VIEW_SESSION_KEY,
    );
    if (!raw) return {};

    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return {};

    const result: CalendarSidebarOpenByView = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!VALID_VIEWS.has(key as CalendarViewTab)) continue;
      if (typeof value !== "boolean") continue;
      result[key as CalendarViewTab] = value;
    }
    return result;
  } catch {
    return {};
  }
}

export function getSavedCalendarSidebarOpen(view: CalendarViewTab) {
  return readCalendarSidebarOpenByView()[view];
}

export function writeCalendarSidebarOpenForView(
  view: CalendarViewTab,
  open: boolean,
) {
  if (typeof window === "undefined") return;

  const next: CalendarSidebarOpenByView = {
    ...readCalendarSidebarOpenByView(),
    [view]: open,
  };
  window.sessionStorage.setItem(
    CALENDAR_SIDEBAR_OPEN_BY_VIEW_SESSION_KEY,
    JSON.stringify(next),
  );
}

export type ResolveCalendarSidebarOpenOptions = {
  gridWidthPx: number | null;
  currentOpen: boolean;
  savedByView?: CalendarSidebarOpenByView;
};

/**
 * Session memory for the right calendar panel:
 * - remembered toggle for this view → use it
 * - first open + grid &lt; 650px → closed
 * - first open + grid ≥ 650px (or unknown) → keep currentOpen
 */
export function resolveCalendarSidebarOpenForView(
  view: CalendarViewTab,
  {
    gridWidthPx,
    currentOpen,
    savedByView = readCalendarSidebarOpenByView(),
  }: ResolveCalendarSidebarOpenOptions,
): boolean {
  const saved = savedByView[view];
  if (saved !== undefined) return saved;

  if (
    gridWidthPx != null &&
    gridWidthPx < CALENDAR_SIDEBAR_AUTO_CLOSE_MAX_GRID_WIDTH_PX
  ) {
    return false;
  }

  return currentOpen;
}

export function measureCalendarGridWidthPx(
  root: ParentNode | null | undefined = typeof document !== "undefined"
    ? document
    : null,
): number | null {
  if (!root) return null;
  const grid = root.querySelector("[data-calendar-grid-view]");
  if (!(grid instanceof HTMLElement)) return null;
  const width = grid.getBoundingClientRect().width;
  return Number.isFinite(width) && width > 0 ? width : null;
}
