"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { BiLink } from "react-icons/bi";
import { AiOutlineLineHeight } from "react-icons/ai";
import { HiNumberedList } from "react-icons/hi2";
import { IoTextOutline } from "react-icons/io5";
import { CiIndent } from "react-icons/ci";
import { LuCheck, LuChevronDown, LuMinus, LuPlus } from "react-icons/lu";
import { VscChecklist } from "react-icons/vsc";
import type { DetailTextBlockType, LineBlockType } from "./detail-lines";
import {
  DETAIL_FONT_SIZE_OPTIONS,
  MAX_DETAIL_FONT_SIZE_PX,
  MIN_DETAIL_FONT_SIZE_PX,
  detailFontSizeFromSliderValue,
  getDetailFontFamilyLabel,
  stepDetailFontSizeOption,
  getDetailFontFamilyValue,
  getFormatToolbarFontFamilyOptions,
  type DetailFontFamilyId,
  type DetailFontSizeOption,
} from "./detail-fonts";
import { DetailFontSizeNumberInput } from "./detail-font-size-number-input";
import { BulletListIcon } from "./line-control-icons";
import { DetailLineHeightControl } from "./detail-line-height-control";
import type { DetailLineHeightOption } from "./detail-line-height";
import { TASK_DETAIL_HEADER_FORMAT_MENU_SURFACE_CLASS } from "@/lib/task-detail-header-format-menu-surface";
import { FROSTED_POPOVER_SURFACE_CLASS } from "@/lib/frosted-popover-surface";
import {
  TASK_DETAILS_HEADER_ICON_HIT_CLASS,
  TASK_DETAILS_HEADER_ICON_HOVER_CLASS,
} from "@/lib/task-details-header-icon-hover";
import { TaskRowMenuTransition } from "./task-row-menu-transition";
import { FormatCustomColorPickerPopover } from "./format-custom-color-picker-popover";
import { normalizeHexColor } from "@/lib/sidebar-background-types";

/** Shared hover surface for task-detail header + floating format controls. */
const FORMAT_TOOLBAR_CONTROL_HOVER_CLASS = TASK_DETAILS_HEADER_ICON_HOVER_CLASS;

const FORMAT_TOOLBAR_MENU_SCROLL_CLASS_PATTERN =
  /\b(?:overflow-(?:hidden|y-auto|x-hidden)|max-h-\[[^\]]+\]|max-h-\S+)\b/g;

function splitFormatToolbarMenuSurfaceClasses(menuClassName: string) {
  const scrollClassName = (
    menuClassName.match(FORMAT_TOOLBAR_MENU_SCROLL_CLASS_PATTERN) ?? []
  ).join(" ");
  const surfaceClassName = menuClassName
    .replace(FORMAT_TOOLBAR_MENU_SCROLL_CLASS_PATTERN, "")
    .replace(/\s+/g, " ")
    .trim();
  return { surfaceClassName, scrollClassName };
}

function formatToolbarMenuAllowsVisibleOverflow(menuClassName: string) {
  return /\boverflow-visible\b/.test(menuClassName);
}

export type FormatToolbarDropdown =
  | "textColor"
  | "highlight"
  | "list"
  | "typography"
  | "fontFamily"
  | "lineHeight"
  | "overflow";

export const FORMAT_TOOLBAR_ICON_SIZE_CLASS = "size-[18px]";
export const FORMAT_TOOLBAR_ICON_TEXT_CLASS = "text-[17px]";
export const FORMAT_TOOLBAR_TEXT_COLOR_ICON_SIZE_CLASS = "size-[20px]";

export const FORMAT_TOOLBAR_ICON_COLOR = "text-zinc-600 dark:text-zinc-400";
export const FORMAT_TOOLBAR_ICON_COLOR_MUTED = FORMAT_TOOLBAR_ICON_COLOR;
/** Add link and remove-formatting icons in the floating format toolbar. */
export const FORMAT_TOOLBAR_UTILITY_ICON_COLOR = "text-[#545457]";
const FORMAT_TOOLBAR_LINE_HEIGHT_ICON_SIZE_CLASS = "size-[15.5px] mb-px";
const FORMAT_TOOLBAR_LINE_HEIGHT_ICON_COLOR = FORMAT_TOOLBAR_ICON_COLOR;
const FORMAT_TOOLBAR_LINE_HEIGHT_VALUE_CLASS =
  "text-[10.5px] text-[#787889] leading-none tabular-nums";
const FORMAT_TOOLBAR_LINE_HEIGHT_VALUE_WRAP_CLASS =
  "inline-flex items-end gap-[2px]";
export const FORMAT_TOOLBAR_CHEVRON_COLOR = FORMAT_TOOLBAR_ICON_COLOR;
export const FORMAT_TOOLBAR_TRIGGER_LABEL_COLOR =
  "text-[#545457] dark:text-[#f5f5f6]";

const FORMAT_TOOLBAR_TEXT_COLOR_ICON_COLOR = FORMAT_TOOLBAR_ICON_COLOR;

export const FORMAT_TOOLBAR_DROPDOWN_TRIGGER_CLASS =
  `flex h-8 cursor-pointer items-center gap-0.5 rounded-lg px-2 text-sm ${FORMAT_TOOLBAR_ICON_COLOR} transition-colors ${FORMAT_TOOLBAR_CONTROL_HOVER_CLASS}`;

const FORMAT_TOOLBAR_DROPDOWN_MENU_SURFACE_CLASS = `format-toolbar-dropdown-menu ${FROSTED_POPOVER_SURFACE_CLASS}`;

/** Standard format-toolbar dropdowns (highlight, line height, list/block, overflow, …). */
const FORMAT_TOOLBAR_SUBMENU_ROUNDED_CLASS = "rounded-[18px]";

export const FORMAT_TOOLBAR_DROPDOWN_MENU_CLASS = `overflow-hidden ${FORMAT_TOOLBAR_SUBMENU_ROUNDED_CLASS} pt-1.5 py-1 min-w-[140px] cursor-pointer ${FORMAT_TOOLBAR_DROPDOWN_MENU_SURFACE_CLASS}`;

/** List and heading menus: 8px inset on all sides. */
export const FORMAT_TOOLBAR_LIST_BLOCK_MENU_CLASS = `overflow-hidden ${FORMAT_TOOLBAR_SUBMENU_ROUNDED_CLASS} p-2 min-w-[168px] cursor-pointer ${FORMAT_TOOLBAR_DROPDOWN_MENU_SURFACE_CLASS}`;

/** Font-family submenu: 18px corners + frosted blur (see globals.css). */
export const FORMAT_TOOLBAR_FONT_FAMILY_MENU_CLASS = `format-toolbar-font-family-submenu overflow-hidden ${FORMAT_TOOLBAR_SUBMENU_ROUNDED_CLASS} p-2 min-w-[168px] cursor-pointer ${FORMAT_TOOLBAR_DROPDOWN_MENU_SURFACE_CLASS}`;

/** Text color swatch submenu (format toolbar + task detail editor). */
export const FORMAT_TOOLBAR_TEXT_COLOR_MENU_CLASS = `overflow-hidden rounded-[26px] pt-1.5 py-1 min-w-[140px] cursor-pointer ${FORMAT_TOOLBAR_DROPDOWN_MENU_SURFACE_CLASS}`;

/** Highlight color swatch submenu — same opaque surface as text color. */
export const FORMAT_TOOLBAR_HIGHLIGHT_COLOR_MENU_CLASS =
  FORMAT_TOOLBAR_TEXT_COLOR_MENU_CLASS;

export const FORMAT_TOOLBAR_DROPDOWN_ITEM_CLASS =
  "menu-item-hover-focus flex w-full cursor-pointer items-center gap-2 px-2 py-1.5 text-left text-sm text-zinc-900 hover:bg-zinc-100 dark:text-zinc-50 dark:hover:bg-zinc-800";

export const FORMAT_TOOLBAR_LIST_BLOCK_MENU_ITEM_CLASS =
  "menu-item-hover-focus flex w-full cursor-pointer items-center gap-2 px-2 py-1.5 text-left text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-50 dark:hover:bg-zinc-800";

/** List type dropdown (bullet / numbered / checklist) option text. */
const FORMAT_TOOLBAR_LIST_TYPE_MENU_ITEM_CLASS =
  "menu-item-hover-focus flex w-full cursor-pointer items-center gap-2 px-2 py-1.5 text-left text-sm text-[#696970] hover:bg-zinc-100 dark:text-zinc-50 dark:hover:bg-zinc-800";

const FORMAT_TOOLBAR_LIST_TYPE_TRIGGER_ICON_COLOR = "text-[#676778]";

export const FORMAT_TOOLBAR_FONT_FAMILY_TRIGGER_CLASS =
  `flex h-8 cursor-pointer items-center gap-0.5 rounded-lg px-1 text-[13px] ${FORMAT_TOOLBAR_ICON_COLOR} transition-colors ${FORMAT_TOOLBAR_CONTROL_HOVER_CLASS}`;

export const FORMAT_TOOLBAR_FONT_FAMILY_ITEM_CLASS =
  "menu-item-hover-focus -mx-2 flex w-[calc(100%+1rem)] items-center rounded-lg py-1.5 pl-[22px] pr-[10px] text-left text-[14px] text-[#48484a] hover:bg-zinc-100 hover:text-[#292929] dark:text-[#fbfbfb] dark:hover:bg-zinc-800 cursor-pointer";

export const FORMAT_TOOLBAR_FONT_SIZE_TEXT_CLASS = "text-[14px] px-0";
/** 15% brighter than #83a1e0 / Tailwind blue-300 (#93c5fd) */
export const FORMAT_TOOLBAR_FONT_SIZE_SELECTED_COLOR =
  "text-[#96afe5] dark:text-[#a3cefd]";

