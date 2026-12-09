import {
  DEFAULT_TASK_DETAIL_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT,
  normalizeTaskDetailSelectionTextBrightnessCoefficient,
} from "@/lib/task-detail-selection-settings-types";

export const TASK_DETAILS_SELECTION_BACKGROUND_CSS_VAR =
  "--task-details-selection-background";
export const TASK_DETAILS_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT_CSS_VAR =
  "--task-details-selection-text-brightness-coefficient";

const DEFAULT_SELECTION_HIGHLIGHT_BACKGROUND = "#eeeef7";
/** Brightest neutral gray for selection behind saturated (colored) text. */
export const TASK_DETAILS_COLORED_TEXT_SELECTION_HIGHLIGHT_MAX = "#DEDEE8";
const COLORED_TEXT_SELECTION_HIGHLIGHT_FLOOR = "#DEDEE8";
const COLORED_TEXT_SATURATION_THRESHOLD = 0.12;
const BLACK_REFERENCE_LUMINANCE = 0;

type Rgb = [number, number, number];

function parseCssColorToRgb(color: string): Rgb | null {
  const trimmed = color.trim();
  if (!trimmed) return null;

  if (/^#[0-9a-f]{6}$/i.test(trimmed)) {
    const hex = trimmed.slice(1);
    return [
      Number.parseInt(hex.slice(0, 2), 16),
      Number.parseInt(hex.slice(2, 4), 16),
      Number.parseInt(hex.slice(4, 6), 16),
    ];
  }

  const rgbMatch = trimmed.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i,
  );
  if (rgbMatch) {
    return [
      Math.round(Number.parseFloat(rgbMatch[1])),
      Math.round(Number.parseFloat(rgbMatch[2])),
      Math.round(Number.parseFloat(rgbMatch[3])),
    ];
  }

  return null;
}

function channelToLinear(channel: number) {
  const scaled = channel / 255;
  return scaled <= 0.04045
    ? scaled / 12.92
    : Math.pow((scaled + 0.055) / 1.055, 2.4);
}

function relativeLuminanceFromRgb(rgb: Rgb) {
  const [r, g, b] = rgb;
  return (
    0.2126 * channelToLinear(r) +
    0.7152 * channelToLinear(g) +
    0.0722 * channelToLinear(b)
  );
}

