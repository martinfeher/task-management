"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { CalendarRecurringScheduleChangeRequest } from "@/lib/calendar-recurring-schedule-change";

export type CalendarRecurringScheduleChangePrompt = (
  request: CalendarRecurringScheduleChangeRequest,
) => boolean;

const CalendarRecurringScheduleChangeContext =
  createContext<CalendarRecurringScheduleChangePrompt | null>(null);

export function CalendarRecurringScheduleChangeProvider({
  onPrompt,
  children,
}: {
  onPrompt: CalendarRecurringScheduleChangePrompt | null;
  children: ReactNode;
}) {
  return (
    <CalendarRecurringScheduleChangeContext.Provider value={onPrompt}>
      {children}
    </CalendarRecurringScheduleChangeContext.Provider>
  );
}

export function useCalendarRecurringScheduleChange() {
  return useContext(CalendarRecurringScheduleChangeContext);
}