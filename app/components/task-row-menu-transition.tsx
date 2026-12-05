"use client";

import type { ComponentPropsWithoutRef, Ref } from "react";
import { TASK_LIST_CONTEXT_WINDOW_MOTION } from "@/lib/context-window-motion-variants";
import { ContextWindowMenuTransition } from "./context-window-menu-transition";

type TaskRowMenuTransitionProps = ComponentPropsWithoutRef<"div"> & {
  innerRef?: Ref<HTMLDivElement>;
  active?: boolean;
  /** When omitted, tracks `active`. Set false to play the close animation before unmount. */
  open?: boolean;
  onExited?: () => void;
  motionTransformOrigin?: React.CSSProperties["transformOrigin"];
  /** @deprecated Ignored — production context window motion is always used. */
  solid?: boolean;
  /** @deprecated Ignored — production context window motion is always used. */
  stable?: boolean;
};

/**
 * Fixed task-row / sidebar context shells (label, priority, task menu, etc.).
 */
export function TaskRowMenuTransition({
  innerRef,
  active = true,
  open,
  onExited,
  motionTransformOrigin = "top left",
  solid: _solid,
  stable: _stable,
  style,
  children,
  ...rest
}: TaskRowMenuTransitionProps) {
  const motionOpen = open ?? active;

  return (
    <ContextWindowMenuTransition
      {...rest}
      open={motionOpen}
      active={active}
      innerRef={innerRef}
      onExited={onExited}
      motionTiming={TASK_LIST_CONTEXT_WINDOW_MOTION}
      motionTransformOrigin={motionTransformOrigin}
      style={{ transformOrigin: motionTransformOrigin, ...style }}
    >
      {children}
    </ContextWindowMenuTransition>
  );
}