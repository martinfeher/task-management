/** Default hover fill — keep in sync with `--panel-text-task-detail-header-icon-hover-background` in globals.css. */
export const TASK_DETAILS_HEADER_ICON_HOVER_BACKGROUND = "#f5f5f7";

/** CSS custom property for theme / panel-text overrides. */
export const TASK_DETAILS_HEADER_ICON_HOVER_BACKGROUND_VAR =
  "--panel-text-task-detail-header-icon-hover-background";

/** Header / modal top-bar icon buttons (hover uses `TASK_DETAILS_HEADER_ICON_HOVER_BACKGROUND_VAR`). */
export const TASK_DETAILS_HEADER_ICON_HOVER_CLASS =
  "task-details-header-icon-hover";

/** Shared height for the task detail / calendar modal top chrome row. */
export const TASK_DETAILS_HEADER_BAR_HEIGHT_CLASS = "h-[47px]";

/** Square hit target for header toolbar icons (undo, format, modal actions). */
export const TASK_DETAILS_HEADER_ICON_HIT_CLASS =
  "flex size-[34px] shrink-0 items-center justify-center";

/** Vertical alignment helper for header row dividers (does not expand hit target width). */
export const TASK_DETAILS_HEADER_DIVIDER_CLASS =
  "flex h-[34px] shrink-0 items-center";
