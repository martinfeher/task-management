export type TimeFormatPreference = "24h" | "12h";

const STORAGE_KEY = "todolist:time-format-preference";

export const TIME_FORMAT_PREFERENCE_CHANGE_EVENT =
  "todolist:time-format-preference-change";

export const DEFAULT_TIME_FORMAT_PREFERENCE: TimeFormatPreference = "24h";

export const TIME_FORMAT_PREFERENCE_OPTIONS: {
  value: TimeFormatPreference;
  label: string;
  description?: string;
}[] = [
  {
    value: "24h",
    label: "24 hour",
    description: "Times like 13:00 and 17:15–20:30",
  },
  {
    value: "12h",
    label: "AM / PM",
    description: "Times like 1pm and 5:15pm–8:30pm",
  },
];

function parsePreference(raw: string | null): TimeFormatPreference {
  if (raw === "12h" || raw === "24h") return raw;
  return DEFAULT_TIME_FORMAT_PREFERENCE;
}

export function readTimeFormatPreferenceFromStorage(): TimeFormatPreference {
  if (typeof window === "undefined") {
    return DEFAULT_TIME_FORMAT_PREFERENCE;
  }
  return parsePreference(window.localStorage.getItem(STORAGE_KEY));
}

export function setTimeFormatPreference(preference: TimeFormatPreference) {
  if (typeof window === "undefined") return;

  window.localStorage.setItem(STORAGE_KEY, preference);
  window.dispatchEvent(
    new CustomEvent<TimeFormatPreference>(TIME_FORMAT_PREFERENCE_CHANGE_EVENT, {
      detail: preference,
    }),
  );
}