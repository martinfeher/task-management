"use client";

import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type Ref,
} from "react";
import { TASK_DATE_PICKER_CONTEXT_WINDOW_MOTION } from "@/lib/context-window-motion-variants";

type TaskDatePickerMenuTransitionProps = ComponentPropsWithoutRef<"div"> & {
  open: boolean;
  /** Forwarded to the underlying element (the wrapper owns its own ref). */
  innerRef?: Ref<HTMLDivElement>;
  /** When false, the shell stays mounted but skips the open animation until true. */
  active?: boolean;
  /** Scale origin for the open animation (e.g. top left for row icons, top right for add-task bar). */
  motionTransformOrigin?: CSSProperties["transformOrigin"];
  onExited?: () => void;
};

/**
 * Open/close shell for the date/time context window. Scale & Fade on open,
 * Focus Blur on close (see context-window-open-transition.css).
 */
export function TaskDatePickerMenuTransition({
  open,
  innerRef,
  active = true,
  motionTransformOrigin = "top left",
  onExited,
  className,
  style,
  children,
  ...rest
}: TaskDatePickerMenuTransitionProps) {
  const localRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(open);
  const [motionState, setMotionState] = useState<"open" | "closed">("open");
  const onExitedRef = useRef(onExited);

  useImperativeHandle(innerRef, () => localRef.current as HTMLDivElement, []);
  onExitedRef.current = onExited;

  useLayoutEffect(() => {
    if (open) {
      setMounted(true);
      if (active) {
        setMotionState("open");
      }
      return;
    }

    setMotionState((current) => (current === "open" ? "closed" : current));
  }, [open, active]);

  useLayoutEffect(() => {
    if (!open || !active || !mounted) return;
    setMotionState("open");
  }, [active, mounted, open]);

  if (!mounted) return null;

  const dataState =
    motionState === "closed" ? "closed" : active && open ? "open" : undefined;

  const awaitingPosition = open && !active && motionState !== "closed";

  return (
    <div
      {...rest}
      ref={localRef}
      data-state={dataState}
      className={["cw cw-date-time", className].filter(Boolean).join(" ")}
      style={
        {
          "--cw-open-ms": TASK_DATE_PICKER_CONTEXT_WINDOW_MOTION.openMs,
          "--cw-close-ms": TASK_DATE_PICKER_CONTEXT_WINDOW_MOTION.closeMs,
          "--cw-transform-origin": motionTransformOrigin,
          visibility: awaitingPosition
            ? "hidden"
            : (style?.visibility ?? "visible"),
          ...style,
        } as CSSProperties
      }
      onAnimationEnd={(event) => {
        if (event.target !== event.currentTarget) return;
        if (motionState !== "closed") return;
        setMounted(false);
        onExitedRef.current?.();
      }}
    >
      {children}
    </div>
  );
}