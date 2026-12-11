/** Default hover fill — keep in sync with `--panel-text-task-detail-header-icon-hover-background` in globals.css. */
export const TASK_DETAILS_HEADER_ICON_HOVER_BACKGROUND = "#f1f1f6";

/** CSS custom property for theme / panel-text overrides. */
export const TASK_DETAILS_HEADER_ICON_HOVER_BACKGROUND_VAR =
  "--panel-text-task-detail-header-icon-hover-background";

/** Header / modal top-bar icon buttons (hover uses `TASK_DETAILS_HEADER_ICON_HOVER_BACKGROUND_VAR`). */
export const TASK_DETAILS_HEADER_ICON_HOVER_CLASS =
  "task-details-header-icon-hover";

/** Hover surface corner radius in the task detail chrome header. */
export const TASK_DETAILS_HEADER_ICON_RADIUS_CLASS = "rounded-[8px]";

/** Shared height for the task detail / calendar modal top chrome row. */
export const TASK_DETAILS_HEADER_BAR_HEIGHT_CLASS = "h-[47px]";

/** Square hit target for header toolbar icons (undo, format, modal actions). */
export const TASK_DETAILS_HEADER_ICON_HIT_CLASS =
  "flex size-[32px] shrink-0 items-center justify-center mr-[2px]";

/** Vertical alignment helper for header row dividers (does not expand hit target width). */
export const TASK_DETAILS_HEADER_DIVIDER_CLASS =
  "flex h-[32px] shrink-0 items-center";

/** Undo, quick format, font family, and size controls in the task detail header. */
export const TASK_DETAILS_HEADER_FORMAT_ROW_CLASS =
  "task-details-header-format-row flex h-[34px] items-center";

/** Standard SVG / icon size in the header format row. */
export const TASK_DETAILS_HEADER_FORMAT_ICON_CLASS =
  "block size-[18px] shrink-0";

/** Header italic — use width/height, not font-size (`size-[18px]` would override `text-[*]`). */
export const TASK_DETAILS_HEADER_FORMAT_ITALIC_ICON_CLASS =
  "block size-[16.5px] shrink-0 pt-[0.5px]";

/** Letter glyphs (B, U, …) centered in the same 18px box as icons. */
export const TASK_DETAILS_HEADER_FORMAT_GLYPH_CLASS =
  "flex size-[18px] shrink-0 items-center justify-center leading-none";
