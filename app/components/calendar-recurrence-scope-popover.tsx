"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { TASK_MODAL_CONTEXT_SURFACE_CLASS } from "@/lib/task-modal-context-surface";
import {
  computeCalendarRecurrenceScopePopoverPosition,
  findCalendarTaskCloseTarget,
  resolveCalendarGridContentBounds,
  type CalendarTaskModalAnchorRect,
} from "@/lib/calendar-task-modal-position";

const RECURRENCE_SCOPE_POPOVER_GAP_PX = 8;
const RECURRENCE_SCOPE_POPOVER_VIEWPORT_PADDING_PX = 12;
const RECURRENCE_SCOPE_POPOVER_Z_CLASS = "z-[10120]";

function computeSidePopoverPosition(
  anchorRect: DOMRect,
  menuWidth: number,
  menuHeight: number,
  preferSide: "left" | "right",
) {
  const padding = RECURRENCE_SCOPE_POPOVER_VIEWPORT_PADDING_PX;
  const gap = RECURRENCE_SCOPE_POPOVER_GAP_PX;
  const viewportCenterX = window.innerWidth / 2;
  const side =
    preferSide ??
    (anchorRect.left + anchorRect.width / 2 < viewportCenterX ? "right" : "left");

  let left =
    side === "right"
      ? anchorRect.right + gap
      : anchorRect.left - gap - menuWidth;

  left = Math.max(
    padding,
    Math.min(left, window.innerWidth - menuWidth - padding),
  );

  let top = anchorRect.top + anchorRect.height / 2 - menuHeight / 2;
  top = Math.max(
    padding,
    Math.min(top, window.innerHeight - menuHeight - padding),
  );

  return { left, top };
}

type CalendarRecurrenceScopePopoverProps = {
  open: boolean;
  anchorRef?: RefObject<HTMLElement | null>;
  anchorRect?: Pick<DOMRect, "top" | "left" | "right" | "bottom" | "width" | "height"> | null;
  /** When set, keeps the popover beside the task in the calendar grid. */
  taskId?: string | null;
  positionMode?: "viewport" | "calendar";
  preferSide?: "left" | "right";
  title: string;
  primaryLabel: string;
  secondaryLabel: string;
  onPrimary: () => void;
  onSecondary: () => void;
  onDismiss: () => void;
};

export function CalendarRecurrenceScopePopover({
  open,
  anchorRef,
  anchorRect = null,
  taskId = null,
  positionMode = "viewport",
  preferSide,
  title,
  primaryLabel,
  secondaryLabel,
  onPrimary,
  onSecondary,
  onDismiss,
}: CalendarRecurrenceScopePopoverProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [position, setPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }

    let frameId = 0;

    function resolveAnchorRect(): CalendarTaskModalAnchorRect | null {
      if (positionMode === "calendar" && taskId) {
        const liveTarget = findCalendarTaskCloseTarget(taskId);
        if (liveTarget?.rect) {
          return liveTarget.rect;
        }
      }

      const anchorElementRect = anchorRef?.current?.getBoundingClientRect();
      if (anchorElementRect) {
        return {
          top: anchorElementRect.top,
          left: anchorElementRect.left,
          right: anchorElementRect.right,
          bottom: anchorElementRect.bottom,
          width: anchorElementRect.width,
          height: anchorElementRect.height,
        };
      }

      return anchorRect;
    }

    function updatePosition() {
      const anchor = resolveAnchorRect();
      const menu = menuRef.current;
      if (!anchor || !menu) {
        frameId = window.requestAnimationFrame(updatePosition);
        return;
      }

      const menuRect = menu.getBoundingClientRect();
      const next =
        positionMode === "calendar"
          ? computeCalendarRecurrenceScopePopoverPosition(
              anchor,
              menuRect.width,
              menuRect.height,
              resolveCalendarGridContentBounds(),
            )
          : computeSidePopoverPosition(
              DOMRect.fromRect(anchor),
              menuRect.width,
              menuRect.height,
              preferSide ??
                (anchor.left + anchor.width / 2 < window.innerWidth / 2
                  ? "right"
                  : "left"),
            );
      setPosition((current) =>
        current?.top === next.top && current.left === next.left
          ? current
          : next,
      );
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [anchorRect, open, positionMode, preferSide, anchorRef, taskId]);

  useLayoutEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onDismiss();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onDismiss, open]);

  if (!open || !mounted) return null;

  const style: CSSProperties = position
    ? { top: position.top, left: position.left }
    : { top: -9999, left: -9999 };

  return createPortal(
    <>
      <button
        type="button"
        aria-label="Dismiss"
        className={`fixed inset-0 ${RECURRENCE_SCOPE_POPOVER_Z_CLASS} cursor-default bg-transparent`}
        onClick={onDismiss}
      />
      <div
        ref={menuRef}
        role="menu"
        aria-label={title}
        className={`fixed w-[min(288px,calc(100vw-24px))] rounded-[14px] p-2 shadow-[0_10px_23px_rgba(0,0,0,0.09)] ${TASK_MODAL_CONTEXT_SURFACE_CLASS} ${RECURRENCE_SCOPE_POPOVER_Z_CLASS}`}
        style={style}
      >
        <p className="px-2 pb-1 pt-0.5 text-[11px] font-medium text-[#7e7e85]">
          {title}
        </p>
        <button
          type="button"
          role="menuitem"
          className="flex w-full cursor-pointer rounded-[10px] px-2.5 py-2 text-left text-[13px] text-[#333] transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800"
          onClick={() => {
            onPrimary();
          }}
        >
          {primaryLabel}
        </button>
        <button
          type="button"
          role="menuitem"
          className="mt-0.5 flex w-full cursor-pointer rounded-[10px] px-2.5 py-2 text-left text-[13px] text-[#333] transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800"
          onClick={() => {
            onSecondary();
          }}
        >
          {secondaryLabel}
        </button>
      </div>
    </>,
    document.body,
  );
}