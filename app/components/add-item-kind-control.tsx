"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type RefObject,
} from "react";
import { APP_HOVER_TOOLTIP_ABOVE_CENTER } from "@/lib/app-hover-tooltip-classes";
import { createPortal } from "react-dom";
import { LuChevronDown, LuCircle } from "react-icons/lu";
import { PiNoteLight } from "react-icons/pi";

export type AddItemKind = "task" | "note";

const ADD_TASK_KIND_MENU_HOVER_CLOSE_MS = 120;
/** Active task/note icon in the add-item kind menu (#45456 → #454566). */
const ADD_ITEM_KIND_MENU_ACTIVE_ICON_COLOR = "#9898AC";
const ADD_ITEM_KIND_MENU_INACTIVE_ICON_COLOR = "#D3D3DF";

function KindMenuTaskIcon({ active }: { active: boolean }) {
  return (
    <LuCircle
      className="size-3.5 shrink-0"
      style={{
        color: active
          ? ADD_ITEM_KIND_MENU_ACTIVE_ICON_COLOR
          : ADD_ITEM_KIND_MENU_INACTIVE_ICON_COLOR,
      }}
      aria-hidden="true"
    />
  );
}

function KindMenuNoteIcon({ active }: { active: boolean }) {
  return (
    <PiNoteLight
      aria-hidden="true"
      className="task-list-note-icon shrink-0 size-[17px] -ml-[1.5px]"
      style={{
        transform: "scaleX(0.785)",
        color: active
          ? ADD_ITEM_KIND_MENU_ACTIVE_ICON_COLOR
          : ADD_ITEM_KIND_MENU_INACTIVE_ICON_COLOR,
      }}
      strokeWidth={0.2}
    />
  );
}

type AddItemKindWordSwitchProps = {
  kind: AddItemKind;
  onKindChange: (kind: AddItemKind) => void;
  /** Placeholder hint: no underline; task/note at 17% darker than `.add-task-input-hint` (#a1a1aa). */
  hintEmphasis?: boolean;
  onMenuOpenChange?: (open: boolean) => void;
  menuRef?: RefObject<HTMLDivElement | null>;
  /** Called after Task/Note is chosen from the menu (focus the add-task input here). */
  onAfterKindSelect?: () => void;
  /** Add-task text field — used for type-ahead while the kind menu is open. */
  inputRef?: RefObject<HTMLInputElement | null>;
  /** Appends a character when typing starts while the kind menu has focus. */
  onTypeWhileMenuOpen?: (key: string) => void;
};

export function AddItemKindWordSwitch({
  kind,
  onKindChange,
  hintEmphasis = false,
  onMenuOpenChange,
  menuRef: menuContainerRef,
  onAfterKindSelect,
  inputRef,
  onTypeWhileMenuOpen,
}: AddItemKindWordSwitchProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const rootRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuCloseTimerRef = useRef<number | null>(null);

  function clearKindMenuCloseTimer() {
    if (menuCloseTimerRef.current !== null) {
      window.clearTimeout(menuCloseTimerRef.current);
      menuCloseTimerRef.current = null;
    }
  }

  function scheduleKindMenuClose() {
    clearKindMenuCloseTimer();
    menuCloseTimerRef.current = window.setTimeout(() => {
      menuCloseTimerRef.current = null;
      setMenuOpenState(false);
    }, ADD_TASK_KIND_MENU_HOVER_CLOSE_MS);
  }

  function setMenuOpenState(open: boolean) {
    setMenuOpen(open);
    onMenuOpenChange?.(open);
  }

  useEffect(() => {
    if (!menuOpen || !hintEmphasis) return;

    function updateMenuPosition() {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      setMenuPosition({ top: rect.bottom + 6, left: rect.left });
    }

    updateMenuPosition();
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [hintEmphasis, menuOpen]);

  useEffect(() => {
    if (hintEmphasis || !menuOpen) return;

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setMenuOpenState(false);
    }

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [hintEmphasis, menuOpen]);

  useEffect(() => {
    return () => clearKindMenuCloseTimer();
  }, []);

  useEffect(() => {
    if (!menuOpen || !hintEmphasis) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.tagName === "TEXTAREA" ||
          (target.tagName === "INPUT" &&
            target !== inputRef?.current &&
            (target as HTMLInputElement).type !== "hidden"))
      ) {
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        setMenuOpenState(false);
        inputRef?.current?.focus();
        return;
      }

      if (event.key.length !== 1) return;

      setMenuOpenState(false);
      const input = inputRef?.current;
      if (input && document.activeElement !== input) {
        event.preventDefault();
        input.focus();
        onTypeWhileMenuOpen?.(event.key);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [hintEmphasis, inputRef, menuOpen, onTypeWhileMenuOpen]);

  function selectKind(next: AddItemKind) {
    onKindChange(next);
    setMenuOpenState(false);
    requestAnimationFrame(() => {
      onAfterKindSelect?.();
    });
  }

  function openKindMenu() {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      setMenuPosition({ top: rect.bottom + 6, left: rect.left });
    }
    setMenuOpenState(true);
  }

  const word = kind === "task" ? "task" : "note";
  const showHint = hovered || menuOpen;

  function handleTriggerMouseEnter() {
    setHovered(true);
    if (hintEmphasis) {
      clearKindMenuCloseTimer();
      openKindMenu();
    }
  }

  function handleTriggerMouseLeave() {
    setHovered(false);
    if (hintEmphasis) {
      scheduleKindMenuClose();
    }
  }

  return (
    <span ref={rootRef} className="relative inline-flex items-center">
      <button
        ref={triggerRef}
        type="button"
        aria-label={
          hintEmphasis
            ? `Create as ${kind}. Hover to change type`
            : `Create as ${kind}. Click to change type`
        }
        aria-expanded={menuOpen}
        aria-haspopup="listbox"
        onMouseDown={(event) => event.preventDefault()}
        onClick={
          hintEmphasis
            ? () => onKindChange(kind === "task" ? "note" : "task")
            : () => (menuOpen ? setMenuOpenState(false) : openKindMenu())
        }
        onMouseEnter={handleTriggerMouseEnter}
        onMouseLeave={handleTriggerMouseLeave}
        className={`inline-flex hover:text-slate-700 transition-300 cursor-pointer items-center gap-px border-0 bg-transparent p-0 text-[14px] leading-5 transition-colors ${
          hintEmphasis
            ? "text-[##9b9bAA] dark:text-[#5e5e65]"
            : `ml-1 text-inherit ${
                showHint
                  ? "border-b border-dashed border-zinc-400/70 opacity-100 dark:border-zinc-500/80"
                  : "opacity-100"
              }`
        }`}
      >
        {word}
        <LuChevronDown
          className={`size-[10px] shrink-0 transition-opacity ${
            showHint ? "opacity-90" : "opacity-40"
          }`}
          aria-hidden="true"
        />
      </button>

      {menuOpen
        ? hintEmphasis
          ? createPortal(
              <div
                ref={(node) => {
                  menuRef.current = node;
                  if (menuContainerRef) {
                    menuContainerRef.current = node;
                  }
                }}
                role="listbox"
                aria-label="Item type"
                style={{ top: menuPosition.top, left: menuPosition.left }}
                className="fixed z-[1100] min-w-[96px] overflow-hidden rounded-[17px] border border-zinc-200 bg-white p-0 shadow-md dark:border-zinc-700 dark:bg-zinc-900"
                onMouseEnter={clearKindMenuCloseTimer}
                onMouseLeave={scheduleKindMenuClose}
              >
                <KindMenuRow
                  selected={kind === "task"}
                  onSelect={() => selectKind("task")}
                  label="Task"
                  kind="task"
                />
                <KindMenuRow
                  selected={kind === "note"}
                  onSelect={() => selectKind("note")}
                  label="Note"
                  kind="note"
                />
              </div>,
              document.body,
            )
          : (
              <div
                ref={menuRef}
                role="listbox"
                aria-label="Item type"
                className="absolute left-0 top-[calc(100%+6px)] z-[1001] min-w-[112px] overflow-hidden rounded-[20px] border border-zinc-200 bg-white p-0 dark:border-zinc-700 dark:bg-zinc-900"
              >
                <KindMenuRow
                  selected={kind === "task"}
                  onSelect={() => selectKind("task")}
                  label="Task"
                  kind="task"
                />
                <KindMenuRow
                  selected={kind === "note"}
                  onSelect={() => selectKind("note")}
                  label="Note"
                  kind="note"
                />
              </div>
            )
        : null}
    </span>
  );
}

