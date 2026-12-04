"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CHECKMARK_HIDE_FADE_MS,
  CHECKMARK_HIDE_MS,
  getCompletionAnimationMs,
  TASK_COMPLETE_ANIMATION_MS,
} from "@/app/components/task-completion-checkbox";

/** Mirrors `todo-app.tsx` completion timing (no persistence). */
const CHECKBOX_COMPLETE_ANIMATION_MS = 280;
const COMPLETION_TEXT_REMOVE_EARLY_MS = 1500;
const COMPLETION_REMOVE_MS = Math.max(
  CHECKMARK_HIDE_MS + CHECKMARK_HIDE_FADE_MS,
  TASK_COMPLETE_ANIMATION_MS,
);
const COMPLETION_DISPLAY_MS = Math.max(
  0,
  COMPLETION_REMOVE_MS -
    CHECKBOX_COMPLETE_ANIMATION_MS -
    COMPLETION_TEXT_REMOVE_EARLY_MS,
);

export type DevTaskListCompletionToggleState = {
  completed: boolean;
  isCheckAnimating: boolean;
  isCompleting: boolean;
  useFastCompletionAnimation: boolean;
  showCompletionBackground: boolean;
  toggle: () => void;
  reset: () => void;
};

export function useDevTaskListCompletionToggle(
  taskKey: string,
): DevTaskListCompletionToggleState {
  const [completed, setCompleted] = useState(false);
  const [isCheckAnimating, setIsCheckAnimating] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [useFastCompletionAnimation, setUseFastCompletionAnimation] =
    useState(false);
  const [showCompletionBackground, setShowCompletionBackground] = useState(true);
  const sessionCompletionCountRef = useRef(0);
  const timerRef = useRef<{ check?: number; finalize?: number }>({});

  const clearTimers = useCallback(() => {
    if (timerRef.current.check != null) {
      window.clearTimeout(timerRef.current.check);
      timerRef.current.check = undefined;
    }
    if (timerRef.current.finalize != null) {
      window.clearTimeout(timerRef.current.finalize);
      timerRef.current.finalize = undefined;
    }
  }, []);

  const reset = useCallback(() => {
    clearTimers();
    setCompleted(false);
    setIsCheckAnimating(false);
    setIsCompleting(false);
    setUseFastCompletionAnimation(false);
    setShowCompletionBackground(true);
    sessionCompletionCountRef.current = 0;
  }, [clearTimers]);

  useEffect(() => {
    reset();
  }, [taskKey, reset]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const toggle = useCallback(() => {
    if (completed) {
      clearTimers();
      setIsCheckAnimating(false);
      setIsCompleting(false);
      setCompleted(false);
      return;
    }

    if (isCompleting || isCheckAnimating) return;

    const useAcceleratedCompletion = sessionCompletionCountRef.current >= 1;
    sessionCompletionCountRef.current += 1;
    setUseFastCompletionAnimation(useAcceleratedCompletion);
    setShowCompletionBackground(!useAcceleratedCompletion);
    setIsCheckAnimating(true);
    setIsCompleting(true);

    const checkboxAnimationMs = getCompletionAnimationMs(
      CHECKBOX_COMPLETE_ANIMATION_MS,
      useAcceleratedCompletion,
    );
    const completionDisplayMs = getCompletionAnimationMs(
      COMPLETION_DISPLAY_MS,
      useAcceleratedCompletion,
    );

    clearTimers();
    timerRef.current.check = window.setTimeout(() => {
      setIsCheckAnimating(false);
      timerRef.current.finalize = window.setTimeout(() => {
        setIsCompleting(false);
        setCompleted(true);
      }, completionDisplayMs);
    }, checkboxAnimationMs);
  }, [
    clearTimers,
    completed,
    isCheckAnimating,
    isCompleting,
  ]);

  return {
    completed,
    isCheckAnimating,
    isCompleting,
    useFastCompletionAnimation,
    showCompletionBackground,
    toggle,
    reset,
  };
}