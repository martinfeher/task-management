"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LuCheck, LuRotateCcw, LuScanText, LuX } from "react-icons/lu";
import { getImageExtractTextInsertionLineRect } from "./detail-lines";

const POPUP_Z_CLASS = "z-[10075]";
const VIEWPORT_MARGIN_PX = 8;
/** Side and edge bars that frame the extract review popup for clearer separation. */
const EXTRACT_MODAL_CHROME_COLOR = "#f0f0f4";
const EXTRACT_MODAL_CHROME_BAR_PX = 8;
const EXTRACT_MODAL_TOP_CHROME_BAR_PX = 0;
const EXTRACT_MODAL_WIDTH_EXTRA_PX = 18;
const EXTRACT_MODAL_GAP_FROM_IMAGE_PX = 10;
const EXTRACT_MODAL_SHIFT_LEFT_PX = 19;
const EXTRACT_MODAL_BOX_SHADOW =
  "0 7px 30px -8px rgba(15, 23, 42, 0.28), 0 2px 8px rgba(15, 23, 42, 0.07)";
const EXTRACT_MODAL_ARROW_SIZE_PX = 9;
/** Modal pointer aimed at the insertion row below the image. */
const EXTRACT_MODAL_INSERTION_ARROW_COLOR = "#676788";
const EXTRACT_MODAL_CLOSE_INSET_PX = 4;
const EXTRACT_MODAL_HEADER_PY_PX = 6;
const EXTRACT_MODAL_FOOTER_PY_PX = 5.5;
const EXTRACT_MODAL_TEXTAREA_RADIUS_PX = 14;
const EXTRACT_MODAL_TEXTAREA_MIN_PX = 110;
const EXTRACT_MODAL_TEXTAREA_MAX_PX = 600;
/** Header, footer, padding, and bottom chrome (excluding textarea). */
const EXTRACT_MODAL_SHELL_OVERHEAD_PX = 108;
const EXTRACT_MODAL_DEFAULT_HEIGHT_PX =
  EXTRACT_MODAL_SHELL_OVERHEAD_PX + EXTRACT_MODAL_TEXTAREA_MIN_PX;

function measureExtractTextareaHeight(textarea: HTMLTextAreaElement) {
  textarea.style.minHeight = "0";
  textarea.style.height = "0";
  const contentHeight = textarea.scrollHeight;
  textarea.style.minHeight = "";
  const nextHeight = Math.min(
    EXTRACT_MODAL_TEXTAREA_MAX_PX,
    Math.max(EXTRACT_MODAL_TEXTAREA_MIN_PX, contentHeight),
  );
  textarea.style.height = `${nextHeight}px`;
  return nextHeight;
}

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