function KindMenuRow({
  selected,
  onSelect,
  label,
  kind,
}: {
  selected: boolean;
  onSelect: () => void;
  label: string;
  kind: AddItemKind;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onSelect}
      className={`flex h-[29px] w-full cursor-pointer items-center gap-2 rounded-none px-2.5 text-left text-xs transition-colors hover:bg-[#f9f9fc] hover:font-medium dark:hover:bg-zinc-800/80 ${
        selected
          ? "bg-[#f1f1f2] font-medium ptxt-800 dark:bg-zinc-800 dark:ptxt-100"
          : "ptxt-650"
      }`}
    >
      {kind === "task" ? (
        <KindMenuTaskIcon active={selected} />
      ) : (
        <KindMenuNoteIcon active={selected} />
      )}
      <span className="text-zinc-550 ">{label}</span>
    </button>
  );
}

type AddItemKindGlyphSwitchProps = {
  kind: AddItemKind;
  onKindChange: (kind: AddItemKind) => void;
  className?: string;
};

const ADD_ITEM_KIND_GLYPH_SWITCH_TOOLTIP =
  "Creating task/note, click to switch";

export function AddItemKindGlyphSwitch({
  kind,
  onKindChange,
  className,
}: AddItemKindGlyphSwitchProps) {
  const tooltipId = useId();

  return (
    <span
      className={`group/add-item-kind-glyph relative inline-flex h-6 w-6 shrink-0 items-center justify-center ${className ?? ""}`}
    >
      <button
        type="button"
        aria-label={ADD_ITEM_KIND_GLYPH_SWITCH_TOOLTIP}
        aria-describedby={tooltipId}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => onKindChange(kind === "task" ? "note" : "task")}
        className={`flex h-[15px] w-[15px] bg-none!  shrink-0 cursor-pointer items-center justify-center rounded-[3px] transition-colors ${
          kind === "note"
            ? "text-zinc-500 hover:text-zinc-600 dark:bg-zinc-800/80 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-zinc-300"
            : "bg-zinc-100/90 text-zinc-500 hover:text-zinc-600 dark:bg-zinc-800/80 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-zinc-300"
        }`}
      >
        {kind === "task" ? (
          <LuCircle className="size-[9px] shrink-0 text-[#d2d2e2]" aria-hidden="true" />
        ) : (
          <PiNoteLight
            aria-hidden="true"
            className="task-list-note-icon shrink-0 size-[9px]"
            style={{ transform: "scaleX(0.785)" }}
            strokeWidth={0.2}
          />
        )}
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className={`add-task-date-tooltip pointer-events-none absolute bottom-[calc(100%+6px)] z-[60] whitespace-nowrap px-3 py-1.5 text-[11.5px] font-medium ${APP_HOVER_TOOLTIP_ABOVE_CENTER}`}
      >
        {ADD_ITEM_KIND_GLYPH_SWITCH_TOOLTIP}
      </span>
    </span>
  );
}