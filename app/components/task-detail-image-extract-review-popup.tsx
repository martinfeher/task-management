"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LuCheck, LuRotateCcw, LuScanText, LuX } from "react-icons/lu";

const POPUP_Z_CLASS = "z-[10075]";
const VIEWPORT_MARGIN_PX = 8;
/** Side and edge bars that frame the extract review popup for clearer separation. */
const EXTRACT_MODAL_CHROME_COLOR = "#f0f0f4";
const EXTRACT_MODAL_CHROME_BAR_PX = 8;
const EXTRACT_MODAL_HEADER_PY_PX = 6;
const EXTRACT_MODAL_FOOTER_PY_PX = 5.5;
const EXTRACT_MODAL_TEXTAREA_RADIUS_PX = 14;
/** Target height for header + textarea + action row when avoiding viewport clipping. */
const POPUP_PREFERRED_HEIGHT_PX = 320;
const POPUP_MIN_COMFORTABLE_HEIGHT_PX = 240;

function getTaskDetailsEditorScrollContainer(editor: HTMLElement): HTMLElement {
  if (editor.scrollHeight > editor.clientHeight + 1) {
    return editor;
  }

  let node: HTMLElement | null = editor.parentElement;
  while (node) {
    if (node.scrollHeight > node.clientHeight + 1) {
      const overflowY = window.getComputedStyle(node).overflowY;
      if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") {
        return node;
      }
    }
    if (node.hasAttribute("data-task-details-panel")) {
      break;
    }
    node = node.parentElement;
  }

  return editor;
}

function scrollEditorForExtractPopup(anchor: HTMLElement) {
  const editor = anchor.closest(".task-details-editor");
  if (!(editor instanceof HTMLElement)) return;

  const container = getTaskDetailsEditorScrollContainer(editor);
  const margin = VIEWPORT_MARGIN_PX;
  const rect = anchor.getBoundingClientRect();

  const preferredPopupHeight = Math.min(
    window.innerHeight * 0.8,
    POPUP_PREFERRED_HEIGHT_PX,
  );
  const requiredViewportBottom = rect.bottom + margin + preferredPopupHeight;
  const viewportLimit = window.innerHeight - margin;

  if (requiredViewportBottom <= viewportLimit) return;

  const scrollDelta = requiredViewportBottom - viewportLimit;
  if (container.scrollHeight <= container.clientHeight + 1) return;

  const maxScroll = container.scrollHeight - container.clientHeight;
  container.scrollTop = Math.min(
    maxScroll,
    Math.max(0, container.scrollTop + scrollDelta),
  );
}

type TaskDetailImageExtractReviewPopupProps = {
  anchor: HTMLElement;
  initialText: string;
  onInsert: (text: string) => void | Promise<void>;
  onCancel: () => void;
  onExtractAgain: () => void;
  isInserting?: boolean;
};