export const FORMAT_TOOLBAR_FONT_SIZE_TRIGGER_CLASS =
  `flex h-8 cursor-pointer items-center gap-0.5 rounded-lg px-2 ${FORMAT_TOOLBAR_FONT_SIZE_TEXT_CLASS} ${FORMAT_TOOLBAR_ICON_COLOR} transition-colors ${FORMAT_TOOLBAR_CONTROL_HOVER_CLASS}`;

const FORMAT_TOOLBAR_OVERFLOW_MENU_ICON_CLASS =
  `inline-flex h-[18px] w-[22px] shrink-0 items-center justify-center leading-none ${FORMAT_TOOLBAR_ICON_COLOR}`;

const FORMAT_TOOLBAR_OVERFLOW_MENU_BASE_CLASS = `${FORMAT_TOOLBAR_SUBMENU_ROUNDED_CLASS} p-2 w-[151px] min-w-[151px] ${FORMAT_TOOLBAR_DROPDOWN_MENU_SURFACE_CLASS}`;

const FORMAT_TOOLBAR_OVERFLOW_MENU_CLASS =
  `${FORMAT_TOOLBAR_OVERFLOW_MENU_BASE_CLASS} overflow-hidden`;

const FORMAT_TOOLBAR_OVERFLOW_MENU_TRIGGER_CLASS =
  `flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors ${FORMAT_TOOLBAR_CONTROL_HOVER_CLASS} ${FORMAT_TOOLBAR_ICON_COLOR}`;

const FORMAT_TOOLBAR_OVERFLOW_MENU_ITEM_CLASS =
  "menu-item-hover-focus flex w-full cursor-pointer items-center gap-2 px-2 py-1.5 text-left text-sm text-zinc-900 hover:bg-zinc-100 dark:text-zinc-50 dark:hover:bg-zinc-800";

/** Where the format toolbar sits relative to the text selection. */
export type FormatToolbarAnchorPlacement = "above" | "below";

const FormatToolbarAnchorPlacementContext =
  createContext<FormatToolbarAnchorPlacement>("below");

export function FormatToolbarAnchorPlacementProvider({
  placement,
  children,
}: {
  placement: FormatToolbarAnchorPlacement;
  children: ReactNode;
}) {
  return (
    <FormatToolbarAnchorPlacementContext.Provider value={placement}>
      {children}
    </FormatToolbarAnchorPlacementContext.Provider>
  );
}

function useFormatToolbarAnchorPlacement() {
  return useContext(FormatToolbarAnchorPlacementContext);
}

const FORMAT_TOOLBAR_TOOLTIP_CHROME =
  "add-task-date-tooltip pointer-events-none absolute z-50 whitespace-nowrap px-[10.5px] py-[4.5px] text-[10.5px] font-medium";

function getFormatToolbarTooltipPositionClass(
  placement: FormatToolbarAnchorPlacement,
  showOnHover: boolean,
) {
  const motion = showOnHover ? "app-hover-tooltip " : "";
  if (placement === "above") {
    return `${FORMAT_TOOLBAR_TOOLTIP_CHROME} ${motion}app-hover-tooltip-above-center bottom-[calc(100%+6px)]`;
  }

  return `${FORMAT_TOOLBAR_TOOLTIP_CHROME} ${motion}app-hover-tooltip-below-center add-task-date-tooltip-below top-[calc(100%+6px)]`;
}

/** @deprecated Use placement-aware tooltips via FormatToolbarAnchorPlacementProvider */
export const FORMAT_TOOLBAR_TOOLTIP_CLASS =
  getFormatToolbarTooltipPositionClass("below", true);

export const FORMAT_TOOLBAR_TOOLTIP_SHORTCUT_CLASS =
  "format-toolbar-tooltip-shortcut mt-0.5 block font-normal leading-none";

function resolveFormatToolbarIsApple() {
  return (
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad/i.test(navigator.userAgent)
  );
}

export function getFormatToolbarShortcut(key: string) {
  const isApple = resolveFormatToolbarIsApple();

  const mod = isApple ? "⌘" : "Ctrl+";
  if (key.length === 1 && /[a-z]/i.test(key)) {
    return `${mod}${key.toUpperCase()}`;
  }
  return `${mod}${key}`;
}

/** e.g. strikethrough: ⌘⇧X / Ctrl+Shift+X */
export function getFormatToolbarModShiftShortcut(key: string) {
  const isApple = resolveFormatToolbarIsApple();
  const letter = key.length === 1 ? key.toUpperCase() : key;
  return isApple ? `⌘⇧${letter}` : `Ctrl+Shift+${letter}`;
}

/** e.g. link toggle: ⌘⌥K / Ctrl+Alt+K */
export function getFormatToolbarModAltShortcut(key: string) {
  const isApple = resolveFormatToolbarIsApple();
  const letter = key.length === 1 ? key.toUpperCase() : key;
  return isApple ? `⌘⌥${letter}` : `Ctrl+Alt+${letter}`;
}

type FormatToolbarTooltipWrapProps = {
  label: string;
  tooltipId: string;
  hideTooltip?: boolean;
  shortcut?: string;
  children: ReactNode;
};

export function FormatToolbarTooltipWrap({
  label,
  tooltipId,
  hideTooltip = false,
  shortcut,
  children,
}: FormatToolbarTooltipWrapProps) {
  const placement = useFormatToolbarAnchorPlacement();

  return (
    <div className="group/format-tooltip relative">
      {children}
      <span
        id={tooltipId}
        role="tooltip"
        className={`${getFormatToolbarTooltipPositionClass(placement, !hideTooltip)} ${
          shortcut ? "py-[6.5px] text-center" : ""
        } ${hideTooltip ? "opacity-0" : ""}`}
      >
        <span className="block whitespace-nowrap">{label}</span>
        {shortcut ? (
          <span className={FORMAT_TOOLBAR_TOOLTIP_SHORTCUT_CLASS}>{shortcut}</span>
        ) : null}
      </span>
    </div>
  );
}

const TEXT_BLOCK_OPTIONS: {
  type: DetailTextBlockType;
  label: string;
}[] = [
  { type: "text", label: "Body text" },
  { type: "h1", label: "Heading 1" },
  { type: "h2", label: "Heading 2" },
  { type: "h3", label: "Heading 3" },
];

export type DetailTypographyPreset = {
  id: string;
  label: string;
  size: DetailFontSizeOption;
  blockType: DetailTextBlockType;
};

const DETAIL_TYPOGRAPHY_PRESETS: DetailTypographyPreset[] = [
  { id: "body", label: "Body", size: 15, blockType: "text" },
  { id: "h3", label: "Heading 3", size: 22, blockType: "h3" },
  { id: "h2", label: "Heading 2", size: 28, blockType: "h2" },
  { id: "h1", label: "Heading 1", size: 36, blockType: "h1" },
  { id: "small", label: "Small", size: 12, blockType: "text" },
];

const FORMAT_TOOLBAR_TYPOGRAPHY_MENU_CLASS = `overflow-hidden rounded-[26px] pt-1.5 py-1 cursor-pointer ${FORMAT_TOOLBAR_DROPDOWN_MENU_SURFACE_CLASS} w-[215px] min-w-[215px] hover:bg-white! p-1.5`;

const FORMAT_TOOLBAR_TYPOGRAPHY_TRIGGER_CLASS =
  `flex h-27px min-w-0 cursor-pointer hover:bg-white! items-center gap-0.5 rounded-full px-[6px] ${FORMAT_TOOLBAR_ICON_COLOR} transition-colors ${FORMAT_TOOLBAR_CONTROL_HOVER_CLASS}`;

const FORMAT_HEADER_TYPOGRAPHY_TRIGGER_CLASS =
  `${TASK_DETAILS_HEADER_ICON_HIT_CLASS} cursor-pointer rounded-[8px] p-0 ${FORMAT_TOOLBAR_ICON_COLOR} transition-colors ${FORMAT_TOOLBAR_CONTROL_HOVER_CLASS}`;

const FORMAT_TOOLBAR_TYPOGRAPHY_STEPPER_CLASS =
  `menu-item-hover-focus flex size-[25px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white dark:hover:bg-zinc-700 ${FORMAT_TOOLBAR_ICON_COLOR}`;

const FORMAT_TOOLBAR_INDENT_BUTTON_CLASS =
  `flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors ${FORMAT_TOOLBAR_CONTROL_HOVER_CLASS} ${FORMAT_TOOLBAR_ICON_COLOR}`;

function isTypographyPresetActive(
  preset: DetailTypographyPreset,
  blockType: DetailTextBlockType,
  size: DetailFontSizeOption,
) {
  return preset.blockType === blockType && preset.size === size;
}

function getTypographyStyleLabel(
  blockType: DetailTextBlockType,
  size: DetailFontSizeOption,
) {
  const preset = DETAIL_TYPOGRAPHY_PRESETS.find((entry) =>
    isTypographyPresetActive(entry, blockType, size),
  );
  if (preset) return preset.label;

  return "Custom";
}

const LIST_OPTIONS: {
  type: Extract<LineBlockType, "bullet" | "numbered" | "checklist">;
  label: string;
  Icon: ComponentType<{ className?: string }>;
  shortcutKey?: string;
}[] = [
  {
    type: "bullet",
    label: "Bullet list",
    Icon: BulletListIcon,
    shortcutKey: ".",
  },
  { type: "numbered", label: "Numbered list", Icon: HiNumberedList },
  {
    type: "checklist",
    label: "Checklist",
    Icon: VscChecklist,
    shortcutKey: "1",
  },
];

function HeadingLevelIcon({
  level,
  className,
}: {
  level: 1 | 2 | 3;
  className?: string;
}) {
  const subscript = level === 1 ? "₁" : level === 2 ? "₂" : "₃";

  return (
    <span
      className={`inline-flex items-baseline font-medium leading-none ${className ?? ""}`}
    >
      H
      <span className="text-[10px] leading-none">{subscript}</span>
    </span>
  );
}

