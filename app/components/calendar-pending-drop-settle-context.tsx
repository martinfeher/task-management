"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";

type ClearPendingDropSettle = () => void;

const CalendarPendingDropSettleContext = createContext<{
  registerClearPendingDropSettle: (
    clear: ClearPendingDropSettle | null,
  ) => void;
  clearPendingDropSettle: () => void;
} | null>(null);

export function CalendarPendingDropSettleProvider({
  children,
}: {
  children: ReactNode;
}) {
  const clearRef = useRef<ClearPendingDropSettle | null>(null);

  const registerClearPendingDropSettle = useCallback(
    (clear: ClearPendingDropSettle | null) => {
      clearRef.current = clear;
    },
    [],
  );

  const clearPendingDropSettle = useCallback(() => {
    clearRef.current?.();
  }, []);

  const value = useMemo(
    () => ({ registerClearPendingDropSettle, clearPendingDropSettle }),
    [clearPendingDropSettle, registerClearPendingDropSettle],
  );

  return (
    <CalendarPendingDropSettleContext.Provider value={value}>
      {children}
    </CalendarPendingDropSettleContext.Provider>
  );
}

export function useRegisterCalendarPendingDropSettle(
  clearDropSettle: () => void,
) {
  const context = useContext(CalendarPendingDropSettleContext);
  const register = context?.registerClearPendingDropSettle;

  useEffect(() => {
    if (!register) return;
    register(clearDropSettle);
    return () => register(null);
  }, [clearDropSettle, register]);
}

export function useClearCalendarPendingDropSettle() {
  return useContext(CalendarPendingDropSettleContext)?.clearPendingDropSettle;
}