function scrollEditorForExtractPopup(anchor: HTMLElement, popupHeight: number) {
  const editor = anchor.closest(".task-details-editor");
  if (!(editor instanceof HTMLElement)) return;

  const container = getTaskDetailsEditorScrollContainer(editor);
  const margin = VIEWPORT_MARGIN_PX;
  const lineRect = getImageExtractTextInsertionLineRect(anchor);
  const lineCenterY = lineRect.top + lineRect.height / 2;
  const popupTop = lineCenterY - popupHeight / 2;
  const popupBottom = popupTop + popupHeight;

  const requiredViewportBottom = popupBottom + margin;
  const viewportLimit = window.innerHeight - margin;

  if (requiredViewportBottom <= viewportLimit && popupTop >= margin) return;

  let scrollDelta = 0;
  if (requiredViewportBottom > viewportLimit) {
    scrollDelta = requiredViewportBottom - viewportLimit;
  }
  if (popupTop < margin) {
    scrollDelta = Math.min(scrollDelta, popupTop - margin);
  }
  if (scrollDelta === 0) return;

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

function usePopupGeometry(anchor: HTMLElement | null, popupHeight: number) {
  const [geometry, setGeometry] = useState<{
    left: number;
    top: number;
    width: number;
    arrowTopPx: number;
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

    scrollEditorForExtractPopup(anchor, popupHeight);

    const imageRect = anchor.getBoundingClientRect();
    const lineRect = getImageExtractTextInsertionLineRect(anchor);
    const lineCenterY = lineRect.top + lineRect.height / 2;
    const margin = VIEWPORT_MARGIN_PX;
    const width = Math.min(
      imageRect.width + EXTRACT_MODAL_WIDTH_EXTRA_PX,
      window.innerWidth - margin * 2,
    );

    let left =
      imageRect.right +
      EXTRACT_MODAL_GAP_FROM_IMAGE_PX +
      EXTRACT_MODAL_ARROW_SIZE_PX -
      EXTRACT_MODAL_SHIFT_LEFT_PX;
    left = Math.min(
      Math.max(margin, left),
      window.innerWidth - width - margin,
    );

    const clampedPopupHeight = Math.min(
      popupHeight,
      window.innerHeight - margin * 2,
    );
    let top = lineCenterY - clampedPopupHeight / 2;
    top = Math.max(
      margin,
      Math.min(top, window.innerHeight - margin - clampedPopupHeight),
    );

    const arrowTopPx = Math.min(
      Math.max(
        EXTRACT_MODAL_CLOSE_INSET_PX + 20,
        lineCenterY - top - EXTRACT_MODAL_ARROW_SIZE_PX,
      ),
      clampedPopupHeight -
        EXTRACT_MODAL_ARROW_SIZE_PX * 2 -
        EXTRACT_MODAL_CHROME_BAR_PX,
    );

    setGeometry({ left, top, width, arrowTopPx });
  }, [anchor, popupHeight]);

  useLayoutEffect(() => {
    if (anchor) {
      scrollEditorForExtractPopup(anchor, popupHeight);
    }
    measure();
    const frame = requestAnimationFrame(() => {
      if (anchor) {
        scrollEditorForExtractPopup(anchor, popupHeight);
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
  }, [anchor, measure, popupHeight]);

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
  const dialogRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(initialText);
  const [textareaHeight, setTextareaHeight] = useState(EXTRACT_MODAL_TEXTAREA_MIN_PX);
  const [popupHeight, setPopupHeight] = useState(EXTRACT_MODAL_DEFAULT_HEIGHT_PX);
  const geometry = usePopupGeometry(anchor, popupHeight);

  const syncTextareaHeight = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    setTextareaHeight(measureExtractTextareaHeight(textarea));
  }, []);

  useEffect(() => {
    setText(initialText);
  }, [initialText]);

  useLayoutEffect(() => {
    syncTextareaHeight();
  }, [text, initialText, geometry?.width, syncTextareaHeight]);

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const observer = new ResizeObserver(() => {
      syncTextareaHeight();
    });
    observer.observe(textarea);
    return () => observer.disconnect();
  }, [syncTextareaHeight]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const updatePopupHeight = () => {
      setPopupHeight(dialog.getBoundingClientRect().height);
    };

    updatePopupHeight();
    const observer = new ResizeObserver(updatePopupHeight);
    observer.observe(dialog);
    return () => observer.disconnect();
  }, [textareaHeight]);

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

  const arrowStyle = {
    top: geometry.arrowTopPx,
    borderWidth: `${EXTRACT_MODAL_ARROW_SIZE_PX}px ${EXTRACT_MODAL_ARROW_SIZE_PX}px ${EXTRACT_MODAL_ARROW_SIZE_PX}px 0`,
    borderColor: `transparent ${EXTRACT_MODAL_INSERTION_ARROW_COLOR} transparent transparent`,
    filter: "drop-shadow(-2px 0 2px rgba(15, 23, 42, 0.06))",
  } as const;

  return createPortal(
    <div
      role="dialog"
      aria-label="Extracted text"
      aria-modal="false"
      className={`${POPUP_Z_CLASS} fixed overflow-visible`}
      style={{
        left: geometry.left,
        top: geometry.top,
        width: geometry.width,
      }}
      onMouseDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -left-[9px] size-0 border-solid"
        style={arrowStyle}
      />

      <button
        type="button"
        aria-label="Close"
        disabled={isInserting}
        onClick={onCancel}
        className="absolute z-20 flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-white/70 hover:text-zinc-600 disabled:opacity-50 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-200"
        style={{
          top: EXTRACT_MODAL_CLOSE_INSET_PX,
          right: EXTRACT_MODAL_CLOSE_INSET_PX,
        }}
      >
        <LuX className="size-3.5" aria-hidden="true" />
      </button>

      <div
        ref={dialogRef}
        className="task-detail-image-extract-review-shell flex w-full flex-col overflow-hidden border border-zinc-200/90 dark:border-zinc-700/90"
        style={{
          backgroundColor: EXTRACT_MODAL_CHROME_COLOR,
          boxShadow: EXTRACT_MODAL_BOX_SHADOW,
        }}
      >
        <div
          aria-hidden
          style={{ ...chromeBarStyle, height: EXTRACT_MODAL_TOP_CHROME_BAR_PX }}
        />

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div
            aria-hidden
            style={{ ...chromeBarStyle, width: EXTRACT_MODAL_CHROME_BAR_PX }}
          />

          <div
            className="flex min-w-0 flex-1 flex-col overflow-hidden"
            style={{ backgroundColor: EXTRACT_MODAL_CHROME_COLOR }}
          >
          <div
            className="flex shrink-0 items-center border-b border-zinc-200/80 pr-12 pl-4 dark:border-zinc-700/80"
            style={{
              backgroundColor: EXTRACT_MODAL_CHROME_COLOR,
              paddingTop: EXTRACT_MODAL_HEADER_PY_PX,
              paddingBottom: EXTRACT_MODAL_HEADER_PY_PX,
            }}
          >
            <p className="flex min-h-7 items-center text-[12px] font-medium leading-none text-zinc-500 dark:text-zinc-400">
              Extracted text — edit before inserting below the image
            </p>
          </div>

          <div
            className="flex flex-col px-2 pb-2 pt-1.5"
            style={{ backgroundColor: EXTRACT_MODAL_CHROME_COLOR }}
          >
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(event) => setText(event.target.value)}
              disabled={isInserting}
              spellCheck={false}
              className="scrollbar-thin resize-none overflow-y-auto border-0 bg-white px-4 py-3 text-[13px] leading-relaxed text-zinc-800 outline-none dark:bg-zinc-900 dark:text-zinc-100"
              style={{
                borderRadius: EXTRACT_MODAL_TEXTAREA_RADIUS_PX,
                minHeight: EXTRACT_MODAL_TEXTAREA_MIN_PX,
                maxHeight: EXTRACT_MODAL_TEXTAREA_MAX_PX,
                height: textareaHeight,
              }}
            />
          </div>

          <div
            className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 border-t border-zinc-200/80 px-3 pb-0! dark:border-zinc-700/80"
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
      </div>
    </div>,
    document.body,
  );
}