function hexToRgb(hex: string): [number, number, number] | null {
  const normalized = hex.replace("#", "").trim();

  if (normalized.length === 3) {
    return [
      Number.parseInt(normalized[0] + normalized[0], 16),
      Number.parseInt(normalized[1] + normalized[1], 16),
      Number.parseInt(normalized[2] + normalized[2], 16),
    ];
  }

  if (normalized.length === 6) {
    return [
      Number.parseInt(normalized.slice(0, 2), 16),
      Number.parseInt(normalized.slice(2, 4), 16),
      Number.parseInt(normalized.slice(4, 6), 16),
    ];
  }

  return null;
}

function rgbToHex(r: number, g: number, b: number) {
  return `#${[r, g, b]
    .map((value) =>
      Math.min(255, Math.max(0, Math.round(value)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** Mix each channel toward white for a brighter ring around text-color swatches. */
const TEXT_COLOR_SWATCH_BORDER_BRIGHTEN = 0.7;
const TEXT_COLOR_SWATCH_LETTER_SIZE_CLASS = "text-[15px]";
/** Swatch “A” icons in the text color submenu (8% lighter than 650 → 598). */
const TEXT_COLOR_SWATCH_LETTER_WEIGHT_CLASS = "font-[598]";
const TEXT_COLOR_PREVIEW_FRAME_COLOR = "#B2D7eE";
// const TEXT_COLOR_PREVIEW_FRAME_COLOR = "#ced0df";
// const TEXT_COLOR_PREVIEW_FRAME_COLOR = "#c3c5d3";
// const TEXT_COLOR_PREVIEW_FRAME_COLOR = "#ababb7";
const TEXT_COLOR_GRID_COLUMNS = 6;

function brightenHexColor(hex: string, amount = TEXT_COLOR_SWATCH_BORDER_BRIGHTEN) {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;

  const [r, g, b] = rgb.map((channel) =>
    Math.min(255, Math.round(channel + (255 - channel) * amount)),
  );

  return rgbToHex(r, g, b);
}

function normalizeColorValue(color: string) {
  return color.toLowerCase().replace(/\s/g, "");
}

function rgbStringToHex(color: string) {
  const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return null;

  const [r, g, b] = match.slice(1, 4).map((value) => Number(value));
  return `#${[r, g, b]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
}

function colorsEquivalent(a: string, b: string) {
  const normalizedA = normalizeColorValue(a);
  const normalizedB = normalizeColorValue(b);
  if (normalizedA === normalizedB) return true;

  const hexA = normalizedA.startsWith("#")
    ? normalizedA
    : rgbStringToHex(a)?.toLowerCase();
  const hexB = normalizedB.startsWith("#")
    ? normalizedB
    : rgbStringToHex(b)?.toLowerCase();

  return Boolean(hexA && hexB && hexA === hexB);
}

function FormatHighlightIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12.8944 5.55279C12.725 5.214 12.3787 5 12 5C11.6212 5 11.2749 5.214 11.1055 5.55279L5.10555 17.5528C4.85856 18.0468 5.05878 18.6474 5.55276 18.8944C6.04674 19.1414 6.64741 18.9412 6.8944 18.4472L8.64957 14.9369C8.75862 14.9777 8.87671 15 9 15H15C15.1233 15 15.2413 14.9777 15.3504 14.9369L17.1055 18.4472C17.3525 18.9412 17.9532 19.1414 18.4472 18.8944C18.9412 18.6474 19.1414 18.0468 18.8944 17.5528L12.8944 5.55279ZM14.3819 13L12 8.23607L9.61801 13H14.3819Z"
      />
    </svg>
  );
}

function BlockTypeIcon({
  type,
  active,
}: {
  type: DetailTextBlockType;
  active: boolean;
}) {
  const colorClass =
    type === "text" && active
      ? "text-[#474747] dark:text-[#474747]"
      : active
        ? "text-[#2563eb]"
        : FORMAT_TOOLBAR_ICON_COLOR;

  if (type === "text") {
    return (
      <IoTextOutline
        className={`${FORMAT_TOOLBAR_ICON_SIZE_CLASS} ${colorClass}`}
        aria-hidden="true"
      />
    );
  }

  return (
    <HeadingLevelIcon
      level={type === "h1" ? 1 : type === "h2" ? 2 : 3}
      className={`${FORMAT_TOOLBAR_ICON_TEXT_CLASS} ${colorClass}`}
    />
  );
}

type DropdownShellProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ariaLabel: string;
  tooltipId: string;
  tooltipLabel: string;
  triggerClassName?: string;
  triggerStyle?: CSSProperties;
  openClassName?: string;
  menuClassName?: string;
  menuStyle?: CSSProperties;
  align?: "left" | "right" | "center";
  menuRef?: RefObject<HTMLDivElement | null>;
  menuAnchorExtraGapPx?: number;
  /** Keep the menu open while the pointer leaves (e.g. native color picker). */
  hoverCloseDisabled?: boolean;
  /** Task detail header: date-picker-style enter/exit motion on the portaled menu. */
  headerMenuMotion?: boolean;
  trigger: ReactNode;
  children: ReactNode;
};

const FORMAT_TOOLBAR_DROPDOWN_HOVER_CLOSE_MS = 120;
const FORMAT_TOOLBAR_DROPDOWN_PORTAL_Z_CLASS = "z-[10080]";
const FORMAT_TOOLBAR_DROPDOWN_GAP_PX = 4;
const FORMAT_TOOLBAR_DROPDOWN_VIEWPORT_PADDING_PX = 8;
const FORMAT_TOOLBAR_DROPDOWN_EXTRA_GAP_PX = 7;

function getFormatToolbarDropdownGapPx(menuAnchorExtraGapPx: number) {
  return menuAnchorExtraGapPx > 0
    ? FORMAT_TOOLBAR_DROPDOWN_EXTRA_GAP_PX
    : FORMAT_TOOLBAR_DROPDOWN_GAP_PX;
}

function FormatToolbarDropdownShell({
  open,
  onOpenChange,
  ariaLabel,
  tooltipId,
  tooltipLabel,
  triggerClassName = FORMAT_TOOLBAR_DROPDOWN_TRIGGER_CLASS,
  triggerStyle,
  openClassName = "bg-zinc-100 dark:bg-zinc-800",
  menuClassName = FORMAT_TOOLBAR_DROPDOWN_MENU_CLASS,
  menuStyle,
  align = "left",
  menuRef,
  menuAnchorExtraGapPx = 0,
  hoverCloseDisabled = false,
  headerMenuMotion = false,
  trigger,
  children,
}: DropdownShellProps) {
  const { surfaceClassName, scrollClassName } =
    splitFormatToolbarMenuSurfaceClasses(menuClassName);
  const menuAllowsVisibleOverflow =
    formatToolbarMenuAllowsVisibleOverflow(menuClassName);
  const menuScrollClassName = menuAllowsVisibleOverflow
    ? scrollClassName.replace(/\boverflow-hidden\b/g, "").trim()
    : scrollClassName;
  const placement = useFormatToolbarAnchorPlacement();
  const closeTimerRef = useRef<number | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const internalMenuRef = useRef<HTMLDivElement>(null);
  const resolvedMenuRef = menuRef ?? internalMenuRef;
  const [menuPosition, setMenuPosition] = useState<{
    top: number;
    left: number;
    side: FormatToolbarAnchorPlacement;
  } | null>(null);

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    const menu = resolvedMenuRef.current;
    if (!trigger || !menu) return;

    const triggerRect = trigger.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const gap = getFormatToolbarDropdownGapPx(menuAnchorExtraGapPx);
    const aboveTop = triggerRect.top - gap - menuRect.height;
    const belowTop = triggerRect.bottom + gap;
    const viewportHeight = window.visualViewport?.height ?? window.innerHeight;

    // The toolbar itself never moves when a submenu opens; instead the submenu
    // opens on the opposite side when it would not fit on the preferred one.
    let side: FormatToolbarAnchorPlacement = placement;
    if (placement === "above" && aboveTop < FORMAT_TOOLBAR_DROPDOWN_VIEWPORT_PADDING_PX) {
      side = "below";
    } else if (
      placement === "below" &&
      belowTop + menuRect.height >
        viewportHeight - FORMAT_TOOLBAR_DROPDOWN_VIEWPORT_PADDING_PX &&
      aboveTop >= FORMAT_TOOLBAR_DROPDOWN_VIEWPORT_PADDING_PX
    ) {
      side = "above";
    }

    const top = side === "above" ? aboveTop : belowTop;

    let left: number;
    if (align === "right") {
      left = triggerRect.right - menuRect.width;
    } else if (align === "center") {
      left = triggerRect.left + triggerRect.width / 2 - menuRect.width / 2;
    } else {
      left = triggerRect.left;
    }

    setMenuPosition((current) =>
      current &&
      current.top === top &&
      current.left === left &&
      current.side === side
        ? current
        : { top, left, side },
    );
  }, [align, menuAnchorExtraGapPx, placement, resolvedMenuRef]);

  useLayoutEffect(() => {
    if (!open) {
      setMenuPosition(null);
      return;
    }

    updateMenuPosition();
    const frame = window.requestAnimationFrame(updateMenuPosition);
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [open, updateMenuPosition, children]);

  useEffect(() => {
    if (hoverCloseDisabled) {
      clearCloseTimer();
    }
  }, [hoverCloseDisabled]);

  function clearCloseTimer() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function handleMouseEnter() {
    clearCloseTimer();
    onOpenChange(true);
  }

  function handleMouseLeave() {
    if (hoverCloseDisabled) return;

    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onOpenChange(false);
    }, FORMAT_TOOLBAR_DROPDOWN_HOVER_CLOSE_MS);
  }

  return (
    <FormatToolbarTooltipWrap
      label={tooltipLabel}
      tooltipId={tooltipId}
      hideTooltip={open}
    >
      <div className="relative">
        <button
          ref={triggerRef}
          type="button"
          aria-label={ariaLabel}
          aria-describedby={tooltipId}
          aria-expanded={open}
          aria-haspopup="menu"
          className={`${triggerClassName} ${open ? openClassName : ""}`}
          style={triggerStyle}
          onMouseDown={(event) => event.preventDefault()}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          onClick={() => {
            if (!open) {
              onOpenChange(true);
            }
          }}
        >
          {trigger}
        </button>

        {open ? (
          <div
            aria-hidden="true"
            className={`absolute z-10 ${
              align === "right"
                ? "right-0"
                : align === "center"
                  ? "left-1/2 -translate-x-1/2 w-8"
                  : "left-0"
            } ${
              (menuPosition?.side ?? placement) === "above"
                ? "bottom-full"
                : "top-full"
            }`}
            style={{
              height: getFormatToolbarDropdownGapPx(menuAnchorExtraGapPx),
              width: align === "center" ? undefined : "100%",
              minWidth: align === "center" ? 32 : undefined,
            }}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
          />
        ) : null}

        {open && typeof document !== "undefined"
          ? createPortal(
              headerMenuMotion ? (
                <TaskRowMenuTransition
                  solid
                  active={menuPosition !== null}
                  data-format-toolbar-dropdown-portal
                  className={`fixed ${FORMAT_TOOLBAR_DROPDOWN_PORTAL_Z_CLASS}`}
                  style={{
                    top: menuPosition?.top ?? -10000,
                    left: menuPosition?.left ?? -10000,
                  }}
                  onMouseEnter={handleMouseEnter}
                  onMouseLeave={handleMouseLeave}
                >
                  <div
                    ref={resolvedMenuRef}
                    role="menu"
                    aria-label={ariaLabel}
                    className={`${surfaceClassName} overflow-visible`}
                    style={menuStyle}
                    onMouseDown={(event) => {
                      const target = event.target;
                      if (
                        target instanceof HTMLInputElement &&
                        (target.type === "range" || target.type === "number")
                      ) {
                        return;
                      }
                      event.preventDefault();
                    }}
                  >
                    <div
                      className={`${
                        menuAllowsVisibleOverflow
                          ? "overflow-visible"
                          : "overflow-hidden"
                      } rounded-[inherit] ${menuScrollClassName}`}
                    >
                      {children}
                    </div>
                  </div>
                </TaskRowMenuTransition>
              ) : (
                <div
                  data-format-toolbar-dropdown-portal
                  className={`fixed ${FORMAT_TOOLBAR_DROPDOWN_PORTAL_Z_CLASS}`}
                  style={{
                    top: menuPosition?.top ?? -10000,
                    left: menuPosition?.left ?? -10000,
                  }}
                  onMouseEnter={handleMouseEnter}
                  onMouseLeave={handleMouseLeave}
                >
                  <div
                    ref={resolvedMenuRef}
                    role="menu"
                    aria-label={ariaLabel}
                    className={`${surfaceClassName} overflow-visible`}
                    style={menuStyle}
                    onMouseDown={(event) => {
                      const target = event.target;
                      if (
                        target instanceof HTMLInputElement &&
                        (target.type === "range" || target.type === "number")
                      ) {
                        return;
                      }
                      event.preventDefault();
                    }}
                  >
                    <div
                      className={`${
                        menuAllowsVisibleOverflow
                          ? "overflow-visible"
                          : "overflow-hidden"
                      } rounded-[inherit] ${menuScrollClassName}`}
                    >
                      {children}
                    </div>
                  </div>
                </div>
              ),
              document.body,
            )
          : null}
      </div>
    </FormatToolbarTooltipWrap>
  );
}