function usePopupGeometry(anchor: HTMLElement | null) {
  const [geometry, setGeometry] = useState<{
    left: number;
    top: number;
    width: number;
    maxHeight: number;
  } | null>(null);

  const measure = useCallback(() => {
    if (!anchor) {
      setGeometry(null);
      return;
    }
    if (!anchor.isConnected) {
      setGeometry(null);
      return;
    }

    scrollEditorForExtractPopup(anchor);

    const rect = anchor.getBoundingClientRect();
    const margin = VIEWPORT_MARGIN_PX;
    const width = Math.min(rect.width, window.innerWidth - margin * 2);
    const left = Math.min(
      Math.max(margin, rect.left),
      window.innerWidth - width - margin,
    );

    const maxPopupHeight = window.innerHeight * 0.8;
    const spaceBelow = window.innerHeight - margin - (rect.bottom + margin);
    const spaceAbove = rect.top - margin;

    let top = rect.bottom + margin;
    let maxHeight = Math.max(120, Math.min(maxPopupHeight, spaceBelow));

    if (
      maxHeight < POPUP_MIN_COMFORTABLE_HEIGHT_PX ||
      top + maxHeight > window.innerHeight - margin
    ) {
      const aboveHeight = Math.min(
        maxPopupHeight,
        Math.max(POPUP_MIN_COMFORTABLE_HEIGHT_PX, spaceAbove - margin),
      );
      if (aboveHeight > maxHeight || spaceBelow < POPUP_MIN_COMFORTABLE_HEIGHT_PX) {
        maxHeight = aboveHeight;
        top = Math.max(margin, rect.top - margin - maxHeight);
      } else {
        maxHeight = Math.max(
          120,
          Math.min(maxPopupHeight, window.innerHeight - margin - top),
        );
      }
    }

    setGeometry({ left, top, width, maxHeight });
  }, [anchor]);

  useLayoutEffect(() => {
    if (anchor) {
      scrollEditorForExtractPopup(anchor);
    }
    measure();
    const frame = requestAnimationFrame(() => {
      if (anchor) {
        scrollEditorForExtractPopup(anchor);
      }
      measure();
    });

    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [anchor, measure]);

  return geometry;
}

export function TaskDetailImageExtractReviewPopup({
  anchor,
  initialText,
  onInsert,
  onCancel,
  onExtractAgain,
  isInserting = false,
}: TaskDetailImageExtractReviewPopupProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(initialText);
  const geometry = usePopupGeometry(anchor);

  useEffect(() => {
    setText(initialText);
  }, [initialText]);

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.focus();
    textarea.select();
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (!isInserting) onCancel();
      }
    }
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [isInserting, onCancel]);

  if (!geometry || typeof document === "undefined") return null;

  const canInsert = text.trim().length > 0 && !isInserting;

  const chromeBarStyle = {
    backgroundColor: EXTRACT_MODAL_CHROME_COLOR,
    flexShrink: 0,
  } as const;

  return createPortal(
    <div
      role="dialog"
      aria-label="Extracted text"
      aria-modal="false"
      className={`${POPUP_Z_CLASS} fixed flex flex-col overflow-hidden rounded-[22px] border border-zinc-200/90 shadow-[0_20px_50px_rgba(15,23,42,0.16)] dark:border-zinc-700/90`}
      style={{
        left: geometry.left,
        top: geometry.top,
        width: geometry.width,
        height: geometry.maxHeight,
        maxHeight: geometry.maxHeight,
        backgroundColor: EXTRACT_MODAL_CHROME_COLOR,
      }}
      onMouseDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <div
        aria-hidden
        style={{ ...chromeBarStyle, height: EXTRACT_MODAL_CHROME_BAR_PX }}
      />

      <div className="flex min-h-0 flex-1">
        <div
          aria-hidden
          style={{ ...chromeBarStyle, width: EXTRACT_MODAL_CHROME_BAR_PX }}
        />

        <div
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
          style={{ backgroundColor: EXTRACT_MODAL_CHROME_COLOR }}
        >
          <div
            className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-200/80 px-4 dark:border-zinc-700/80"
            style={{
              backgroundColor: EXTRACT_MODAL_CHROME_COLOR,
              paddingTop: EXTRACT_MODAL_HEADER_PY_PX,
              paddingBottom: EXTRACT_MODAL_HEADER_PY_PX,
            }}
          >
            <p className="flex min-h-7 items-center text-[12px] font-medium leading-none text-zinc-500 dark:text-zinc-400">
              Extracted text — edit before inserting below the image
            </p>
            <button
              type="button"
              aria-label="Close"
              disabled={isInserting}
              onClick={onCancel}
              className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-white/70 hover:text-zinc-600 disabled:opacity-50 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-200"
            >
              <LuX className="size-3.5" aria-hidden="true" />
            </button>
          </div>

          <div
            className="flex min-h-0 flex-1 flex-col px-2 pb-2 pt-1.5"
            style={{ backgroundColor: EXTRACT_MODAL_CHROME_COLOR }}
          >
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(event) => setText(event.target.value)}
              disabled={isInserting}
              spellCheck={false}
              className="min-h-0 flex-1 resize-none border-0 bg-white px-4 py-3 text-[13px] leading-relaxed text-zinc-800 outline-none dark:bg-zinc-900 dark:text-zinc-100"
              style={{ borderRadius: EXTRACT_MODAL_TEXTAREA_RADIUS_PX }}
            />
          </div>

          <div
            className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 border-t border-zinc-200/80 px-3 dark:border-zinc-700/80"
            style={{
              backgroundColor: EXTRACT_MODAL_CHROME_COLOR,
              paddingTop: EXTRACT_MODAL_FOOTER_PY_PX,
              paddingBottom: EXTRACT_MODAL_FOOTER_PY_PX,
            }}
          >
            <button
              type="button"
              disabled={isInserting}
              onClick={() => setText("")}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-[#f6f6fa] px-2.5 text-[10.5px] font-medium leading-none text-zinc-500 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <LuRotateCcw className="size-3 shrink-0" aria-hidden="true" />
              Clear
            </button>
            <button
              type="button"
              disabled={isInserting}
              onClick={onExtractAgain}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-[#f3f3f7] px-2.5 text-[10.5px] font-medium leading-none text-zinc-600 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <LuScanText className="size-3 shrink-0" aria-hidden="true" />
              Extract again
            </button>
            <button
              type="button"
              disabled={isInserting}
              onClick={onCancel}
              className="inline-flex h-7 cursor-pointer items-center rounded-full border border-zinc-200 bg-white px-3 text-[11px] font-medium leading-none text-zinc-600 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canInsert}
              onClick={() => void onInsert(text.trim())}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-zinc-800 px-3 text-[11px] font-medium leading-none text-white transition-colors hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              <LuCheck className="size-3 shrink-0" aria-hidden="true" />
              {isInserting ? "Inserting…" : "Insert text"}
            </button>
          </div>
        </div>

        <div
          aria-hidden
          style={{ ...chromeBarStyle, width: EXTRACT_MODAL_CHROME_BAR_PX }}
        />
      </div>

      <div
        aria-hidden
        style={{ ...chromeBarStyle, height: EXTRACT_MODAL_CHROME_BAR_PX }}
      />
    </div>,
    document.body,
  );
}