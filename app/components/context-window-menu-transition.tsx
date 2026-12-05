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
import {
  PRODUCTION_CONTEXT_WINDOW_MOTION,
  type ContextWindowMotionTiming,
} from "@/lib/context-window-motion-variants";

export type ContextWindowMenuTransitionProps = ComponentPropsWithoutRef<"div"> & {
  open: boolean;
  innerRef?: Ref<HTMLDivElement>;
  /** When false, the shell stays mounted but skips the open animation until true. */
  active?: boolean;
  motionTransformOrigin?: CSSProperties["transformOrigin"];
  onExited?: () => void;
  motionTiming?: ContextWindowMotionTiming;
};

/**
 * Scale & Fade on open, Focus Blur on close (context-window-open-transition.css).
 */
export function ContextWindowMenuTransition({
  open,
  innerRef,
  active = true,
  motionTransformOrigin = "top left",
  onExited,
  motionTiming = PRODUCTION_CONTEXT_WINDOW_MOTION,
  className,
  style,
  children,
  ...rest
}: ContextWindowMenuTransitionProps) {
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
      className={["cw cw-production", className].filter(Boolean).join(" ")}
      style={
        {
          "--cw-open-ms": motionTiming.openMs,
          "--cw-close-ms": motionTiming.closeMs,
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