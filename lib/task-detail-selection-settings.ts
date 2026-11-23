"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  areTaskDetailSelectionSettingsEqual,
  DEFAULT_TASK_DETAIL_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT,
  getDefaultTaskDetailSelectionSettings,
  MAX_TASK_DETAIL_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT,
  MIN_TASK_DETAIL_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT,
  normalizeTaskDetailSelectionSettings,
  normalizeTaskDetailSelectionTextBrightnessCoefficient,
  type TaskDetailSelectionSettings,
} from "@/lib/task-detail-selection-settings-types";
import { TASK_DETAILS_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT_CSS_VAR } from "@/lib/task-details-selection-highlight";

export {
  DEFAULT_TASK_DETAIL_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT,
  MAX_TASK_DETAIL_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT,
  MIN_TASK_DETAIL_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT,
  type TaskDetailSelectionSettings,
} from "@/lib/task-detail-selection-settings-types";

const STORAGE_KEY = "todolist.taskDetailSelectionTextBrightnessCoefficient";
const CHANGE_EVENT = "todolist:task-detail-selection-settings-change";

function applyTaskDetailSelectionCssVariables(settings: TaskDetailSelectionSettings) {
  document.documentElement.style.setProperty(
    TASK_DETAILS_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT_CSS_VAR,
    String(settings.textBrightnessCoefficient),
  );
}

function applyTaskDetailSelectionSettings(settings: TaskDetailSelectionSettings) {
  const normalized = normalizeTaskDetailSelectionSettings(settings);

  window.localStorage.setItem(
    STORAGE_KEY,
    String(normalized.textBrightnessCoefficient),
  );
  applyTaskDetailSelectionCssVariables(normalized);
  window.dispatchEvent(
    new CustomEvent<TaskDetailSelectionSettings>(CHANGE_EVENT, {
      detail: normalized,
    }),
  );
}

function readTaskDetailSelectionSettingsFromStorage(): TaskDetailSelectionSettings {
  if (typeof window === "undefined") {
    return getDefaultTaskDetailSelectionSettings();
  }

  const stored = window.localStorage.getItem(STORAGE_KEY);

  return normalizeTaskDetailSelectionSettings({
    textBrightnessCoefficient: stored ?? undefined,
  });
}

export function setTaskDetailSelectionTextBrightnessCoefficient(
  value: number | string,
) {
  if (typeof window === "undefined") return;

  const current = readTaskDetailSelectionSettingsFromStorage();
  applyTaskDetailSelectionSettings({
    ...current,
    textBrightnessCoefficient:
      normalizeTaskDetailSelectionTextBrightnessCoefficient(value),
  });
}

export function useTaskDetailSelectionSettings() {
  const [textBrightnessCoefficient, setTextBrightnessCoefficientState] =
    useState(DEFAULT_TASK_DETAIL_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT);
  const [savedSettings, setSavedSettings] = useState<TaskDetailSelectionSettings>(
    getDefaultTaskDetailSelectionSettings(),
  );
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const currentSettings = useMemo(
    () =>
      normalizeTaskDetailSelectionSettings({
        textBrightnessCoefficient,
      }),
    [textBrightnessCoefficient],
  );

  const isDirty = useMemo(
    () => !areTaskDetailSelectionSettingsEqual(currentSettings, savedSettings),
    [currentSettings, savedSettings],
  );

  useEffect(() => {
    const stored = readTaskDetailSelectionSettingsFromStorage();
    setTextBrightnessCoefficientState(stored.textBrightnessCoefficient);
    setSavedSettings(stored);
    applyTaskDetailSelectionCssVariables(stored);
  }, []);

  useEffect(() => {
    applyTaskDetailSelectionCssVariables(currentSettings);
  }, [currentSettings]);

  useEffect(() => {
    function handleSettingsChange(event: Event) {
      const detail = (event as CustomEvent<TaskDetailSelectionSettings>).detail;
      if (!detail) return;
      setTextBrightnessCoefficientState(detail.textBrightnessCoefficient);
    }

    window.addEventListener(CHANGE_EVENT, handleSettingsChange);
    return () => window.removeEventListener(CHANGE_EVENT, handleSettingsChange);
  }, []);

  useEffect(() => {
    if (!saveSuccess) return;

    const timer = window.setTimeout(() => {
      setSaveSuccess(false);
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [saveSuccess]);

  const setTextBrightnessCoefficient = useCallback((value: number | string) => {
    const normalized = normalizeTaskDetailSelectionTextBrightnessCoefficient(value);
    setTaskDetailSelectionTextBrightnessCoefficient(normalized);
    setTextBrightnessCoefficientState(normalized);
    setSaveSuccess(false);
    setSaveError(null);
  }, []);

  const saveSettings = useCallback(
    async (settingsOverride?: TaskDetailSelectionSettings) => {
      const settingsToSave =
        settingsOverride ?? normalizeTaskDetailSelectionSettings(currentSettings);

      setIsSaving(true);
      setSaveError(null);
      setSaveSuccess(false);

      try {
        applyTaskDetailSelectionSettings(settingsToSave);
        setTextBrightnessCoefficientState(settingsToSave.textBrightnessCoefficient);
        setSavedSettings(settingsToSave);
        setSaveSuccess(true);
      } catch (error) {
        console.error(error);
        setSaveError("Could not save task detail selection settings.");
      } finally {
        setIsSaving(false);
      }
    },
    [currentSettings],
  );

  const replaceSettings = useCallback(
    (
      settings: TaskDetailSelectionSettings,
      options?: {
        markSaved?: boolean;
      },
    ) => {
      const normalized = normalizeTaskDetailSelectionSettings(settings);
      applyTaskDetailSelectionSettings(normalized);
      setTextBrightnessCoefficientState(normalized.textBrightnessCoefficient);
      if (options?.markSaved) {
        setSavedSettings(normalized);
      }
      setSaveSuccess(false);
      setSaveError(null);
    },
    [],
  );

  return {
    textBrightnessCoefficient,
    currentSettings,
    savedSettings,
    isLoading: false,
    isSaving,
    isDirty,
    saveError,
    saveSuccess,
    setTextBrightnessCoefficient,
    saveSettings,
    replaceSettings,
  };
}

export const TASK_DETAIL_SELECTION_SETTINGS_CHANGE_EVENT = CHANGE_EVENT;