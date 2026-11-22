import { normalizeHexColor } from "@/lib/sidebar-background-types";
import {
  getShadeHex,
  isPanelTextShadeToken,
  type PanelTextShadeId,
  type PanelTextShadeToken,
} from "@/lib/panel-text-shade-colors";

export type { PanelTextShadeId, PanelTextShadeToken } from "@/lib/panel-text-shade-colors";

export type PanelTextElementKey =
  | "listSearchText"
  | "listNavToday"
  | "listNavInbox"
  | "listNavImportant"
  | "listNavCalendar"
  | "listNavTodayIcon"
  | "listNavInboxIcon"
  | "listNavImportantIcon"
  | "listNavCalendarIcon"
  | "listItems"
  | "labelItems"
  | "listNavHoverBackground"
  | "listItemsHoverBackground"
  | "labelItemsHoverBackground"
  | "listNavSelectedBackground"
  | "listItemsSelectedBackground"
  | "labelItemsSelectedBackground"
  | "taskListTitle"
  | "taskTitle"
  | "taskInteractionIcon"
  | "taskInteractionIconHover"
  | "subtaskInteractionIcon"
  | "subtaskInteractionIconHover"
  | "subtaskTitle"
  | "taskDateTime"
  | "completedTasks"
  | "taskItemDivider"
  | "taskDetailBackground"
  | "taskDetailTextareaBackground"
  | "taskDetailTextareaBorder"
  | "taskDetailHeaderIconHoverBackground"
  | "taskDetailSelectionHighlight"
  | "taskModalChromeBackground";

export type PanelTextColorValue = {
  shade: PanelTextShadeToken;
  color: string;
};

export type PanelTextColorsSettings = Record<
  PanelTextElementKey,
  PanelTextColorValue
>;

export const PANEL_TEXT_ELEMENT_KEYS: PanelTextElementKey[] = [
  "listSearchText",
  "listNavToday",
  "listNavInbox",
  "listNavImportant",
  "listNavCalendar",
  "listNavTodayIcon",
  "listNavInboxIcon",
  "listNavImportantIcon",
  "listNavCalendarIcon",
  "listItems",
  "labelItems",
  "listNavHoverBackground",
  "listItemsHoverBackground",
  "labelItemsHoverBackground",
  "listNavSelectedBackground",
  "listItemsSelectedBackground",
  "labelItemsSelectedBackground",
  "taskListTitle",
  "taskTitle",
  "taskInteractionIcon",
  "taskInteractionIconHover",
  "subtaskInteractionIcon",
  "subtaskInteractionIconHover",
  "subtaskTitle",
  "taskDateTime",
  "completedTasks",
  "taskItemDivider",
  "taskDetailBackground",
  "taskDetailTextareaBackground",
  "taskDetailTextareaBorder",
  "taskDetailHeaderIconHoverBackground",
  "taskDetailSelectionHighlight",
  "taskModalChromeBackground",
];

export const PANEL_TEXT_ELEMENT_LABELS: Record<PanelTextElementKey, string> = {
  listSearchText: "Search item text",
  listNavToday: "Today",
  listNavInbox: "Inbox",
  listNavImportant: "Important",
  listNavCalendar: "Calendar",
  listNavTodayIcon: "Today icon",
  listNavInboxIcon: "Inbox icon",
  listNavImportantIcon: "Important icon",
  listNavCalendarIcon: "Calendar icon",
  listItems: "List item text",
  labelItems: "Label item text",
  listNavHoverBackground: "Nav hover background (Today, Inbox, Important, Calendar)",
  listItemsHoverBackground: "List item hover background",
  labelItemsHoverBackground: "Label item hover background",
  listNavSelectedBackground:
    "Nav selected background (Today, Inbox, Important, Calendar)",
  listItemsSelectedBackground: "List item selected background",
  labelItemsSelectedBackground: "Label item selected background",
  taskListTitle: "List title",
  taskTitle: "Task title",
  taskInteractionIcon: "Interaction icon",
  taskInteractionIconHover: "Interaction icon hover",
  subtaskInteractionIcon: "Subtask interaction icon",
  subtaskInteractionIconHover: "Subtask interaction icon hover",
  subtaskTitle: "Subtask title",
  taskDateTime: "Date and time",
  completedTasks: "Completed tasks",
  taskItemDivider: "Task item divider",
  taskDetailBackground: "Panel background",
  taskDetailTextareaBackground: "Textarea background",
  taskDetailTextareaBorder: "Textarea border",
  taskDetailHeaderIconHoverBackground: "Top bar icon hover background",
  taskDetailSelectionHighlight: "Selected text highlight",
  taskModalChromeBackground:
    "Calendar task modal chrome (header, footer, margins)",
};