type DetailTextColorOption = {
  label: string;
  value: string;
  borderColor?: string;
};

export type RecentFormatColor = {
  kind: "text" | "highlight";
  color: string;
  label: string;
};

const FORMAT_COLOR_MENU_SECTION_TITLE_CLASS =
  "mb-2 text-[11px] font-medium text-gray-600 dark:text-zinc-300";

const FORMAT_TEXT_COLOR_CUSTOM_RING_GRADIENT =
  "conic-gradient(#a855f7, #ef4444, #facc15, #22c55e, #3b82f6, #a855f7)";

const FORMAT_TEXT_COLOR_CUSTOM_CHIP_CLASS =
  "menu-item-hover-focus flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 transition-transform hover:scale-110";

function toNativeColorInputValue(color: string) {
  const normalized = normalizeColorValue(color);
  if (/^#[0-9a-f]{6}$/i.test(normalized)) {
    return normalized;
  }

  const hex = rgbStringToHex(color);
  return hex ?? "#000000";
}

export type TextColorPreviewTypography = {
  fontFamily?: string;
  fontSize: number;
  lineHeight: number;
};

function TextColorSwatchButton({
  option,
  selected,
  onSelect,
  onPreviewHover,
}: {
  option: DetailTextColorOption;
  selected: boolean;
  onSelect: () => void;
  onPreviewHover?: (option: DetailTextColorOption) => void;
}) {
  const swatchBorderColor = brightenHexColor(option.value);

  return (
    <button
      type="button"
      role="menuitem"
      aria-label={option.label}
      title={option.label}
      className={`flex size-7 items-center justify-center rounded-full border-[0.5px] bg-white cursor-pointer ${TEXT_COLOR_SWATCH_LETTER_SIZE_CLASS} ${TEXT_COLOR_SWATCH_LETTER_WEIGHT_CLASS} leading-none transition-transform hover:scale-110 dark:bg-zinc-900 ${
        selected
          ? "ring-[1px] ring-zinc-200 ring-offset-1 dark:ring-zinc-700"
          : ""
      }`}
      style={{
        color: option.value,
        borderColor: swatchBorderColor,
      }}
      onMouseDown={(event) => event.preventDefault()}
      onMouseEnter={() => onPreviewHover?.(option)}
      onClick={onSelect}
    >
      A
    </button>
  );
}

function HighlightColorSwatchButton({
  option,
  selected,
  onSelect,
  onPreviewHover,
}: {
  option: { label: string; value: string };
  selected: boolean;
  onSelect: () => void;
  onPreviewHover?: (option: { label: string; value: string }) => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      aria-label={option.label}
      title={option.label}
      className={`size-7 cursor-pointer rounded-full border border-zinc-300/90 shadow-[inset_0_0_0_1px_rgb(15_23_42/0.08)] transition-transform hover:scale-110 dark:border-zinc-600 dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)] ${
        option.value.toLowerCase() === "#ffffff"
          ? "bg-white dark:bg-zinc-900"
          : ""
      } ${
        selected
          ? "ring-[1px] ring-[#d5d5d9] ring-offset-[1px] dark:ring-[#b9b9bb]"
          : ""
      }`}
      style={{ backgroundColor: option.value }}
      onMouseDown={(event) => event.preventDefault()}
      onMouseEnter={() => onPreviewHover?.(option)}
      onClick={onSelect}
    />
  );
}

export const FORMAT_NATIVE_COLOR_PICKER_OPEN_DATASET_KEY =
  "formatNativeColorPickerOpen" as const;

export function isFormatNativeColorPickerOpen() {
  if (typeof document === "undefined") return false;
  return (
    document.documentElement.dataset[FORMAT_NATIVE_COLOR_PICKER_OPEN_DATASET_KEY] ===
    "true"
  );
}

function setFormatNativeColorPickerOpenFlag(open: boolean) {
  if (typeof document === "undefined") return;
  if (open) {
    document.documentElement.dataset[FORMAT_NATIVE_COLOR_PICKER_OPEN_DATASET_KEY] =
      "true";
  } else {
    delete document.documentElement.dataset[
      FORMAT_NATIVE_COLOR_PICKER_OPEN_DATASET_KEY
    ];
  }
}

type DetailFormatTextColorDropdownProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedTextColor: string;
  textColorOptions: readonly DetailTextColorOption[];
  onSelectTextColor: (color: string) => void;
  onPreviewTextColorChange?: (color: string) => void;
  onPreviewTextColorClear?: () => void;
  recentColors?: RecentFormatColor[];
  previewText?: string;
  previewTypography?: TextColorPreviewTypography;
};

