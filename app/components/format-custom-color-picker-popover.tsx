"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  clampPopoverPosition,
  hexToHsv,
  hexToRgbChannels,
  hsvToHex,
  rgbChannelsToHex,
  type HsvColor,
} from "@/lib/hex-color-math";
import { normalizeHexColor } from "@/lib/sidebar-background-types";

type FormatCustomColorPickerPopoverProps = {
  anchorRef: React.RefObject<HTMLElement | null>;
  open: boolean;
  value: string;
  onOpenChange: (open: boolean) => void;
  onChange: (color: string) => void;
  onPreviewChange?: (color: string) => void;
};

function stopInteraction(event: React.SyntheticEvent) {
  event.stopPropagation();
}

function parseRgbChannel(value: string) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.min(255, parsed));
}

export function FormatCustomColorPickerPopover({
  anchorRef,
  open,
  value,
  onOpenChange,
  onChange,
  onPreviewChange,
}: FormatCustomColorPickerPopoverProps) {
  const popoverId = useId();
  const popoverRef = useRef<HTMLDivElement>(null);
  const svAreaRef = useRef<HTMLDivElement>(null);
  const [popoverPosition, setPopoverPosition] = useState({ top: 0, left: 0 });
  const [hsv, setHsv] = useState<HsvColor>(() => hexToHsv(value));
  const [hexDraft, setHexDraft] = useState(value);
  const [rgbDraft, setRgbDraft] = useState(() => {
    const rgb = hexToRgbChannels(value) ?? { r: 0, g: 0, b: 0 };
    return {
      r: String(rgb.r),
      g: String(rgb.g),
      b: String(rgb.b),
    };
  });

  useEffect(() => {
    if (!open) return;
    const normalized = normalizeHexColor(value) ?? "#000000";
    setHsv(hexToHsv(normalized));
    setHexDraft(normalized);
    const rgb = hexToRgbChannels(normalized) ?? { r: 0, g: 0, b: 0 };
    setRgbDraft({ r: String(rgb.r), g: String(rgb.g), b: String(rgb.b) });
  }, [open, value]);

  useEffect(() => {
    if (!open) return;

    const rect = anchorRef.current?.getBoundingClientRect();
    const popoverRect = popoverRef.current?.getBoundingClientRect();
    if (!rect) return;

    const width = popoverRect?.width ?? 232;
    const height = popoverRect?.height ?? 280;
    setPopoverPosition(
      clampPopoverPosition(rect.bottom + 8, rect.left, width, height),
    );
  }, [anchorRef, open]);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (popoverRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onOpenChange(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onOpenChange(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [anchorRef, onOpenChange, open]);

  function emitColor(hex: string) {
    const normalized = normalizeHexColor(hex);
    if (!normalized) return;
    onPreviewChange?.(normalized);
    onChange(normalized);
    setHexDraft(normalized);
    const rgb = hexToRgbChannels(normalized) ?? { r: 0, g: 0, b: 0 };
    setRgbDraft({ r: String(rgb.r), g: String(rgb.g), b: String(rgb.b) });
    setHsv(hexToHsv(normalized));
  }

  function applyHsv(next: HsvColor) {
    const hex = hsvToHex(next.h, next.s, next.v);
    setHsv(next);
    emitColor(hex);
  }

  function updateSvFromPointer(clientX: number, clientY: number) {
    const area = svAreaRef.current;
    if (!area) return;

    const rect = area.getBoundingClientRect();
    const saturation = Math.max(
      0,
      Math.min(100, ((clientX - rect.left) / rect.width) * 100),
    );
    const brightness = Math.max(
      0,
      Math.min(100, (1 - (clientY - rect.top) / rect.height) * 100),
    );

    applyHsv({ h: hsv.h, s: saturation, v: brightness });
  }

  function handleSvPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    updateSvFromPointer(event.clientX, event.clientY);

    function handlePointerMove(moveEvent: PointerEvent) {
      updateSvFromPointer(moveEvent.clientX, moveEvent.clientY);
    }

    function handlePointerUp() {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
  }

  function commitHexDraft() {
    const normalized = normalizeHexColor(hexDraft);
    if (normalized) {
      emitColor(normalized);
      return;
    }
    const fallback = normalizeHexColor(value) ?? "#000000";
    setHexDraft(fallback);
    const rgb = hexToRgbChannels(fallback) ?? { r: 0, g: 0, b: 0 };
    setRgbDraft({ r: String(rgb.r), g: String(rgb.g), b: String(rgb.b) });
    setHsv(hexToHsv(fallback));
  }

  function commitRgbDraft() {
    const r = parseRgbChannel(rgbDraft.r);
    const g = parseRgbChannel(rgbDraft.g);
    const b = parseRgbChannel(rgbDraft.b);
    if (r === null || g === null || b === null) {
      const fallback = normalizeHexColor(value) ?? "#000000";
      const fallbackRgb = hexToRgbChannels(fallback) ?? { r: 0, g: 0, b: 0 };
      setRgbDraft({
        r: String(fallbackRgb.r),
        g: String(fallbackRgb.g),
        b: String(fallbackRgb.b),
      });
      return;
    }
    emitColor(rgbChannelsToHex(r, g, b));
  }

  if (!open || typeof document === "undefined") return null;

  const displayHex = normalizeHexColor(hexDraft) ?? normalizeHexColor(value) ?? "#000000";
  const hueHex = hsvToHex(hsv.h, 100, 100);

  return createPortal(
    <div
      ref={popoverRef}
      id={popoverId}
      data-format-custom-color-picker
      role="dialog"
      aria-label="Custom text color"
      className="fixed z-[10120] w-[232px] rounded-xl border border-zinc-200 bg-white p-3 shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
      style={{
        top: popoverPosition.top,
        left: popoverPosition.left,
      }}
      onClick={stopInteraction}
      onPointerDown={stopInteraction}
    >
      <div
        ref={svAreaRef}
        className="relative h-32 w-full cursor-crosshair overflow-hidden rounded-lg"
        style={{ backgroundColor: hueHex }}
        onPointerDown={handleSvPointerDown}
      >
        <div className="absolute inset-0 bg-linear-to-r from-white to-transparent" />
        <div className="absolute inset-0 bg-linear-to-t from-black to-transparent" />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
          style={{
            left: `${hsv.s}%`,
            top: `${100 - hsv.v}%`,
            backgroundColor: displayHex,
          }}
        />
      </div>

      <input
        type="range"
        min={0}
        max={360}
        step={1}
        aria-label="Hue"
        value={Math.round(hsv.h)}
        onChange={(event) => {
          applyHsv({
            ...hsv,
            h: Number(event.target.value),
          });
        }}
        className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full"
        style={{
          background:
            "linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)",
        }}
      />

      <label className="mt-3 block text-[11px] font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
        Hex
        <input
          type="text"
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          aria-label="Hex color value"
          value={hexDraft}
          onChange={(event) => setHexDraft(event.target.value)}
          onBlur={commitHexDraft}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commitHexDraft();
            }
          }}
          className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 font-mono text-xs lowercase text-zinc-800 outline-none focus:border-zinc-400 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-500"
        />
      </label>

      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {(["r", "g", "b"] as const).map((channel) => (
          <label
            key={channel}
            className="text-[10px] font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400"
          >
            {channel.toUpperCase()}
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              aria-label={`${channel.toUpperCase()} channel`}
              value={rgbDraft[channel]}
              onChange={(event) =>
                setRgbDraft((current) => ({
                  ...current,
                  [channel]: event.target.value.replace(/[^\d]/g, ""),
                }))
              }
              onBlur={commitRgbDraft}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitRgbDraft();
                }
              }}
              className="mt-0.5 w-full rounded-md border border-zinc-300 bg-white px-1.5 py-1 text-center font-mono text-xs text-zinc-800 outline-none focus:border-zinc-400 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-500"
            />
          </label>
        ))}
      </div>
    </div>,
    document.body,
  );
}