function rgbToHex([r, g, b]: Rgb) {
  const toHex = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function mixRgbColors(base: Rgb, target: Rgb, amount: number): Rgb {
  const mix = Math.max(0, Math.min(1, amount));
  return [
    base[0] + (target[0] - base[0]) * mix,
    base[1] + (target[1] - base[1]) * mix,
    base[2] + (target[2] - base[2]) * mix,
  ];
}

function rgbSaturation(rgb: Rgb) {
  const max = Math.max(rgb[0], rgb[1], rgb[2]);
  const min = Math.min(rgb[0], rgb[1], rgb[2]);
  if (max <= 0) return 0;
  return (max - min) / max;
}

function clampRgbToMaxLuminance(rgb: Rgb, cap: Rgb) {
  const capLuminance = relativeLuminanceFromRgb(cap);
  if (relativeLuminanceFromRgb(rgb) <= capLuminance) {
    return rgb;
  }

  return cap;
}

export function getSelectionHighlightBaseColor(
  root: HTMLElement = document.documentElement,
) {
  const value = window
    .getComputedStyle(root)
    .getPropertyValue(TASK_DETAILS_SELECTION_BACKGROUND_CSS_VAR)
    .trim();

  return value || DEFAULT_SELECTION_HIGHLIGHT_BACKGROUND;
}

export function getSelectionTextBrightnessCoefficient(
  root: HTMLElement = document.documentElement,
) {
  const raw = window
    .getComputedStyle(root)
    .getPropertyValue(TASK_DETAILS_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT_CSS_VAR)
  .trim();

  if (!raw) {
    return DEFAULT_TASK_DETAIL_SELECTION_TEXT_BRIGHTNESS_COEFFICIENT;
  }

  return normalizeTaskDetailSelectionTextBrightnessCoefficient(raw);
}

function resolveForegroundRgbFromElement(
  element: HTMLElement,
  editor: HTMLElement,
): Rgb | null {
  let current: HTMLElement | null = element;

  while (current && current !== editor) {
    const inlineColor = current.style.color.trim();
    if (inlineColor) {
      const inlineRgb = parseCssColorToRgb(inlineColor);
      if (inlineRgb) return inlineRgb;
    }

    const computedColor = window.getComputedStyle(current).color;
    const computedRgb = parseCssColorToRgb(computedColor);
    if (computedRgb) return computedRgb;

    current = current.parentElement;
  }

  return null;
}

export function getAverageForegroundColorInRange(
  editor: HTMLElement,
  range: Range,
): string {
  const samples: Rgb[] = [];

  const addSample = (rgb: Rgb | null) => {
    if (rgb) samples.push(rgb);
  };

  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  let textNode = walker.nextNode();
  while (textNode) {
    if (
      range.intersectsNode(textNode) &&
      textNode.parentElement &&
      !textNode.parentElement.closest(".detail-image-wrapper")
    ) {
      addSample(
        resolveForegroundRgbFromElement(textNode.parentElement, editor),
      );
    }
    textNode = walker.nextNode();
  }

  for (const element of editor.querySelectorAll("span, font, mark, a")) {
    if (!(element instanceof HTMLElement)) continue;
    if (!range.intersectsNode(element)) continue;
    if (element.closest(".detail-image-wrapper")) continue;
    addSample(resolveForegroundRgbFromElement(element, editor));
  }

  if (samples.length === 0) {
    const editorRgb = parseCssColorToRgb(window.getComputedStyle(editor).color);
    return editorRgb ? rgbToHex(editorRgb) : "#2e2e2e";
  }

  const total = samples.reduce(
    (acc, [r, g, b]) => {
      acc[0] += r;
      acc[1] += g;
      acc[2] += b;
      return acc;
    },
    [0, 0, 0] as Rgb,
  );

  const average: Rgb = [
    total[0] / samples.length,
    total[1] / samples.length,
    total[2] / samples.length,
  ];

  return rgbToHex(average);
}

export function resolveSelectionHighlightBackground(
  baseColor: string,
  averageTextColor: string,
  coefficient: number,
): string {
  const baseRgb = parseCssColorToRgb(baseColor);
  const textRgb = parseCssColorToRgb(averageTextColor);
  if (!baseRgb || !textRgb) {
    return baseColor;
  }

  const textLuminance = relativeLuminanceFromRgb(textRgb);
  if (textLuminance <= BLACK_REFERENCE_LUMINANCE + 0.001) {
    return baseColor;
  }

  const textBrighterRatio =
    (textLuminance - BLACK_REFERENCE_LUMINANCE) /
    (1 - BLACK_REFERENCE_LUMINANCE);
  const mixAmount = Math.min(1, textBrighterRatio * coefficient);
  if (mixAmount <= 0) {
    return baseColor;
  }

  if (rgbSaturation(textRgb) >= COLORED_TEXT_SATURATION_THRESHOLD) {
    const capRgb = parseCssColorToRgb(
      TASK_DETAILS_COLORED_TEXT_SELECTION_HIGHLIGHT_MAX,
    );
    const floorRgb = parseCssColorToRgb(COLORED_TEXT_SELECTION_HIGHLIGHT_FLOOR);
    if (!capRgb || !floorRgb) {
      return baseColor;
    }

    const grayHighlight = clampRgbToMaxLuminance(
      mixRgbColors(floorRgb, capRgb, mixAmount),
      capRgb,
    );
    return rgbToHex(grayHighlight);
  }

  return rgbToHex(mixRgbColors(baseRgb, [255, 255, 255], mixAmount));
}