export const PANEL_TEXT_ELEMENT_GROUPS: Array<{
  title: string;
  keys: PanelTextElementKey[];
}> = [
  {
    title: "List panel",
    keys: [
      "listSearchText",
      "listNavToday",
      "listNavInbox",
      "listNavImportant",
      "listNavCalendar",
      "listNavTodayIcon",
      "listNavInboxIcon",
      "listNavImportantIcon",
      "listNavCalendarIcon",
      "listItems",
      "labelItems",
      "listNavHoverBackground",
      "listItemsHoverBackground",
      "labelItemsHoverBackground",
      "listNavSelectedBackground",
      "listItemsSelectedBackground",
      "labelItemsSelectedBackground",
    ],
  },
  {
    title: "Task list panel",
    keys: [
      "taskListTitle",
      "taskTitle",
      "taskInteractionIcon",
      "taskInteractionIconHover",
      "subtaskInteractionIcon",
      "subtaskInteractionIconHover",
      "subtaskTitle",
      "taskDateTime",
      "completedTasks",
      "taskItemDivider",
    ],
  },
  {
    title: "Task detail",
    keys: [
      "taskDetailBackground",
      "taskDetailTextareaBackground",
      "taskDetailTextareaBorder",
      "taskDetailHeaderIconHoverBackground",
      "taskDetailSelectionHighlight",
      "taskModalChromeBackground",
    ],
  },
];

export const PANEL_TEXT_ELEMENT_CSS_VARS: Record<PanelTextElementKey, string> =
  {
    listSearchText: "--panel-text-list-search",
    listNavToday: "--panel-text-list-nav-today",
    listNavInbox: "--panel-text-list-nav-inbox",
    listNavImportant: "--panel-text-list-nav-important",
    listNavCalendar: "--panel-text-list-nav-calendar",
    listNavTodayIcon: "--panel-text-list-nav-today-icon",
    listNavInboxIcon: "--panel-text-list-nav-inbox-icon",
    listNavImportantIcon: "--panel-text-list-nav-important-icon",
    listNavCalendarIcon: "--panel-text-list-nav-calendar-icon",
    listItems: "--panel-text-list-items",
    labelItems: "--panel-text-label-items",
    listNavHoverBackground: "--panel-list-nav-hover-background",
    listItemsHoverBackground: "--panel-list-items-hover-background",
    labelItemsHoverBackground: "--panel-label-items-hover-background",
    listNavSelectedBackground: "--panel-list-nav-selected-background",
    listItemsSelectedBackground: "--panel-list-items-selected-background",
    labelItemsSelectedBackground: "--panel-label-items-selected-background",
    taskListTitle: "--panel-text-task-list-title",
    taskTitle: "--panel-text-task-title",
    taskInteractionIcon: "--panel-text-task-interaction-icon",
    taskInteractionIconHover: "--panel-text-task-interaction-icon-hover",
    subtaskInteractionIcon: "--panel-text-subtask-interaction-icon",
    subtaskInteractionIconHover: "--panel-text-subtask-interaction-icon-hover",
    subtaskTitle: "--panel-text-subtask-title",
    taskDateTime: "--panel-text-task-datetime",
    completedTasks: "--panel-text-completed-tasks",
    taskItemDivider: "--panel-text-task-item-divider",
    taskDetailBackground: "--panel-text-task-detail-background",
    taskDetailTextareaBackground: "--panel-text-task-detail-textarea-background",
    taskDetailTextareaBorder: "--panel-text-task-detail-textarea-border",
    taskDetailHeaderIconHoverBackground:
      "--panel-text-task-detail-header-icon-hover-background",
    taskDetailSelectionHighlight: "--task-details-selection-background",
    taskModalChromeBackground: "--panel-text-task-modal-chrome-background",
  };

const DEFAULT_PANEL_TEXT_COLOR_OVERRIDES: Partial<
  Record<PanelTextElementKey, string>
> = {
  taskDetailBackground: "#f8f8f9",
  taskDetailTextareaBackground: "#ffffff",
  taskDetailTextareaBorder: "#e4e4e7",
  taskDetailHeaderIconHoverBackground: "#f4f4f5",
  taskDetailSelectionHighlight: "#eeeef7",
  taskModalChromeBackground: "#f8f8fa",
  listNavHoverBackground: "#efeff1",
  listItemsHoverBackground: "#f4f4f5",
  labelItemsHoverBackground: "#ededf0",
  listNavSelectedBackground: "#e9ebee",
  listItemsSelectedBackground: "#e9ebee",
  labelItemsSelectedBackground: "#e9ebee",
};

