export type TaskDetailSelectionSettings = {
  textBrightnessCoefficient: number;
};

export const DEFAULT_TASK_DETAIL_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT = 1;
export const MIN_TASK_DETAIL_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT = 0;
export const MAX_TASK_DETAIL_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT = 3;

export function getDefaultTaskDetailSelectionSettings(): TaskDetailSelectionSettings {
  return {
    textBrightnessCoefficient:
      DEFAULT_TASK_DETAIL_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT,
  };
}

export function normalizeTaskDetailSelectionTextBrightnessCoefficient(
  value: unknown,
): number {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number.parseFloat(value)
        : Number.NaN;

  if (!Number.isFinite(parsed)) {
    return DEFAULT_TASK_DETAIL_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT;
  }

  const rounded = Math.round(parsed * 100) / 100;

  return Math.max(
    MIN_TASK_DETAIL_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT,
    Math.min(MAX_TASK_DETAIL_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT, rounded),
  );
}

export function normalizeTaskDetailSelectionSettings(
  value:
    | Partial<{
        textBrightnessCoefficient: number | string;
      }>
    | null
    | undefined,
): TaskDetailSelectionSettings {
  const defaults = getDefaultTaskDetailSelectionSettings();

  return {
    textBrightnessCoefficient: normalizeTaskDetailSelectionTextBrightnessCoefficient(
      value?.textBrightnessCoefficient ?? defaults.textBrightnessCoefficient,
    ),
  };
}

export function areTaskDetailSelectionSettingsEqual(
  left: TaskDetailSelectionSettings,
  right: TaskDetailSelectionSettings,
) {
  return left.textBrightnessCoefficient === right.textBrightnessCoefficient;
}

export function parseTaskDetailSelectionSettings(
  value: unknown,
): TaskDetailSelectionSettings | null {
  if (typeof value !== "object" || value === null) return null;

  return normalizeTaskDetailSelectionSettings(
    value as Partial<TaskDetailSelectionSettings>,
  );
}