"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

type ConfirmModalProps = {
  open: boolean;
  title: string;
  /** Renders to the right of the title (e.g. a small preview). */
  titleAccessory?: ReactNode;
  message: string;
  confirmLabel?: string;
  showConfirm?: boolean;
  overlayClassName?: string;
  panelClassName?: string;
  cancelButtonClassName?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmModal({
  open,
  title,
  titleAccessory,
  message,
  confirmLabel = "Remove",
  showConfirm = true,
  overlayClassName = "z-50",
  panelClassName = "rounded-lg",
  cancelButtonClassName = "",
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!open) return;

    const previousCursor = document.body.style.cursor;
    document.body.style.cursor = "";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.cursor = previousCursor;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onCancel]);

  if (!open) return null;

  return createPortal(
    <div
      className={`fixed inset-0 flex cursor-default items-center justify-center bg-black/40 p-4 ${overlayClassName}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        className={`w-full max-w-sm bg-white px-5 pt-4.5 pb-3.5 shadow-xl dark:bg-zinc-900 [&_button]:cursor-pointer ${panelClassName}`}
      >
        <div className="flex items-center gap-2.5">
          <h2
            id="confirm-modal-title"
            className="min-w-0 text-lg font-semibold text-zinc-900 dark:text-zinc-50"
          >
            {title}
          </h2>
          {titleAccessory ? (
            <span className="flex shrink-0 items-center">{titleAccessory}</span>
          ) : null}
        </div>
        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">{message}</p>
        <div className="mt-4.5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className={`h-[35px] rounded-[7px] px-4 text-sm text-zinc-700 transition-colors hover:bg-[#f2f2f5] dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer! ${cancelButtonClassName}`}
          >
            Cancel
          </button>
          {showConfirm ? (
            <button
              type="button"
              onClick={onConfirm}
              className="h-[35px] rounded-[7px] bg-red-600 px-4 text-sm font-medium text-white transition-colors hover:bg-red-700 cursor-pointer!"
            >
              {confirmLabel}
            </button>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
