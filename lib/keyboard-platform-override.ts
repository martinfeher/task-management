export const KEYBOARD_PLATFORM_OVERRIDE_CHANGE_EVENT =
  "todolist:keyboard-platform-override-change";

const STORAGE_KEY = "todolist.keyboardPlatformOverride";

export type KeyboardPlatformOverride = "auto" | "mac" | "windows" | "linux";

export const KEYBOARD_PLATFORM_OVERRIDE_OPTIONS: {
  value: KeyboardPlatformOverride;
  label: string;
  description: string;
}[] = [
  {
    value: "auto",
    label: "Auto",
    description: "Detect from the browser (default)",
  },
  {
    value: "mac",
    label: "macOS",
    description: "Show ⌘ shortcuts (Meta key)",
  },
  {
    value: "windows",
    label: "Windows",
    description: "Show Ctrl shortcuts",
  },
  {
    value: "linux",
    label: "Linux",
    description: "Show Ctrl shortcuts",
  },
];

function parseKeyboardPlatformOverride(
  value: string | null,
): KeyboardPlatformOverride {
  if (
    value === "mac" ||
    value === "windows" ||
    value === "linux" ||
    value === "auto"
  ) {
    return value;
  }

  return "auto";
}

function detectAppleKeyboardPlatformFromNavigator() {
  return (
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad/i.test(navigator.userAgent)
  );
}

export function readKeyboardPlatformOverrideFromStorage(): KeyboardPlatformOverride {
  if (typeof window === "undefined") return "auto";
  return parseKeyboardPlatformOverride(window.localStorage.getItem(STORAGE_KEY));
}

export function resolveIsAppleKeyboardPlatform(
  override: KeyboardPlatformOverride = readKeyboardPlatformOverrideFromStorage(),
) {
  if (override === "mac") return true;
  if (override === "windows" || override === "linux") return false;
  return detectAppleKeyboardPlatformFromNavigator();
}

export function setKeyboardPlatformOverride(value: KeyboardPlatformOverride) {
  if (typeof window === "undefined") return;

  window.localStorage.setItem(STORAGE_KEY, value);
  window.dispatchEvent(
    new CustomEvent<KeyboardPlatformOverride>(
      KEYBOARD_PLATFORM_OVERRIDE_CHANGE_EVENT,
      { detail: value },
    ),
  );
}