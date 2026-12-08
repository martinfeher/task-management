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
const RECURRENCE_SCOPE_POPOVER_BACKDROP_Z_CLASS = "z-[10120]";
const RECURRENCE_SCOPE_POPOVER_MENU_Z_CLASS = "z-[10121]";
const RECURRENCE_SCOPE_POPOVER_WIDTH_PX = 228;
const RECURRENCE_SCOPE_POPOVER_ESTIMATED_WIDTH_PX =
  RECURRENCE_SCOPE_POPOVER_WIDTH_PX;
const RECURRENCE_SCOPE_POPOVER_MENU_ITEM_CLASS =
  "flex w-full cursor-pointer rounded-[10px] px-2.5 py-2 text-left text-[13px] text-[#333] transition-colors hover:bg-[#E3E3EC] dark:text-zinc-100 dark:hover:bg-[#8989af]";
const RECURRENCE_SCOPE_POPOVER_ESTIMATED_HEIGHT_PX = 120;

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
  occurrenceDateKey?: string | null;
  positionMode?: "viewport" | "calendar";
  preferSide?: "left" | "right";
  title: string;
  primaryLabel: string;
  secondaryLabel: string;
  onPrimary: () => void;
  onSecondary: () => void;
  onDismiss: () => void;
  /** Dev lab: anchor menu beside a `relative` parent instead of portaling to the viewport. */
  presentation?: "portal" | "inline";
};

