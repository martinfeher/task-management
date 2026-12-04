"use client";

import type { MouseEvent } from "react";

/** From import/checkmarks — Soft circle & Ripple effect (see task-animated-check.css). */
export type TaskAnimatedCheckStyle = "soft" | "ripple";

type TaskAnimatedCheckProps = {
  checked: boolean;
  onChange: () => void;
  label: string;
  style?: TaskAnimatedCheckStyle;
  /** Hover-state preview in the style grid. */
  preview?: boolean;
  large?: boolean;
  className?: string;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
};

export function TaskAnimatedCheck({
  checked,
  onChange,
  label,
  style = "soft",
  preview = false,
  large = false,
  className = "",
  onClick,
}: TaskAnimatedCheckProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        onClick?.(event);
        onChange();
      }}
      onPointerDown={(event) => event.stopPropagation()}
      className={`check-control check-${style} ${checked ? "is-checked" : ""} ${
        preview ? "is-preview" : ""
      } ${large ? "check-large" : ""} ${className}`.trim()}
    >
      <span className="check-halo" />
      <span className="check-shape">
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="m6 12 4 4 8-8" pathLength={1} />
        </svg>
      </span>
      <span className="check-particles" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
        <i />
      </span>
    </button>
  );
}