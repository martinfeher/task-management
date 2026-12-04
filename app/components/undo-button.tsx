"use client";

import { BiRevision } from "react-icons/bi";
import { LuUndo2 } from "react-icons/lu";
import {
  COMPLETION_UNDO_BELOW_CONFIRM_GAP_PX,
  type UndoAnchorRect,
} from "@/lib/toggle-task-options";

/** Keep in sync with `w-[244px]` on the main list sidebar. */
const SIDEBAR_PANEL_WIDTH_PX = 244;
const UNDO_AFTER_SIDEBAR_GAP_PX = 8;
const UNDO_EXTRA_OFFSET_PX = 48;

type UndoButtonProps = {
  visible: boolean;
  message?: string;
  ariaLabel?: string;
  onUndo: () => void;
  anchor?: UndoAnchorRect | null;
  anchorOffsetPx?: number;
  /** Match calendar task repeat icon (complete / archive undo toasts). */
  icon?: "undo" | "revision";
};

export function UndoButton({
  visible,
  message = "Task completed",
  ariaLabel,
  onUndo,
  anchor = null,
  anchorOffsetPx = COMPLETION_UNDO_BELOW_CONFIRM_GAP_PX,
  icon = "undo",
}: UndoButtonProps) {
  if (!visible) return null;

  const anchored = Boolean(anchor);
  const anchoredStyle: React.CSSProperties | undefined = anchor
  ? {
        top: anchor.bottom + anchorOffsetPx,
        left: anchor.left + anchor.width / 2,
        transform: "translateX(-50%)",
      }
    : undefined;

  return (
    <button
      type="button"
      onClick={onUndo}
      aria-label={ariaLabel ?? `Undo ${message.toLowerCase()}`}
      className={`fixed z-[10060] flex max-w-[min(calc(100vw-1rem),360px)] cursor-pointer items-center gap-2.5 rounded-full bg-[#393945]/60 pl-[12px] pr-[11.5px] py-[7px] text-[11px] font-medium text-white shadow-[0_7px_17px_rgba(0,0,0,0.25)] ring-1 ring-zinc-700/60 backdrop-blur-[4px] transition-[background-color] hover:bg-[#444456]/70 dark:text-zinc-50 dark:ring-zinc-500 ${
        anchored
          ? ""
          : "bottom-3.5 left-2 lg:left-[var(--undo-after-sidebar-left)]"
      }`}
      style={
        anchored
          ? anchoredStyle
          : ({
              "--undo-after-sidebar-left": `${SIDEBAR_PANEL_WIDTH_PX + UNDO_AFTER_SIDEBAR_GAP_PX + UNDO_EXTRA_OFFSET_PX}px`,
            } as React.CSSProperties)
      }
    >
      <span className="min-w-0 flex-1 truncate text-left">{message}</span>
      {icon === "revision" ? (
        <BiRevision
          className="size-[17.5px] pb-[2px] shrink-0 text-[#b3b3c5]"
          aria-hidden
        />
      ) : (
        <LuUndo2
          className="size-[17.5px] shrink-0 text-zinc-300"
          aria-hidden
        />
      )}
    </button>
  );
}
