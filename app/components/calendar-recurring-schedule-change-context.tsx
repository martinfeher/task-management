"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { CalendarRecurringScheduleChangeRequest } from "@/lib/calendar-recurring-schedule-change";

export type CalendarRecurringScheduleChangePrompt = (
  request: CalendarRecurringScheduleChangeRequest,
) => boolean;

type CalendarRecurringScheduleChangeContextValue = {
  onPrompt: CalendarRecurringScheduleChangePrompt | null;
  schedulePromptOpen: boolean;
};

const CalendarRecurringScheduleChangeContext =
  createContext<CalendarRecurringScheduleChangeContextValue | null>(null);

export function CalendarRecurringScheduleChangeProvider({
  onPrompt,
  schedulePromptOpen = false,
  children,
}: {
  onPrompt: CalendarRecurringScheduleChangePrompt | null;
  schedulePromptOpen?: boolean;
  children: ReactNode;
}) {
  const value = useMemo(
    () => ({ onPrompt, schedulePromptOpen }),
    [onPrompt, schedulePromptOpen],
  );

  return (
    <CalendarRecurringScheduleChangeContext.Provider value={value}>
      {children}
    </CalendarRecurringScheduleChangeContext.Provider>
  );
}

export function useCalendarRecurringScheduleChange() {
  return useContext(CalendarRecurringScheduleChangeContext)?.onPrompt ?? null;
}

export function useCalendarRecurringSchedulePromptOpen() {
  return useContext(CalendarRecurringScheduleChangeContext)?.schedulePromptOpen;
}