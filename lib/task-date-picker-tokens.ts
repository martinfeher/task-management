/**
 * Shared visual and layout tokens for the date/time context windows.
 * Anchor-specific offsets stay in host components (task list row, task details).
 */

function lightenHexColor(hex: string, amount: number) {
  const normalized = hex.replace("#", "");
  const channels = [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16),
  ];

  return `#${channels
    .map((channel) =>
      Math.round(channel + (255 - channel) * amount)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** Uniform scale for the date/time context window (15% smaller). */
export const TASK_DATE_PICKER_SCALE = 0.85;
/** Extra shrink when the picker opens from the task list panel (12% smaller). */
export const TASK_DATE_PICKER_LIST_PANEL_SCALE_FACTOR = 0.88;
export const TASK_DATE_PICKER_LIST_PANEL_SCALE =
  TASK_DATE_PICKER_SCALE * TASK_DATE_PICKER_LIST_PANEL_SCALE_FACTOR;
/** On-screen corner radius; pre-zoom layout value divides by picker scale. */
export const TASK_DATE_PICKER_SHELL_BORDER_RADIUS_PX = 26;
export const TASK_DATE_PICKER_SHELL_BOTTOM_BORDER_RADIUS_PX = 26;
export const TASK_DATE_PICKER_LIST_PANEL_SHELL_BORDER_RADIUS_PX = 26;
/** Extra layout width for the task list panel date/time menu. */
export const TASK_DATE_PICKER_LIST_PANEL_LAYOUT_WIDTH_EXTRA_PX = 8;
export const TASK_DATE_PICKER_SHELL_BORDER_COLOR = "#e7e9ef";
/** Repeat flyout — slightly larger than the trigger, anchored to its edge. */
export const TASK_PICKER_FOOTER_SUBMENU_SCALE = 1.15;
/** Wider than the Reminder trigger (on-screen px). */
export const TASK_PICKER_REMINDER_MENU_EXTRA_WIDTH_PX = 32;
/** When the repeat flyout opens below the trigger, shift it right (layout px; picker uses zoom). */
export const TASK_PICKER_RECURRENCE_MENU_ABOVE_RIGHT_SHIFT_LAYOUT_PX = 20;
export const TASK_PICKER_RECURRENCE_MENU_BELOW_RIGHT_SHIFT_LAYOUT_PX = 140;
/** Nudge repeat flyout up / left on screen (layout px inside the zoomed picker). */
export const TASK_PICKER_RECURRENCE_MENU_UP_OFFSET_LAYOUT_PX = 10;
export const TASK_PICKER_RECURRENCE_MENU_LEFT_OFFSET_LAYOUT_PX = 8;
/** Repeat flyout — narrower than the trigger (on-screen px; accounts for flyout scale + picker zoom). */
export const TASK_PICKER_RECURRENCE_MENU_WIDTH_DECREASE_SCREEN_PX = 6;
/** Repeat flyout position nudges (on-screen px; converted to layout via picker zoom on root). */
export const TASK_PICKER_RECURRENCE_MENU_BELOW_NUDGE_LEFT_SCREEN_PX = 12;
export const TASK_PICKER_RECURRENCE_MENU_BELOW_NUDGE_UP_SCREEN_PX = 9;
export const TASK_PICKER_RECURRENCE_MENU_ABOVE_NUDGE_DOWN_SCREEN_PX = 5;
export const TASK_PICKER_FOOTER_SUBMENU_SELECTED_OPTION_BG = "#e8e8ef";
/** Reminder flyout below trigger (on-screen px; picker zoom on root). */
export const TASK_PICKER_REMINDER_MENU_BELOW_GAP_LAYOUT_PX = 4;
export const TASK_PICKER_REMINDER_MENU_BELOW_NUDGE_LEFT_SCREEN_PX = 10;
export const TASK_PICKER_REMINDER_MENU_BELOW_NUDGE_UP_SCREEN_PX = 8;
export const TASK_PICKER_REMINDER_MENU_FONT_SIZE_PX = 14.5;
export const TASK_PICKER_RECURRENCE_MENU_FONT_SIZE_PX = 14;
export const TASK_PICKER_FOOTER_SUBMENU_VIEWPORT_PADDING_PX = 12;
export const TASK_PICKER_RECURRENCE_MENU_ESTIMATED_HEIGHT_PX = 320;
export const TASK_PICKER_REMINDER_MENU_ESTIMATED_HEIGHT_PX = 300;
export const TASK_PICKER_FOOTER_HOVER_CLOSE_DELAY_MS = 120;
/** Today / Tomorrow / Weekend / Next week row — Lucide icons (16px + 6px). */
export const TASK_PICKER_QUICK_OPTION_ICON_SIZE_PX = 22;
export const TASK_PICKER_QUICK_OPTION_ICON_COLOR = "#9090a9";
export const TASK_DATE_PICKER_DESIGN_WIDTH = 340;
/** Task details header picker — narrower than default (on-screen px). */
export const TASK_DATE_PICKER_TASK_DETAILS_WIDTH_DECREASE_SCREEN_PX = 7;
export const TASK_DATE_PICKER_TASK_DETAILS_DESIGN_WIDTH =
  TASK_DATE_PICKER_DESIGN_WIDTH -
  TASK_DATE_PICKER_TASK_DETAILS_WIDTH_DECREASE_SCREEN_PX /
    TASK_DATE_PICKER_SCALE;
/** Conservative max height for flip/clamp before the menu is measured (pre-scale). */
export const TASK_DATE_PICKER_DESIGN_HEIGHT = 520;
/** Layout footprint after scaling — used for viewport positioning. */
export const TASK_DATE_PICKER_WIDTH = Math.round(
  TASK_DATE_PICKER_DESIGN_WIDTH * TASK_DATE_PICKER_SCALE,
);
export const TASK_DATE_PICKER_TASK_DETAILS_WIDTH =
  TASK_DATE_PICKER_WIDTH - TASK_DATE_PICKER_TASK_DETAILS_WIDTH_DECREASE_SCREEN_PX;
export const TASK_DATE_PICKER_GAP = 4;
/** Task list row: horizontal gap from the date icon when the picker opens beside it. */
export const TASK_DATE_PICKER_LIST_PANEL_BESIDE_GAP = 30;
export const TASK_DATE_PICKER_HEIGHT = Math.round(
  TASK_DATE_PICKER_DESIGN_HEIGHT * TASK_DATE_PICKER_SCALE,
);
export const TASK_DATE_PICKER_LIST_PANEL_WIDTH =
  Math.round(TASK_DATE_PICKER_DESIGN_WIDTH * TASK_DATE_PICKER_LIST_PANEL_SCALE) +
  TASK_DATE_PICKER_LIST_PANEL_LAYOUT_WIDTH_EXTRA_PX;
export const TASK_DATE_PICKER_LIST_PANEL_DESIGN_WIDTH =
  TASK_DATE_PICKER_DESIGN_WIDTH +
  TASK_DATE_PICKER_LIST_PANEL_LAYOUT_WIDTH_EXTRA_PX /
    TASK_DATE_PICKER_LIST_PANEL_SCALE;
export const TASK_DATE_PICKER_LIST_PANEL_HEIGHT = Math.round(
  TASK_DATE_PICKER_DESIGN_HEIGHT * TASK_DATE_PICKER_LIST_PANEL_SCALE,
);
export const TASK_TIME_MENU_OFFSET = 6;
export const TASK_TIME_MENU_RIGHT_SHIFT_PX = 172;
export const TASK_TIME_MENU_TOP_SHIFT_PX = 25;
/** Gap between the date picker shell and the time menu in the task list panel. */
export const TASK_TIME_MENU_LIST_PANEL_BESIDE_GAP_PX = 30;
/** Nudge time menu left (screen px) when beside the task-list date picker. */
export const TASK_TIME_MENU_LIST_PANEL_LEFT_NUDGE_PX = -35;
/** Typed-time field in the task-list time menu (font / shell vs default). */
export const TASK_TIME_MENU_LIST_PANEL_INPUT_MIN_HEIGHT_PX = Math.round(
  40 * 1.08 * 1.1,
);
export const TASK_TIME_MENU_LIST_PANEL_INPUT_FONT_PX = 16;
export const TASK_TIME_MENU_LIST_PANEL_TIME_LIST_MAX_HEIGHT_PX = Math.round(
  144 * 1.08,
);
export const TASK_TIME_MENU_LIST_PANEL_TIME_LIST_FONT_PX = 16;
/** Extra on-screen width for the task-list time flyout (layout px ÷ list-panel scale). */
export const TASK_TIME_MENU_LIST_PANEL_LAYOUT_WIDTH_EXTRA_PX = 8;
export const TASK_TIME_MENU_LIST_PANEL_DESIGN_WIDTH =
  TASK_DATE_PICKER_DESIGN_WIDTH +
  TASK_TIME_MENU_LIST_PANEL_LAYOUT_WIDTH_EXTRA_PX /
    TASK_DATE_PICKER_LIST_PANEL_SCALE;
export const TASK_TIME_MENU_BORDER_RADIUS_PX = 26;
/** Outer stroke on the time flyout (beside the date picker). */
export const TASK_TIME_MENU_BORDER_COLOR = "#efeff3";
export const TASK_TIME_MENU_DESIGN_HEIGHT = 420;
export const TASK_TIME_MENU_HEIGHT = Math.round(
  TASK_TIME_MENU_DESIGN_HEIGHT * TASK_DATE_PICKER_SCALE,
);

/** Time context window design tokens (external_data/time-context-window) */
export const PICKER_ACCENT = "#5b84b1";
export const PICKER_ACCENT_SOFT = lightenHexColor(PICKER_ACCENT, 0.9);
export const PICKER_BORDER = "#ebecef";
export const PICKER_MUTED = "#f4f5f7";
export const PICKER_FOOTER_BUTTON_EMPTY_BG = "#f4f4fa";
export const PICKER_FOOTER_BUTTON_BORDER = "#efeff6";
export const PICKER_MUTED_FG = "#71717a";
export const PICKER_FOREGROUND = "#27272a";
export const PICKER_WEEKEND = "#5b84b1";
export const PICKER_POPOVER_SHADOW =
  "0 11px 40px 0 rgba(15, 23, 42, 0.18), 0 2px 8px rgba(15, 23, 42, 0.1)";

export const PICKER_DURATION_SCROLL_THUMB = lightenHexColor("#a1a1aa", 0.15);
export const PICKER_DURATION_SCROLL_THUMB_HOVER = lightenHexColor(
  "#71717a",
  0.15,
);
export const PICKER_DURATION_SCROLL_TRACK = lightenHexColor("#f4f4f5", 0.15);
export const PICKER_DURATION_SCROLL_THUMB_DARK = lightenHexColor("#71717a", 0.15);
export const PICKER_DURATION_SCROLL_TRACK_DARK = lightenHexColor("#27272a", 0.15);

export type TaskDatePickerDevPinnedPanels = {
  timeMenu?: boolean;
  recurrence?: boolean;
  reminder?: boolean;
};