"use client";

import { useCallback, useEffect, useState } from "react";
import {
  KEYBOARD_PLATFORM_OVERRIDE_CHANGE_EVENT,
  readKeyboardPlatformOverrideFromStorage,
  resolveIsAppleKeyboardPlatform,
  setKeyboardPlatformOverride,
  type KeyboardPlatformOverride,
} from "@/lib/keyboard-platform-override";

export type { KeyboardPlatformOverride } from "@/lib/keyboard-platform-override";
export {
  KEYBOARD_PLATFORM_OVERRIDE_OPTIONS,
  KEYBOARD_PLATFORM_OVERRIDE_CHANGE_EVENT,
} from "@/lib/keyboard-platform-override";

export function useKeyboardPlatformOverride() {
  const [override, setOverrideState] = useState<KeyboardPlatformOverride>(() =>
    readKeyboardPlatformOverrideFromStorage(),
  );

  useEffect(() => {
    function handleChange(event: Event) {
      const customEvent = event as CustomEvent<KeyboardPlatformOverride>;
      if (customEvent.detail) {
        setOverrideState(customEvent.detail);
        return;
      }

      setOverrideState(readKeyboardPlatformOverrideFromStorage());
    }

    window.addEventListener(KEYBOARD_PLATFORM_OVERRIDE_CHANGE_EVENT, handleChange);
    return () =>
      window.removeEventListener(KEYBOARD_PLATFORM_OVERRIDE_CHANGE_EVENT, handleChange);
  }, []);

  const setOverride = useCallback((value: KeyboardPlatformOverride) => {
    setKeyboardPlatformOverride(value);
    setOverrideState(value);
  }, []);

  return { override, setOverride };
}

export function useKeyboardPlatformIsApple() {
  const [isApple, setIsApple] = useState(() => resolveIsAppleKeyboardPlatform());

  useEffect(() => {
    function refresh() {
      setIsApple(resolveIsAppleKeyboardPlatform());
    }

    window.addEventListener(KEYBOARD_PLATFORM_OVERRIDE_CHANGE_EVENT, refresh);
    return () =>
      window.removeEventListener(KEYBOARD_PLATFORM_OVERRIDE_CHANGE_EVENT, refresh);
  }, []);

  return isApple;
}