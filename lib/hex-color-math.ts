import { normalizeHexColor } from "@/lib/sidebar-background-types";

export type HsvColor = {
  h: number;
  s: number;
  v: number;
};

export type RgbColor = {
  r: number;
  g: number;
  b: number;
};

export function hexToRgbChannels(hex: string): RgbColor | null {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return null;

  return {
    r: Number.parseInt(normalized.slice(1, 3), 16),
    g: Number.parseInt(normalized.slice(3, 5), 16),
    b: Number.parseInt(normalized.slice(5, 7), 16),
  };
}

export function rgbChannelsToHex(r: number, g: number, b: number) {
  return `#${[r, g, b]
    .map((channel) =>
      Math.max(0, Math.min(255, Math.round(channel)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

export function hexToHsv(hex: string): HsvColor {
  const rgb = hexToRgbChannels(hex);
  if (!rgb) return { h: 0, s: 0, v: 0 };

  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let h = 0;
  const s = max === 0 ? 0 : delta / max;
  const v = max;

  if (delta !== 0) {
    switch (max) {
      case r:
        h = ((g - b) / delta + (g < b ? 6 : 0)) / 6;
        break;
      case g:
        h = ((b - r) / delta + 2) / 6;
        break;
      default:
        h = ((r - g) / delta + 4) / 6;
        break;
    }
  }

  return { h: h * 360, s: s * 100, v: v * 100 };
}

export function hsvToHex(h: number, s: number, v: number) {
  const saturation = s / 100;
  const value = v / 100;
  const chroma = value * saturation;
  const intermediate = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const match = value - chroma;

  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) {
    r = chroma;
    g = intermediate;
  } else if (h < 120) {
    r = intermediate;
    g = chroma;
  } else if (h < 180) {
    g = chroma;
    b = intermediate;
  } else if (h < 240) {
    g = intermediate;
    b = chroma;
  } else if (h < 300) {
    r = intermediate;
    b = chroma;
  } else {
    r = chroma;
    b = intermediate;
  }

  return rgbChannelsToHex((r + match) * 255, (g + match) * 255, (b + match) * 255);
}

export function clampPopoverPosition(
  top: number,
  left: number,
  width: number,
  height: number,
) {
  const margin = 8;
  const maxLeft = window.innerWidth - width - margin;
  const maxTop = window.innerHeight - height - margin;

  return {
    top: Math.max(margin, Math.min(top, maxTop)),
    left: Math.max(margin, Math.min(left, maxLeft)),
  };
}