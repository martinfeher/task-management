"use client";

import { createContext, useContext } from "react";

const emptySet = new Set<string>();

type CalendarSidebarGridDayHighlightContextValue = {
  highlightedDateKeys: ReadonlySet<string>;
};

const CalendarSidebarGridDayHighlightContext =
  createContext<CalendarSidebarGridDayHighlightContextValue>({
    highlightedDateKeys: emptySet,
  });

export function CalendarSidebarGridDayHighlightProvider({
  highlightedDateKeys,
  children,
}: {
  highlightedDateKeys: ReadonlySet<string>;
  children: React.ReactNode;
}) {
  return (
    <CalendarSidebarGridDayHighlightContext.Provider
      value={{ highlightedDateKeys }}
    >
      {children}
    </CalendarSidebarGridDayHighlightContext.Provider>
  );
}

export function useCalendarSidebarGridDayHighlightDateKeys() {
  return useContext(CalendarSidebarGridDayHighlightContext).highlightedDateKeys;
}

export const CALENDAR_SIDEBAR_GRID_DAY_HIGHLIGHT_BG_CLASS = "bg-[#f9f9fb]";

/** Sidebar hover: highlight day columns when more than 5 tasks span more than 2 days. */
export const CALENDAR_SIDEBAR_GRID_DAY_HIGHLIGHT_MIN_TASK_COUNT = 6;
export const CALENDAR_SIDEBAR_GRID_DAY_HIGHLIGHT_MIN_DAY_COUNT = 3;