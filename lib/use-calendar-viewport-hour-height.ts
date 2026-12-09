"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  CALENDAR_COLLAPSE_EARLY_END_HOUR,
  CALENDAR_HOUR_END,
  getCalendarDisplayHours,
} from "@/lib/calendar-time-grid";

export const CALENDAR_DESKTOP_VISIBLE_HOUR_START = CALENDAR_COLLAPSE_EARLY_END_HOUR;
export const CALENDAR_DESKTOP_VISIBLE_HOUR_END = CALENDAR_HOUR_END;
export const CALENDAR_DESKTOP_VISIBLE_HOUR_COUNT =
  CALENDAR_DESKTOP_VISIBLE_HOUR_END - CALENDAR_DESKTOP_VISIBLE_HOUR_START + 1;

export const CALENDAR_FALLBACK_HOUR_HEIGHT_PX = 52;
export const CALENDAR_MIN_HOUR_HEIGHT_PX = 48;
export const CALENDAR_MAX_HOUR_HEIGHT_PX = 120;
const CALENDAR_DESKTOP_MIN_WIDTH_PX = 1024;

/** Below this viewport height, Days view shows 30-minute grid lines only. */
export const CALENDAR_DAYS_QUARTER_HOUR_LINES_MIN_HEIGHT_PX = 1200;

export function useCalendarDaysQuarterHourGridLines() {
  const [showQuarterHourLines, setShowQuarterHourLines] = useState(true);

  useEffect(() => {
    const mediaQuery = window.matchMedia(
      `(min-height: ${CALENDAR_DAYS_QUARTER_HOUR_LINES_MIN_HEIGHT_PX}px)`,
    );

    const update = () => {
      setShowQuarterHourLines(mediaQuery.matches);
    };

    update();
    mediaQuery.addEventListener("change", update);
    return () => mediaQuery.removeEventListener("change", update);
  }, []);

  return showQuarterHourLines;
}

export function getCalendarDesktopDisplayHours() {
  return getCalendarDisplayHours(true);
}

export type CalendarViewportHourHeight = {
  hourHeightPx: number;
  /** False until the timed grid has been measured at least once for this mount. */
  isHourHeightMeasured: boolean;
};

export function useCalendarViewportHourHeight(
  scrollRef: RefObject<HTMLElement | null>,
  hourColumnRef: RefObject<HTMLElement | null>,
  ready = true,
  /** When true, keep the current hour height (e.g. while dragging a task). */
  lock = false,
  visibleHourCount = CALENDAR_DESKTOP_VISIBLE_HOUR_COUNT,
  /** Remeasure when this changes (e.g. calendar view tab or multi-week layout). */
  layoutKey?: string,
): CalendarViewportHourHeight {
  const [hourHeightPx, setHourHeightPx] = useState(CALENDAR_FALLBACK_HOUR_HEIGHT_PX);
  const [isHourHeightMeasured, setIsHourHeightMeasured] = useState(false);
  const hourHeightRef = useRef(hourHeightPx);
  hourHeightRef.current = hourHeightPx;
  const lockRef = useRef(lock);
  lockRef.current = lock;

  useLayoutEffect(() => {
    if (!ready) {
      setIsHourHeightMeasured(false);
      return;
    }

    setIsHourHeightMeasured(false);

    const scrollEl = scrollRef.current;
    const hourColumn = hourColumnRef.current;
    if (!scrollEl || !hourColumn) {
      setHourHeightPx(CALENDAR_FALLBACK_HOUR_HEIGHT_PX);
      setIsHourHeightMeasured(true);
      return;
    }

    const mediaQuery = window.matchMedia(
      `(min-width: ${CALENDAR_DESKTOP_MIN_WIDTH_PX}px)`,
    );

    const measure = () => {
      // Resizing the grid mid-drag remaps pointer Y to a different time and
      // makes the drop preview jump (often upward).
      if (lockRef.current) return;

      if (!mediaQuery.matches) {
        setHourHeightPx(CALENDAR_FALLBACK_HOUR_HEIGHT_PX);
        setIsHourHeightMeasured(true);
        return;
      }

      const firstHourCell = hourColumn.firstElementChild;
      if (!(firstHourCell instanceof HTMLElement)) {
        setHourHeightPx(CALENDAR_FALLBACK_HOUR_HEIGHT_PX);
        setIsHourHeightMeasured(true);
        return;
      }

      const savedScrollTop = scrollEl.scrollTop;
      scrollEl.scrollTop = 0;

      const scrollRect = scrollEl.getBoundingClientRect();
      const firstHourRect = firstHourCell.getBoundingClientRect();
      const timedGridViewportTop = firstHourRect.top - scrollRect.top;
      const availableHeight = scrollEl.clientHeight - timedGridViewportTop;

      if (availableHeight <= 0) {
        scrollEl.scrollTop = savedScrollTop;
        setHourHeightPx(CALENDAR_FALLBACK_HOUR_HEIGHT_PX);
        setIsHourHeightMeasured(true);
        return;
      }

      const hourCount =
        visibleHourCount > 0
          ? visibleHourCount
          : CALENDAR_DESKTOP_VISIBLE_HOUR_COUNT;
      const nextHourHeight = availableHeight / hourCount;
      const clamped = Math.max(
        CALENDAR_MIN_HOUR_HEIGHT_PX,
        Math.min(CALENDAR_MAX_HOUR_HEIGHT_PX, nextHourHeight),
      );

      const previousHourHeight = hourHeightRef.current;
      setHourHeightPx((current) => (current === clamped ? current : clamped));

      let appliedScrollTop = savedScrollTop;
      if (
        previousHourHeight > 0 &&
        previousHourHeight !== clamped &&
        savedScrollTop > 0
      ) {
        appliedScrollTop = savedScrollTop * (clamped / previousHourHeight);
      }
      scrollEl.scrollTop = appliedScrollTop;
      setIsHourHeightMeasured(true);
    };

    measure();

    const observer = new ResizeObserver(() => {
      measure();
    });
    observer.observe(scrollEl);

    const handleMediaQueryChange = () => {
      measure();
    };
    mediaQuery.addEventListener("change", handleMediaQueryChange);

    return () => {
      observer.disconnect();
      mediaQuery.removeEventListener("change", handleMediaQueryChange);
    };
  }, [hourColumnRef, layoutKey, lock, ready, scrollRef, visibleHourCount]);

  return { hourHeightPx, isHourHeightMeasured };
}