const DEFAULT_SHADES: Record<PanelTextElementKey, PanelTextShadeToken> = {
  listSearchText: "zinc-700",
  listNavToday: "zinc-700",
  listNavInbox: "zinc-700",
  listNavImportant: "zinc-700",
  listNavCalendar: "zinc-700",
  listNavTodayIcon: "zinc-700",
  listNavInboxIcon: "zinc-700",
  listNavImportantIcon: "zinc-700",
  listNavCalendarIcon: "zinc-700",
  listItems: "zinc-800",
  labelItems: "zinc-600",
  listNavHoverBackground: "zinc-200",
  listItemsHoverBackground: "zinc-100",
  labelItemsHoverBackground: "zinc-200",
  listNavSelectedBackground: "zinc-200",
  listItemsSelectedBackground: "zinc-200",
  labelItemsSelectedBackground: "zinc-200",
  taskListTitle: "zinc-700",
  taskTitle: "zinc-700",
  taskInteractionIcon: "zinc-300",
  taskInteractionIconHover: "zinc-600",
  subtaskInteractionIcon: "zinc-200",
  subtaskInteractionIconHover: "zinc-500",
  subtaskTitle: "zinc-700",
  taskDateTime: "zinc-400",
  completedTasks: "zinc-400",
  taskItemDivider: "zinc-100",
  taskDetailBackground: "zinc-100",
  taskDetailTextareaBackground: "zinc-50",
  taskDetailTextareaBorder: "zinc-200",
  taskDetailHeaderIconHoverBackground: "zinc-100",
  taskDetailSelectionHighlight: "zinc-200",
  taskModalChromeBackground: "zinc-100",
};

export function getDefaultPanelTextColorValue(
  key: PanelTextElementKey,
): PanelTextColorValue {
  const shade = DEFAULT_SHADES[key];
  return {
    shade,
    color:
      DEFAULT_PANEL_TEXT_COLOR_OVERRIDES[key] ?? getShadeHex(shade),
  };
}

export function getDefaultPanelTextColorsSettings(): PanelTextColorsSettings {
  return Object.fromEntries(
    PANEL_TEXT_ELEMENT_KEYS.map((key) => [
      key,
      getDefaultPanelTextColorValue(key),
    ]),
  ) as PanelTextColorsSettings;
}

function normalizePanelTextColorValue(
  key: PanelTextElementKey,
  value: Partial<PanelTextColorValue> | null | undefined,
): PanelTextColorValue {
  const fallback = getDefaultPanelTextColorValue(key);
  const shade =
    typeof value?.shade === "string" && isPanelTextShadeToken(value.shade)
      ? value.shade
      : fallback.shade;
  const colorFromShade = getShadeHex(shade);
  const color = normalizeHexColor(value?.color ?? "") ?? colorFromShade;

  return { shade, color };
}

export function normalizePanelTextColorsSettings(
  value: Partial<Record<PanelTextElementKey, Partial<PanelTextColorValue>>> | null,
): PanelTextColorsSettings {
  const defaults = getDefaultPanelTextColorsSettings();

  return Object.fromEntries(
    PANEL_TEXT_ELEMENT_KEYS.map((key) => [
      key,
      normalizePanelTextColorValue(key, value?.[key] ?? defaults[key]),
    ]),
  ) as PanelTextColorsSettings;
}

export function parsePanelTextColorsSettings(
  value: unknown,
): PanelTextColorsSettings | null {
  if (typeof value !== "object" || value === null) return null;

  return normalizePanelTextColorsSettings(
    value as Partial<Record<PanelTextElementKey, Partial<PanelTextColorValue>>>,
  );
}

export function arePanelTextColorsSettingsEqual(
  a: PanelTextColorsSettings,
  b: PanelTextColorsSettings,
) {
  return PANEL_TEXT_ELEMENT_KEYS.every((key) => {
    const left = a[key];
    const right = b[key];
    return left.shade === right.shade && left.color === right.color;
  });
}

/** @deprecated Legacy palette-only settings */
export type PanelTextShadeSettings = PanelTextColorsSettings;

export function parsePanelTextShadeSettings(
  value: unknown,
): PanelTextColorsSettings | null {
  return parsePanelTextColorsSettings(value);
}
