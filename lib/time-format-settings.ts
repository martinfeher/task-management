"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  readTimeFormatPreferenceFromStorage,
  setTimeFormatPreference,
  TIME_FORMAT_PREFERENCE_CHANGE_EVENT,
  type TimeFormatPreference,
} from "@/lib/time-format-preference";

export type { TimeFormatPreference } from "@/lib/time-format-preference";
export {
  DEFAULT_TIME_FORMAT_PREFERENCE,
  TIME_FORMAT_PREFERENCE_OPTIONS,
} from "@/lib/time-format-preference";

function subscribeTimeFormatPreference(onStoreChange: () => void) {
  function handleChange() {
    onStoreChange();
  }

  window.addEventListener(TIME_FORMAT_PREFERENCE_CHANGE_EVENT, handleChange);
  return () =>
    window.removeEventListener(TIME_FORMAT_PREFERENCE_CHANGE_EVENT, handleChange);
}

function getTimeFormatPreferenceSnapshot(): TimeFormatPreference {
  return readTimeFormatPreferenceFromStorage();
}

function getTimeFormatPreferenceServerSnapshot(): TimeFormatPreference {
  return "24h";
}

export function useTimeFormatPreference() {
  const preference = useSyncExternalStore(
    subscribeTimeFormatPreference,
    getTimeFormatPreferenceSnapshot,
    getTimeFormatPreferenceServerSnapshot,
  );

  const setPreference = useCallback((next: TimeFormatPreference) => {
    setTimeFormatPreference(next);
  }, []);

  return {
    timeFormatPreference: preference,
    setTimeFormatPreference: setPreference,
  };
}