"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "todolist.taskListShowTimeRange";
const CHANGE_EVENT = "todolist:task-list-show-time-range-change";

export function readTaskListShowTimeRangeFromStorage() {
  if (typeof window === "undefined") return false;

  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === null) return false;

  return stored === "true";
}

export function setTaskListShowTimeRange(enabled: boolean) {
  if (typeof window === "undefined") return;

  window.localStorage.setItem(STORAGE_KEY, enabled ? "true" : "false");
  window.dispatchEvent(
    new CustomEvent<boolean>(CHANGE_EVENT, { detail: enabled }),
  );
}

export function useTaskListShowTimeRange() {
  const [showTimeRange, setShowTimeRangeState] = useState(() =>
    readTaskListShowTimeRangeFromStorage(),
  );

  useEffect(() => {
    function handleChange(event: Event) {
      const customEvent = event as CustomEvent<boolean>;
      if (typeof customEvent.detail === "boolean") {
        setShowTimeRangeState(customEvent.detail);
        return;
      }

      setShowTimeRangeState(readTaskListShowTimeRangeFromStorage());
    }

    window.addEventListener(CHANGE_EVENT, handleChange);
    return () => window.removeEventListener(CHANGE_EVENT, handleChange);
  }, []);

  const setShowTimeRange = useCallback((enabled: boolean) => {
    setTaskListShowTimeRange(enabled);
    setShowTimeRangeState(enabled);
  }, []);

  return {
    showTimeRange,
    setShowTimeRange,
  };
}