export function CalendarRecurrenceScopePopover({
  open,
  anchorRef,
  anchorRect = null,
  taskId = null,
  occurrenceDateKey = null,
  positionMode = "viewport",
  preferSide,
  title,
  primaryLabel,
  secondaryLabel,
  onPrimary,
  onSecondary,
  onDismiss,
  presentation = "portal",
}: CalendarRecurrenceScopePopoverProps) {
  const isPortalPresentation = presentation === "portal";
  const menuRef = useRef<HTMLDivElement>(null);
  const openedAtMsRef = useRef(0);
  const [mounted, setMounted] = useState(false);
  const [position, setPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const positionLayoutRef = useRef({
    anchorRect,
    anchorRef,
    taskId,
    occurrenceDateKey,
    positionMode,
    preferSide,
  });

  positionLayoutRef.current = {
    anchorRect,
    anchorRef,
    taskId,
    occurrenceDateKey,
    positionMode,
    preferSide,
  };

  const positionLayoutKey = [
    taskId ?? "",
    occurrenceDateKey ?? "",
    positionMode,
    preferSide ?? "",
    anchorRect?.top ?? "",
    anchorRect?.left ?? "",
    anchorRect?.width ?? "",
    anchorRect?.height ?? "",
  ].join("|");

  useEffect(() => {
    setMounted(true);
  }, []);

  useLayoutEffect(() => {
    if (!isPortalPresentation || !open || !mounted) {
      setPosition(null);
      return;
    }

    openedAtMsRef.current = Date.now();

    let frameId = 0;
    let cancelled = false;

    function resolveAnchorRect(): CalendarTaskModalAnchorRect | null {
      const {
        anchorRect: anchorRectValue,
        anchorRef: anchorRefValue,
        taskId: taskIdValue,
        occurrenceDateKey: occurrenceDateKeyValue,
        positionMode: positionModeValue,
      } = positionLayoutRef.current;

      if (positionModeValue === "calendar" && taskIdValue) {
        const liveTarget = findCalendarTaskCloseTarget(
          taskIdValue,
          occurrenceDateKeyValue,
        );
        if (liveTarget?.rect) {
          return liveTarget.rect;
        }
      }

      const anchorElement = anchorRefValue?.current;
      if (anchorElement) {
        const anchorElementRect = anchorElement.getBoundingClientRect();
        if (anchorElementRect.width > 0 && anchorElementRect.height > 0) {
          return {
            top: anchorElementRect.top,
            left: anchorElementRect.left,
            right: anchorElementRect.right,
            bottom: anchorElementRect.bottom,
            width: anchorElementRect.width,
            height: anchorElementRect.height,
          };
        }
      }

      if (
        anchorRectValue &&
        anchorRectValue.width > 0 &&
        anchorRectValue.height > 0
      ) {
        return anchorRectValue;
      }

      return null;
    }

    function placeMenu(
      anchor: CalendarTaskModalAnchorRect,
      menuWidth: number,
      menuHeight: number,
    ) {
      const { positionMode: positionModeValue, preferSide: preferSideValue } =
        positionLayoutRef.current;

      const side =
        preferSideValue ??
        (anchor.left + anchor.width / 2 < window.innerWidth / 2
          ? "right"
          : "left");

      return positionModeValue === "calendar"
        ? computeCalendarRecurrenceScopePopoverPosition(
            anchor,
            menuWidth,
            menuHeight,
            resolveCalendarGridContentBounds(),
          )
        : computeSidePopoverPosition(
            DOMRect.fromRect(anchor),
            menuWidth,
            menuHeight,
            side,
          );
    }

    function updatePosition() {
      if (cancelled) return;

      const anchor = resolveAnchorRect();
      if (!anchor) {
        frameId = window.requestAnimationFrame(updatePosition);
        return;
      }

      const menu = menuRef.current;
      const menuRect = menu?.getBoundingClientRect();
      const menuWidth = menuRect?.width
        ? menuRect.width
        : RECURRENCE_SCOPE_POPOVER_ESTIMATED_WIDTH_PX;
      const menuHeight = menuRect?.height
        ? menuRect.height
        : RECURRENCE_SCOPE_POPOVER_ESTIMATED_HEIGHT_PX;

      const next = placeMenu(anchor, menuWidth, menuHeight);
      setPosition((current) =>
        current?.top === next.top && current.left === next.left
          ? current
          : next,
      );

      if (!menu || !menuRect?.width) {
        frameId = window.requestAnimationFrame(updatePosition);
      }
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [isPortalPresentation, mounted, open, positionLayoutKey]);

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

  const menuSurfaceClassName = `w-[min(278px,calc(100vw-24px))] rounded-[18px] p-2 shadow-[0_7px_30px_-8px_rgba(15,23,42,0.28),0_2px_8px_rgba(15,23,42,0.07)] ${TASK_MODAL_CONTEXT_SURFACE_CLASS}`;

  const menuBody = (
    <>
      <p className="px-2 pb-1 pt-0.5 text-[11px] font-medium text-[#a3a3b1]">
        {title}
      </p>
      <button
        type="button"
        role="menuitem"
        className={RECURRENCE_SCOPE_POPOVER_MENU_ITEM_CLASS}
        onClick={() => {
          onPrimary();
        }}
      >
        {primaryLabel}
      </button>
      <button
        type="button"
        role="menuitem"
        className={`mt-0.5 ${RECURRENCE_SCOPE_POPOVER_MENU_ITEM_CLASS}`}
        onClick={() => {
          onSecondary();
        }}
      >
        {secondaryLabel}
      </button>
    </>
  );

  if (!isPortalPresentation) {
    if (!open) return null;

    const inlineStyle: CSSProperties =
      preferSide === "left"
        ? {
            right: "calc(100% + 8px)",
            top: "50%",
            transform: "translateY(-50%)",
          }
        : {
            left: "calc(100% + 8px)",
            top: "50%",
            transform: "translateY(-50%)",
          };

    return (
      <div
        role="menu"
        aria-label={title}
        className={`absolute z-20 ${menuSurfaceClassName}`}
        style={inlineStyle}
      >
        {menuBody}
      </div>
    );
  }

  if (!open || !mounted) return null;

  const style: CSSProperties = position
    ? { top: position.top, left: position.left }
    : { top: -9999, left: -9999 };

  function handleBackdropDismiss() {
    if (Date.now() - openedAtMsRef.current < 450) {
      return;
    }
    onDismiss();
  }

  return createPortal(
    <>
      <button
        type="button"
        aria-label="Dismiss"
        className={`fixed inset-0 ${RECURRENCE_SCOPE_POPOVER_BACKDROP_Z_CLASS} cursor-default bg-transparent`}
        onPointerDown={(event) => {
          event.preventDefault();
          handleBackdropDismiss();
        }}
      />
      <div
        ref={menuRef}
        role="menu"
        aria-label={title}
        className={`fixed! ${menuSurfaceClassName} ${RECURRENCE_SCOPE_POPOVER_MENU_Z_CLASS}`}
        style={style}
      >
        {menuBody}
      </div>
    </>,
    document.body,
  );
}