export function DetailFormatTextColorDropdown({
  open,
  onOpenChange,
  selectedTextColor,
  textColorOptions,
  onSelectTextColor,
  onPreviewTextColorChange,
  onPreviewTextColorClear,
  recentColors = [],
  previewText,
  previewTypography,
}: DetailFormatTextColorDropdownProps) {
  const placement = useFormatToolbarAnchorPlacement();
  const menuRef = useRef<HTMLDivElement>(null);
  const customColorAnchorRef = useRef<HTMLButtonElement>(null);
  const [customColorPickerOpen, setCustomColorPickerOpen] = useState(false);
  const [previewColor, setPreviewColor] = useState<string | null>(null);
  const [previewPosition, setPreviewPosition] = useState({ top: 0, left: 0 });
  const previewContent = previewText?.trim() ?? "";
  const previewFontSize = previewTypography
    ? Math.min(previewTypography.fontSize, 16)
    : 16;
  const matchedTextColorOption = textColorOptions.find((option) =>
    colorsEquivalent(option.value, selectedTextColor),
  );
  const recentTextColors = recentColors.filter((entry) => entry.kind === "text");

  function updatePreviewPosition() {
    const rect = menuRef.current?.getBoundingClientRect();
    if (!rect) return;

    setPreviewPosition({
      top:
        placement === "above" ? rect.top - 8 : rect.bottom + 8,
      left: rect.left + rect.width / 2,
    });
  }

  function handlePreviewHover(option: DetailTextColorOption) {
    onPreviewTextColorChange?.(option.value);

    if (onPreviewTextColorChange) return;

    if (!previewContent) return;

    updatePreviewPosition();
    setPreviewColor(option.value);
  }

  function clearPreview() {
    onPreviewTextColorClear?.();
    setPreviewColor(null);
  }

  function closeCustomColorPicker() {
    setCustomColorPickerOpen(false);
  }

  function toggleCustomColorPicker() {
    setCustomColorPickerOpen((current) => !current);
  }

  useEffect(() => {
    if (!open) {
      clearPreview();
      closeCustomColorPicker();
    }
  }, [open]);

  useEffect(() => {
    setFormatNativeColorPickerOpenFlag(customColorPickerOpen);
    return () => {
      setFormatNativeColorPickerOpenFlag(false);
    };
  }, [customColorPickerOpen]);

  const customPickerValue =
    normalizeHexColor(toNativeColorInputValue(selectedTextColor)) ?? "#000000";

  useEffect(() => {
    if (!previewColor) return;

    function handleReposition() {
      updatePreviewPosition();
    }

    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("resize", handleReposition);

    return () => {
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("resize", handleReposition);
    };
  }, [previewColor]);

  return (
    <>
      <FormatToolbarDropdownShell
        open={open}
        onOpenChange={onOpenChange}
        hoverCloseDisabled={customColorPickerOpen}
        ariaLabel="Text color"
        tooltipId="format-toolbar-text-color-tooltip"
        tooltipLabel="Text color"
        openClassName=""
        menuRef={menuRef}
        menuClassName={`format-toolbar-color-submenu ${FORMAT_TOOLBAR_TEXT_COLOR_MENU_CLASS} min-w-[260px] overflow-visible`}
        triggerClassName={`format-text-color-trigger flex h-8 cursor-pointer items-center gap-0.5 rounded-lg px-2 text-sm ${FORMAT_TOOLBAR_ICON_COLOR} transition-[background-color] duration-150`}
        trigger={
          <>
            <span
              className="size-[16px] shrink-0 rounded-full border bg-white p-[2px] dark:bg-zinc-900"
              style={{
                borderColor: brightenHexColor(
                  matchedTextColorOption?.value ?? selectedTextColor,
                ),
              }}
            >
              <span
                className="block size-full rounded-full"
                style={{ backgroundColor: selectedTextColor }}
              />
            </span>
            <LuChevronDown className={`size-3.5 shrink-0 ${FORMAT_TOOLBAR_CHEVRON_COLOR}`} />
          </>
        }
      >
        <div className="space-y-3 px-3 py-2" onMouseLeave={clearPreview}>
          <section>
            <p className={FORMAT_COLOR_MENU_SECTION_TITLE_CLASS}>Recently Used</p>
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                {recentTextColors.map((entry) => (
                  <TextColorSwatchButton
                    key={`recent-text-${entry.color}`}
                    option={{
                      label: entry.label,
                      value: entry.color,
                    }}
                    selected={colorsEquivalent(entry.color, selectedTextColor)}
                    onPreviewHover={handlePreviewHover}
                    onSelect={() => {
                      onSelectTextColor(entry.color);
                    }}
                  />
                ))}
              </div>
              <div className="group/format-color-custom relative shrink-0 -translate-x-[5px] translate-y-[3px]">
                <button
                  ref={customColorAnchorRef}
                  type="button"
                  role="menuitem"
                  aria-label="Custom color"
                  aria-describedby="format-toolbar-text-color-custom-tooltip"
                  aria-expanded={customColorPickerOpen}
                  className={FORMAT_TEXT_COLOR_CUSTOM_CHIP_CLASS}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={toggleCustomColorPicker}
                >
                  <span
                    aria-hidden="true"
                    className="relative flex size-7 items-center justify-center rounded-full p-[2px]"
                    style={{ background: FORMAT_TEXT_COLOR_CUSTOM_RING_GRADIENT }}
                  >
                    <span className="flex size-full items-center justify-center rounded-full bg-white dark:bg-zinc-900">
                      <LuPlus className="size-3 text-zinc-800 dark:text-zinc-100" />
                    </span>
                  </span>
                </button>
                <FormatCustomColorPickerPopover
                  anchorRef={customColorAnchorRef}
                  open={customColorPickerOpen}
                  value={customPickerValue}
                  onOpenChange={(nextOpen) => {
                    if (nextOpen) {
                      setCustomColorPickerOpen(true);
                      return;
                    }
                    closeCustomColorPicker();
                    onPreviewTextColorClear?.();
                  }}
                  onPreviewChange={(color) => {
                    onPreviewTextColorChange?.(color);
                  }}
                  onChange={(color) => {
                    onPreviewTextColorChange?.(color);
                    onSelectTextColor(color);
                  }}
                />
                <span
                  id="format-toolbar-text-color-custom-tooltip"
                  role="tooltip"
                  className={`${FORMAT_TOOLBAR_TOOLTIP_CHROME} app-hover-tooltip app-hover-tooltip-above-center bottom-[calc(100%+6px)] z-[10100]`}
                >
                  Custom color
                </span>
              </div>
            </div>
          </section>

          <section>
            <p className={FORMAT_COLOR_MENU_SECTION_TITLE_CLASS}>Text Color</p>
            <div
              className="grid gap-1.5"
              style={{
                gridTemplateColumns: `repeat(${TEXT_COLOR_GRID_COLUMNS}, minmax(0, 1fr))`,
              }}
            >
              {textColorOptions.map((option) => (
                <TextColorSwatchButton
                  key={option.value}
                  option={option}
                  selected={colorsEquivalent(option.value, selectedTextColor)}
                  onPreviewHover={handlePreviewHover}
                  onSelect={() => {
                    onSelectTextColor(option.value);
                  }}
                />
              ))}
            </div>
          </section>
        </div>
      </FormatToolbarDropdownShell>

      {previewColor && previewContent
        ? createPortal(
            <div
              className={`pointer-events-none fixed z-[300] w-max max-h-[200px] max-w-[min(400px,calc(100vw-16px))] -translate-x-1/2 overflow-y-auto overflow-x-hidden whitespace-pre-wrap break-words rounded-[19px] border-[3px] bg-white px-4 py-2 shadow-md dark:bg-zinc-900 ${
                placement === "above" ? "-translate-y-full" : ""
              }`}
              style={{
                top: previewPosition.top,
                left: previewPosition.left,
                color: previewColor,
                borderColor: TEXT_COLOR_PREVIEW_FRAME_COLOR,
                fontFamily: previewTypography?.fontFamily,
                fontSize: `${previewFontSize}px`,
                lineHeight: previewTypography?.lineHeight,
              }}
            >
              {previewContent}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

type DetailFormatHighlightColorDropdownProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedHighlightColor: string;
  highlightColorOptions: readonly { label: string; value: string }[];
  isHighlightActive?: boolean;
  onSelectHighlightColor: (color: string) => void;
  onPreviewHighlightColorChange?: (color: string) => void;
  onPreviewHighlightColorClear?: () => void;
  recentColors?: RecentFormatColor[];
};

export function DetailFormatHighlightColorDropdown({
  open,
  onOpenChange,
  selectedHighlightColor,
  highlightColorOptions,
  isHighlightActive = false,
  onSelectHighlightColor,
  onPreviewHighlightColorChange,
  onPreviewHighlightColorClear,
  recentColors = [],
}: DetailFormatHighlightColorDropdownProps) {
  const menuSelectedHighlightColor = isHighlightActive
    ? selectedHighlightColor
    : "#ffffff";
  const recentHighlightColors = recentColors.filter(
    (entry) => entry.kind === "highlight",
  );

  function handlePreviewHover(option: { label: string; value: string }) {
    onPreviewHighlightColorChange?.(option.value);
  }

  function clearPreview() {
    onPreviewHighlightColorClear?.();
  }

  return (
    <FormatToolbarDropdownShell
      open={open}
      onOpenChange={onOpenChange}
      ariaLabel="Highlight color"
      tooltipId="format-toolbar-highlight-tooltip"
      tooltipLabel="Highlight color"
      openClassName=""
      menuClassName={`format-toolbar-color-submenu ${FORMAT_TOOLBAR_HIGHLIGHT_COLOR_MENU_CLASS} min-w-[220px]`}
      triggerClassName={`format-highlight-trigger flex h-8 cursor-pointer items-center gap-0.5 rounded-lg px-2 text-sm ${FORMAT_TOOLBAR_ICON_COLOR} transition-[background-color] duration-150`}
      trigger={
        <>
          <span
            className="flex size-[22px] shrink-0 items-center justify-center rounded-[7px] border bg-white dark:bg-zinc-900"
            style={{
              borderColor: "#e9e9e7",
              backgroundColor: isHighlightActive
                ? selectedHighlightColor
                : undefined,
            }}
          >
            <FormatHighlightIcon
              className={`${FORMAT_TOOLBAR_TEXT_COLOR_ICON_SIZE_CLASS} ${FORMAT_TOOLBAR_TEXT_COLOR_ICON_COLOR}`}
            />
          </span>
          <LuChevronDown className={`size-3.5 shrink-0 ${FORMAT_TOOLBAR_CHEVRON_COLOR}`} />
        </>
      }
    >
      <div className="space-y-3 px-3 py-2" onMouseLeave={clearPreview}>
        {recentHighlightColors.length > 0 ? (
          <section>
            <p className={FORMAT_COLOR_MENU_SECTION_TITLE_CLASS}>Recently Used</p>
            <div className="flex flex-wrap gap-1.5">
              {recentHighlightColors.map((entry) => (
                <HighlightColorSwatchButton
                  key={`recent-highlight-${entry.color}`}
                  option={{ label: entry.label, value: entry.color }}
                  selected={colorsEquivalent(
                    entry.color,
                    menuSelectedHighlightColor,
                  )}
                  onPreviewHover={handlePreviewHover}
                  onSelect={() => {
                    onSelectHighlightColor(entry.color);
                    onOpenChange(false);
                  }}
                />
              ))}
            </div>
          </section>
        ) : null}

        <section>
          <p className={FORMAT_COLOR_MENU_SECTION_TITLE_CLASS}>Highlight Color</p>
          <div className="grid grid-cols-5 gap-1.5">
            {highlightColorOptions.map((option) => (
              <HighlightColorSwatchButton
                key={option.value}
                option={option}
                selected={colorsEquivalent(option.value, menuSelectedHighlightColor)}
                onPreviewHover={handlePreviewHover}
                onSelect={() => {
                  onSelectHighlightColor(option.value);
                  onOpenChange(false);
                }}
              />
            ))}
          </div>
        </section>
      </div>
    </FormatToolbarDropdownShell>
  );
}

/** @deprecated Use DetailFormatTextColorDropdown and DetailFormatHighlightColorDropdown */
export const DetailFormatTextHighlightColorDropdown = DetailFormatHighlightColorDropdown;

type DetailFormatListDropdownProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (type: Extract<LineBlockType, "bullet" | "numbered" | "checklist">) => void;
};

export function DetailFormatListDropdown({
  open,
  onOpenChange,
  onSelect,
}: DetailFormatListDropdownProps) {
  return (
    <FormatToolbarDropdownShell
      open={open}
      onOpenChange={onOpenChange}
      ariaLabel="List type"
      tooltipId="format-toolbar-list-type-tooltip"
      tooltipLabel="List type"
      menuClassName={FORMAT_TOOLBAR_LIST_BLOCK_MENU_CLASS}
      menuAnchorExtraGapPx={3}
      triggerClassName={FORMAT_TOOLBAR_DROPDOWN_TRIGGER_CLASS}
      trigger={
        <>
          <BulletListIcon
            className={`${FORMAT_TOOLBAR_ICON_SIZE_CLASS} ${FORMAT_TOOLBAR_LIST_TYPE_TRIGGER_ICON_COLOR}`}
          />
          <LuChevronDown
            className={`size-3.5 shrink-0 ${FORMAT_TOOLBAR_LIST_TYPE_TRIGGER_ICON_COLOR}`}
          />
        </>
      }
    >
      {LIST_OPTIONS.map(({ type, label, Icon, shortcutKey }) => (
        <button
          key={type}
          type="button"
          role="menuitem"
          className={FORMAT_TOOLBAR_LIST_TYPE_MENU_ITEM_CLASS}
          onClick={() => {
            onSelect(type);
            onOpenChange(false);
          }}
        >
          <Icon
            className={`${FORMAT_TOOLBAR_ICON_SIZE_CLASS} text-zinc-600 dark:text-zinc-400`}
          />
          <span className="min-w-0 flex-1 truncate text-left">{label}</span>
          {shortcutKey ? (
            <span className="ml-auto shrink-0 text-[11px] font-normal text-zinc-400 dark:text-zinc-500">
              {getFormatToolbarShortcut(shortcutKey)}
            </span>
          ) : null}
        </button>
      ))}
    </FormatToolbarDropdownShell>
  );
}

type DetailFormatTypographyDropdownProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  blockType: DetailTextBlockType;
  size: DetailFontSizeOption;
  isBlockTypeDisabled?: (type: DetailTextBlockType) => boolean;
  onSelectBlockType: (type: DetailTextBlockType) => void;
  onSelectSize: (size: DetailFontSizeOption) => void;
  onSelectPreset?: (preset: DetailTypographyPreset) => void;
  onPreviewSize?: (
    size: DetailFontSizeOption,
    options?: { live?: boolean },
  ) => void;
  onPreviewSizeClear?: () => void;
  /** Applies the last coalesced live slider preview before commit. */
  onPreviewSizeFlush?: () => void;
  onFontSizeSliderDragChange?: (dragging: boolean) => void;
  /** Restore the editor selection before +/- steps (toolbar clicks collapse selection). */
  onBeforeFontSizeStep?: () => void;
  /** Task details header: show only the numeric size in the trigger. */
  variant?: "toolbar" | "header";
};

export function DetailFormatTypographyDropdown({
  open,
  onOpenChange,
  blockType,
  size,
  isBlockTypeDisabled,
  onSelectBlockType,
  onSelectSize,
  onSelectPreset,
  onPreviewSize,
  onPreviewSizeClear,
  onPreviewSizeFlush,
  onFontSizeSliderDragChange,
  onBeforeFontSizeStep,
  variant = "toolbar",
}: DetailFormatTypographyDropdownProps) {
  const sizeOnlyTrigger = variant === "header";
  const headerTypographyMenuClassName = sizeOnlyTrigger
    ? `${FORMAT_TOOLBAR_TYPOGRAPHY_MENU_CLASS} ${TASK_DETAIL_HEADER_FORMAT_MENU_SURFACE_CLASS}`
    : FORMAT_TOOLBAR_TYPOGRAPHY_MENU_CLASS;
  const styleLabel = getTypographyStyleLabel(blockType, size);
  const sliderMin = MIN_DETAIL_FONT_SIZE_PX;
  const sliderMax = MAX_DETAIL_FONT_SIZE_PX;
  const [sliderValue, setSliderValue] = useState<number>(size);
  const [isFontSliderDragging, setIsFontSliderDragging] = useState(false);
  const isFontSliderDraggingRef = useRef(false);
  const displayedSize = detailFontSizeFromSliderValue(sliderValue);
  const triggerSizeLabel =
    open && (isFontSliderDragging || sliderValue !== size)
      ? displayedSize
      : size;

  useLayoutEffect(() => {
    if (open && !isFontSliderDraggingRef.current) {
      setSliderValue(size);
    }
  }, [open, size]);

  function endFontSliderDrag() {
    if (!isFontSliderDraggingRef.current) return;
    isFontSliderDraggingRef.current = false;
    setIsFontSliderDragging(false);
    onFontSizeSliderDragChange?.(false);
    onPreviewSizeFlush?.();
  }

  function applyPreset(preset: DetailTypographyPreset) {
    if (isBlockTypeDisabled?.(preset.blockType)) return;

    onBeforeFontSizeStep?.();

    if (onSelectPreset) {
      onSelectPreset(preset);
      return;
    }

    if (preset.blockType !== blockType) {
      onSelectBlockType(preset.blockType);
    }
    if (preset.size !== size) {
      onSelectSize(preset.size);
    }
    onOpenChange(false);
  }

  function stepSize(direction: -1 | 1) {
    onBeforeFontSizeStep?.();
    const next = stepDetailFontSizeOption(size, direction);
    onSelectSize(next);
  }

  function handleFontSizeStepPointerDown(
    event: React.PointerEvent<HTMLButtonElement>,
  ) {
    if (event.button !== 0) return;
    event.preventDefault();
    onBeforeFontSizeStep?.();
  }

  function commitSliderValue(value: number) {
    endFontSliderDrag();
    onBeforeFontSizeStep?.();
    const next = detailFontSizeFromSliderValue(value);
    setSliderValue(next);
    onSelectSize(next);
  }

  function handleSliderPointerDown(
    event: React.PointerEvent<HTMLInputElement>,
  ) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    isFontSliderDraggingRef.current = true;
    setIsFontSliderDragging(true);
    onFontSizeSliderDragChange?.(true);
    onBeforeFontSizeStep?.();
  }

  function handleSliderPointerUp(
    event: React.PointerEvent<HTMLInputElement>,
  ) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (!isFontSliderDraggingRef.current) return;
    // Commit once on release: during the drag only the live preview runs.
    commitSliderValue(Number(event.currentTarget.value));
  }

  return (
    <div
      className={
        sizeOnlyTrigger
          ? "task-details-header-format-row flex h-[34px] items-center"
          : "flex h-[31px] py-[5px]! items-center gap-px rounded-full bg-zinc-100/80 px-px dark:bg-zinc-800/70"
      }
      onMouseLeave={() => onPreviewSizeClear?.()}
    >
      {!sizeOnlyTrigger ? (
        <button
          type="button"
          className={FORMAT_TOOLBAR_TYPOGRAPHY_STEPPER_CLASS}
          aria-label="Decrease font size"
          onPointerDown={handleFontSizeStepPointerDown}
          onClick={() => stepSize(-1)}
        >
          <LuMinus className="size-3" aria-hidden="true" />
        </button>
      ) : null}

      <FormatToolbarDropdownShell
        open={open}
        onOpenChange={onOpenChange}
        ariaLabel={sizeOnlyTrigger ? "Font size" : "Text style and font size"}
        tooltipId="format-toolbar-typography-tooltip"
        tooltipLabel={sizeOnlyTrigger ? "Font size" : "Text style & size"}
        align="center"
        headerMenuMotion={sizeOnlyTrigger}
        triggerClassName={
          sizeOnlyTrigger
            ? FORMAT_HEADER_TYPOGRAPHY_TRIGGER_CLASS
            : FORMAT_TOOLBAR_TYPOGRAPHY_TRIGGER_CLASS
        }
        menuClassName={headerTypographyMenuClassName}
        menuAnchorExtraGapPx={3}
        trigger={
          sizeOnlyTrigger ? (
            <span
              className={`flex size-[18px] items-center justify-center text-[13px] font-medium leading-none tabular-nums ${FORMAT_TOOLBAR_TRIGGER_LABEL_COLOR}`}
            >
              {triggerSizeLabel}
            </span>
          ) : (
            <>
              <span
                className={`shrink-0 text-[11.5px] mr-[2px] font-medium tabular-nums ${FORMAT_TOOLBAR_TRIGGER_LABEL_COLOR}`}
              >
                {triggerSizeLabel}
              </span>
              <span
                className={`max-w-[5.5rem] truncate text-[9px] ${FORMAT_TOOLBAR_FONT_SIZE_SELECTED_COLOR}`}
              >
                {styleLabel}
              </span>
              <LuChevronDown
                className={`size-3 shrink-0 ${FORMAT_TOOLBAR_CHEVRON_COLOR}`}
              />
            </>
          )
        }
      >
        <div className="pb-1" onMouseLeave={() => onPreviewSizeClear?.()}>
          {DETAIL_TYPOGRAPHY_PRESETS.map((preset) => {
            const active = isTypographyPresetActive(preset, blockType, size);
            const disabled = isBlockTypeDisabled?.(preset.blockType) ?? false;

            return (
              <button
                key={preset.id}
                type="button"
                role="menuitem"
                disabled={disabled}
                className={`menu-item-hover-focus flex w-full cursor-pointer items-center rounded-[12px] px-2 py-1.5 text-left text-[13px] ${
                  active
                    ? "bg-[#eef3fb] dark:bg-zinc-600"
                    : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
                } ${disabled ? "cursor-not-allowed" : ""}`}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => onPreviewSize?.(preset.size)}
                onClick={() => applyPreset(preset)}
              >
                <span
                  className={`min-w-0 flex-1 truncate font-medium ${
                    disabled
                      ? "text-zinc-500 dark:text-zinc-400"
                      : active
                        ? "text-zinc-900 dark:text-zinc-50"
                        : "text-zinc-700 dark:text-zinc-200"
                  }`}
                >
                  {preset.label}
                </span>
                <span
                  className={`ml-auto min-w-[1.5rem] shrink-0 text-right font-medium tabular-nums ${
                    disabled
                      ? "text-zinc-500 dark:text-zinc-400"
                      : active
                        ? FORMAT_TOOLBAR_FONT_SIZE_SELECTED_COLOR
                        : FORMAT_TOOLBAR_TRIGGER_LABEL_COLOR
                  }`}
                >
                  {preset.size}
                </span>
                <span className="ml-1.5 flex w-3.5 shrink-0 justify-end">
                  {active ? (
                    <LuCheck
                      className="size-3 text-emerald-600"
                      aria-hidden="true"
                    />
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>

        <div className="border-t border-zinc-200/90 pt-1.5 dark:border-zinc-700">
          <div className="flex items-center gap-1">
            <button
              type="button"
              className={FORMAT_TOOLBAR_TYPOGRAPHY_STEPPER_CLASS}
              aria-label="Decrease font size"
              onPointerDown={handleFontSizeStepPointerDown}
              onClick={() => stepSize(-1)}
            >
              <LuMinus className="size-3.5" aria-hidden="true" />
            </button>
            <input
              type="range"
              min={sliderMin}
              max={sliderMax}
              step={1}
              value={sliderValue}
              aria-label="Custom font size"
              className="format-toolbar-typography-slider min-w-0 flex-1 accent-emerald-700"
              onPointerDown={handleSliderPointerDown}
              onPointerUp={handleSliderPointerUp}
              onPointerCancel={handleSliderPointerUp}
              onInput={(event) => {
                const nextValue = Number(event.currentTarget.value);
                const nextSize = detailFontSizeFromSliderValue(nextValue);
                setSliderValue(nextValue);
                onPreviewSize?.(nextSize, { live: true });
              }}
              onChange={(event) => {
                // React fires onChange on every input step of a range, not on
                // release. Committing each step mid-drag rewrites the editor and
                // restores the selection every frame, which makes the selected
                // text flicker; pointer drags commit in handleSliderPointerUp.
                // Keyboard changes (no pointer drag) still commit per step.
                if (isFontSliderDraggingRef.current) return;
                commitSliderValue(Number(event.currentTarget.value));
              }}
            />
            <DetailFontSizeNumberInput
              value={
                isFontSliderDragging ? displayedSize : size
              }
              className={`flex h-7 min-w-[1.75rem] max-w-[2.75rem] items-center justify-center rounded-md bg-zinc-100 px-0.5 tabular-nums text-[12px] font-medium dark:bg-zinc-800 ${FORMAT_TOOLBAR_TRIGGER_LABEL_COLOR}`}
              onCommit={(next) => {
                onBeforeFontSizeStep?.();
                setSliderValue(next);
                onSelectSize(next);
              }}
              onPreview={(next) => {
                onBeforeFontSizeStep?.();
                onPreviewSize?.(next);
              }}
              onFocus={onBeforeFontSizeStep}
            />
            <button
              type="button"
              className={FORMAT_TOOLBAR_TYPOGRAPHY_STEPPER_CLASS}
              aria-label="Increase font size"
              onPointerDown={handleFontSizeStepPointerDown}
              onClick={() => stepSize(1)}
            >
              <LuPlus className="size-3.5" />
            </button>
          </div>
        </div>
      </FormatToolbarDropdownShell>

      {!sizeOnlyTrigger ? (
        <button
          type="button"
          className={FORMAT_TOOLBAR_TYPOGRAPHY_STEPPER_CLASS}
          aria-label="Increase font size"
          onPointerDown={handleFontSizeStepPointerDown}
          onClick={() => stepSize(1)}
        >
          <LuPlus className="size-3" />
        </button>
      ) : null}
    </div>
  );
}

type DetailFormatIndentButtonsProps = {
  onIndent: () => void;
  onOutdent: () => void;
};

export function DetailFormatIndentButtons({
  onIndent,
  onOutdent,
}: DetailFormatIndentButtonsProps) {
  return (
    <>
      <FormatToolbarTooltipWrap
        label="Increase indent"
        shortcut="Tab"
        tooltipId="format-toolbar-indent-tooltip"
      >
        <button
          type="button"
          aria-label="Increase indent"
          aria-describedby="format-toolbar-indent-tooltip"
          className={FORMAT_TOOLBAR_INDENT_BUTTON_CLASS}
          onMouseDown={(event) => event.preventDefault()}
          onClick={onIndent}
        >
          <CiIndent
            className={FORMAT_TOOLBAR_ICON_SIZE_CLASS}
            aria-hidden="true"
          />
        </button>
      </FormatToolbarTooltipWrap>
      <FormatToolbarTooltipWrap
        label="Decrease indent"
        shortcut="⇧Tab"
        tooltipId="format-toolbar-outdent-tooltip"
      >
        <button
          type="button"
          aria-label="Decrease indent"
          aria-describedby="format-toolbar-outdent-tooltip"
          className={FORMAT_TOOLBAR_INDENT_BUTTON_CLASS}
          onMouseDown={(event) => event.preventDefault()}
          onClick={onOutdent}
        >
          <CiIndent
            className={`-scale-x-100 ${FORMAT_TOOLBAR_ICON_SIZE_CLASS}`}
            aria-hidden="true"
          />
        </button>
      </FormatToolbarTooltipWrap>
    </>
  );
}

type DetailFormatBlockTypeDropdownProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeType: DetailTextBlockType;
  isTypeDisabled?: (type: DetailTextBlockType) => boolean;
  onSelect: (type: DetailTextBlockType) => void;
};

export function DetailFormatBlockTypeDropdown({
  open,
  onOpenChange,
  activeType,
  isTypeDisabled,
  onSelect,
}: DetailFormatBlockTypeDropdownProps) {
  return (
    <FormatToolbarDropdownShell
      open={open}
      onOpenChange={onOpenChange}
      ariaLabel="Block type"
      tooltipId="format-toolbar-block-type-tooltip"
      tooltipLabel="Text style"
      menuClassName={FORMAT_TOOLBAR_LIST_BLOCK_MENU_CLASS}
      menuAnchorExtraGapPx={3}
      trigger={
        <>
          <span
            className={`font-medium ${FORMAT_TOOLBAR_TRIGGER_LABEL_COLOR} ${
              activeType === "text" ? "text-[14px]" : FORMAT_TOOLBAR_ICON_TEXT_CLASS
            }`}
          >
            Aa
          </span>
          <LuChevronDown className={`size-3.5 shrink-0 ${FORMAT_TOOLBAR_CHEVRON_COLOR}`} />
        </>
      }
    >
      {TEXT_BLOCK_OPTIONS.map((option) => {
        const active = activeType === option.type;
        const disabled = isTypeDisabled?.(option.type) ?? false;

        return (
          <button
            key={option.type}
            type="button"
            role="menuitem"
            disabled={disabled}
            className={`${FORMAT_TOOLBAR_LIST_BLOCK_MENU_ITEM_CLASS} ${
              active ? "bg-zinc-100 dark:bg-zinc-800" : ""
            } ${disabled ? "cursor-not-allowed opacity-40" : ""}`}
            onClick={() => {
              if (disabled) return;
              onSelect(option.type);
              onOpenChange(false);
            }}
          >
            <BlockTypeIcon type={option.type} active={active} />
            {option.label}
          </button>
        );
      })}
    </FormatToolbarDropdownShell>
  );
}

type DetailFormatFontFamilyDropdownProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  familyId: DetailFontFamilyId;
  onSelectFamily: (familyId: DetailFontFamilyId) => void;
  onPreviewFamily?: (familyId: DetailFontFamilyId) => void;
  onPreviewFamilyClear?: () => void;
};

export function DetailFormatFontFamilyDropdown({
  open,
  onOpenChange,
  familyId,
  onSelectFamily,
  onPreviewFamily,
  onPreviewFamilyClear,
}: DetailFormatFontFamilyDropdownProps) {
  const formatToolbarFontOptions = getFormatToolbarFontFamilyOptions();
  const familyLabel = getDetailFontFamilyLabel(familyId);
  const selectedFontFamily = getDetailFontFamilyValue(familyId);

  return (
    <FormatToolbarDropdownShell
      open={open}
      onOpenChange={onOpenChange}
      ariaLabel="Font family"
      tooltipId="format-toolbar-font-family-tooltip"
      tooltipLabel="Font family"
      triggerClassName={FORMAT_TOOLBAR_FONT_FAMILY_TRIGGER_CLASS}
      menuClassName={`${FORMAT_TOOLBAR_FONT_FAMILY_MENU_CLASS} max-h-72 overflow-y-auto`}
      menuStyle={{ minWidth: "128px" }}
      trigger={
        <>
          <span
            className="max-w-[120px] truncate whitespace-nowrap"
            style={
              selectedFontFamily
                ? { fontFamily: selectedFontFamily }
                : undefined
            }
          >
            {familyLabel}
          </span>
          <LuChevronDown className={`size-3.5 shrink-0 ${FORMAT_TOOLBAR_CHEVRON_COLOR}`} />
        </>
      }
    >
      <div onMouseLeave={() => onPreviewFamilyClear?.()}>
      {formatToolbarFontOptions.map((option) => (
        <button
          key={option.id}
          type="button"
          role="menuitem"
          className={`${FORMAT_TOOLBAR_FONT_FAMILY_ITEM_CLASS} ${
            familyId !== "mixed" && option.id === familyId
              ? "bg-zinc-100 dark:bg-zinc-800"
              : ""
          }`}
          style={option.value ? { fontFamily: option.value } : undefined}
          onMouseDown={(event) => event.preventDefault()}
          onMouseEnter={() => onPreviewFamily?.(option.id)}
          onClick={() => {
            onSelectFamily(option.id);
            onOpenChange(false);
          }}
        >
          {option.label}
        </button>
      ))}
      </div>
    </FormatToolbarDropdownShell>
  );
}

type DetailFormatFontSizeDropdownProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  size: DetailFontSizeOption;
  onSelectSize: (size: DetailFontSizeOption) => void;
  onPreviewSize?: (size: DetailFontSizeOption) => void;
  onPreviewSizeClear?: () => void;
};

export function DetailFormatFontSizeDropdown({
  open,
  onOpenChange,
  size,
  onSelectSize,
  onPreviewSize,
  onPreviewSizeClear,
}: DetailFormatFontSizeDropdownProps) {
  return (
    <FormatToolbarDropdownShell
      open={open}
      onOpenChange={onOpenChange}
      ariaLabel="Font size"
      tooltipId="format-toolbar-font-size-tooltip"
      tooltipLabel="Font size"
      triggerClassName={FORMAT_TOOLBAR_FONT_SIZE_TRIGGER_CLASS}
      menuClassName={`${FORMAT_TOOLBAR_DROPDOWN_MENU_CLASS} min-w-[168px]`}
      trigger={
        <>
          <span className={`whitespace-nowrap ${FORMAT_TOOLBAR_FONT_SIZE_TEXT_CLASS}`}>
            {size}
          </span>
          <LuChevronDown className={`size-3.5 shrink-0 ${FORMAT_TOOLBAR_CHEVRON_COLOR}`} />
        </>
      }
    >
      <div
        className="grid grid-cols-4 gap-0.5 px-1 py-1"
        onMouseLeave={() => onPreviewSizeClear?.()}
      >
        {DETAIL_FONT_SIZE_OPTIONS.map((option) => (
          <button
            key={option}
            type="button"
            role="menuitem"
            onMouseEnter={() => onPreviewSize?.(option)}
            className={`menu-item-hover-focus cursor-pointer rounded-md px-1 py-1 text-center ${FORMAT_TOOLBAR_FONT_SIZE_TEXT_CLASS} hover:bg-zinc-100/50 dark:hover:bg-zinc-800 ${
              option === size
                ? `bg-zinc-100 font-medium ${FORMAT_TOOLBAR_FONT_SIZE_SELECTED_COLOR} dark:bg-zinc-800`
                : FORMAT_TOOLBAR_TRIGGER_LABEL_COLOR
            }`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              onSelectSize(option);
              onOpenChange(false);
            }}
          >
            {option}
          </button>
        ))}
      </div>
    </FormatToolbarDropdownShell>
  );
}

type DetailFormatLineHeightDropdownProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lineHeight: DetailLineHeightOption;
  onSelectLineHeight: (lineHeight: DetailLineHeightOption) => void;
};

export function DetailFormatLineHeightDropdown({
  open,
  onOpenChange,
  lineHeight,
  onSelectLineHeight,
}: DetailFormatLineHeightDropdownProps) {
  return (
    <FormatToolbarDropdownShell
      open={open}
      onOpenChange={onOpenChange}
      ariaLabel="Line height"
      tooltipId="format-toolbar-line-height-tooltip"
      tooltipLabel="Line height"
      triggerClassName={FORMAT_TOOLBAR_FONT_SIZE_TRIGGER_CLASS}
      menuClassName={`${FORMAT_TOOLBAR_DROPDOWN_MENU_CLASS} min-w-[188px] p-0`}
      trigger={
        <>
          <span
            className={FORMAT_TOOLBAR_LINE_HEIGHT_VALUE_WRAP_CLASS}
            aria-hidden="true"
          >
            <AiOutlineLineHeight
              className={`shrink-0 ${FORMAT_TOOLBAR_LINE_HEIGHT_ICON_SIZE_CLASS} ${FORMAT_TOOLBAR_LINE_HEIGHT_ICON_COLOR}`}
              aria-hidden="true"
            />
            <span
              className={`${FORMAT_TOOLBAR_LINE_HEIGHT_VALUE_CLASS} ${FORMAT_TOOLBAR_TRIGGER_LABEL_COLOR}`}
            >
              {lineHeight}
            </span>
          </span>
          <LuChevronDown
            className={`size-3.5 shrink-0 ${FORMAT_TOOLBAR_CHEVRON_COLOR}`}
            aria-hidden="true"
          />
        </>
      }
    >
      <DetailLineHeightControl
        open={open}
        value={lineHeight}
        onSelect={(nextLineHeight) => {
          onSelectLineHeight(nextLineHeight);
          onOpenChange(false);
        }}
        className="max-h-[min(70vh,300px)] border-0 shadow-none"
      />
    </FormatToolbarDropdownShell>
  );
}

type DetailFormatOverflowMenuProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  menuRef?: RefObject<HTMLDivElement | null>;
  onLink: () => void;
  onUnderline: () => void;
  onStrikethrough: () => void;
  onSuperscript: () => void;
  onSubscript: () => void;
};

export function DetailFormatOverflowMenu({
  open,
  onOpenChange,
  menuRef,
  onLink,
  onUnderline,
  onStrikethrough,
  onSuperscript,
  onSubscript,
}: DetailFormatOverflowMenuProps) {
  return (
    <FormatToolbarDropdownShell
      open={open}
      onOpenChange={onOpenChange}
      ariaLabel="More formatting options"
      tooltipId="format-toolbar-more-tooltip"
      tooltipLabel="More options"
      align="center"
      triggerClassName={FORMAT_TOOLBAR_OVERFLOW_MENU_TRIGGER_CLASS}
      menuClassName={FORMAT_TOOLBAR_OVERFLOW_MENU_CLASS}
      trigger={
        <span
          className={`flex ${FORMAT_TOOLBAR_ICON_SIZE_CLASS} items-center justify-center ${FORMAT_TOOLBAR_ICON_TEXT_CLASS} tracking-widest ${FORMAT_TOOLBAR_ICON_COLOR_MUTED}`}
        >
          ···
        </span>
      }
    >
      <div ref={menuRef}>
        <button
          type="button"
          role="menuitem"
          className={`${FORMAT_TOOLBAR_OVERFLOW_MENU_ITEM_CLASS} flex items-center gap-2`}
          style={{ fontSize: "13px" }}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            onLink();
            onOpenChange(false);
          }}
        >
          <BiLink
            className={`${FORMAT_TOOLBAR_OVERFLOW_MENU_ICON_CLASS} ${FORMAT_TOOLBAR_ICON_SIZE_CLASS} -translate-x-[2px] ${FORMAT_TOOLBAR_ICON_COLOR_MUTED}`}
            aria-hidden
          />
          <span className="min-w-0 flex-1 truncate text-left">Add link</span>
          <span className="ml-auto shrink-0 text-[11px] font-normal text-zinc-400 dark:text-zinc-500">
            {getFormatToolbarShortcut("k")}
          </span>
        </button>
        <button
          type="button"
          role="menuitem"
          className={FORMAT_TOOLBAR_OVERFLOW_MENU_ITEM_CLASS}
          style={{ fontSize: "13px" }}
          onClick={() => {
            onUnderline();
            onOpenChange(false);
          }}
        >
          <span
            className={`${FORMAT_TOOLBAR_OVERFLOW_MENU_ICON_CLASS} ${FORMAT_TOOLBAR_ICON_TEXT_CLASS} -translate-x-[3px] underline`}
          >
            U
          </span>
          Underline
        </button>
        <button
          type="button"
          role="menuitem"
          className={`${FORMAT_TOOLBAR_OVERFLOW_MENU_ITEM_CLASS} flex items-center gap-2`}
          style={{ fontSize: "13px" }}
          onClick={() => {
            onStrikethrough();
            onOpenChange(false);
          }}
        >
          <span
            className={`${FORMAT_TOOLBAR_OVERFLOW_MENU_ICON_CLASS} ${FORMAT_TOOLBAR_ICON_TEXT_CLASS} -translate-x-[3px] line-through`}
          >
            S
          </span>
          <span className="min-w-0 flex-1 truncate text-left">Strikethrough</span>
          <span className="ml-auto shrink-0 text-[11px] font-normal text-zinc-400 dark:text-zinc-500">
            {getFormatToolbarModShiftShortcut("x")}
          </span>
        </button>
        <button
          type="button"
          role="menuitem"
          className={FORMAT_TOOLBAR_OVERFLOW_MENU_ITEM_CLASS}
          style={{ fontSize: "13px" }}
          onClick={() => {
            onSuperscript();
            onOpenChange(false);
          }}
        >
          <span
            className={`${FORMAT_TOOLBAR_OVERFLOW_MENU_ICON_CLASS} ${FORMAT_TOOLBAR_ICON_TEXT_CLASS} font-medium`}
          >
            x²
          </span>
          Superscript
        </button>
        <button
          type="button"
          role="menuitem"
          className={FORMAT_TOOLBAR_OVERFLOW_MENU_ITEM_CLASS}
          style={{ fontSize: "13px" }}
          onClick={() => {
            onSubscript();
            onOpenChange(false);
          }}
        >
          <span
            className={`${FORMAT_TOOLBAR_OVERFLOW_MENU_ICON_CLASS} ${FORMAT_TOOLBAR_ICON_TEXT_CLASS} font-medium`}
          >
            x₂
          </span>
          Subscript
        </button>
      </div>
    </FormatToolbarDropdownShell>
  );
}
