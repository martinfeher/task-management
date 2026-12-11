"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { CiLink } from "react-icons/ci";
import { LiaTagSolid } from "react-icons/lia";
import { LuInbox, LuList } from "react-icons/lu";
import { MdDeleteOutline } from "react-icons/md";
import { createLabel } from "@/app/actions/todo";
import { isInboxList } from "@/lib/inbox-list";
import {
  APP_HOVER_TOOLTIP_ABOVE_CENTER,
  APP_HOVER_TOOLTIP_SHOWN,
} from "@/lib/app-hover-tooltip-classes";
import { TASK_MODAL_CONTEXT_SURFACE_CLASS } from "@/lib/task-modal-context-surface";
import { buildTodoPath } from "@/lib/todo-routes";
import {
  isTaskPriorityLevel,
  type TaskPriorityLevel,
} from "@/lib/task-priority";
import { TaskLabelPills } from "./task-label-pills";
import { TaskLabelSelector, type Label } from "./task-label-selector";
import { TaskMoveToSelector } from "./task-move-to-selector";
import { TaskPriorityFlagIcon } from "./task-priority-icon";
import { TaskPrioritySelector } from "./task-priority-selector";
import type { TodoList } from "./todo-app";
import { ConfirmModal } from "./confirm-modal";
import { CalendarRecurrenceScopePopover } from "./calendar-recurrence-scope-popover";

const MODAL_FOOTER_ACTION_COLOR = "#a4a4a4";

const MODAL_FOOTER_DELETE_TOOLTIP_ID = "task-modal-footer-delete-tooltip";
const MODAL_FOOTER_COPY_LINK_TOOLTIP_ID = "task-modal-footer-copy-link-tooltip";
/** Space between copy-link and delete in the calendar task modal footer. */
const MODAL_FOOTER_COPY_LINK_BEFORE_DELETE_GAP_PX = 18;
const MODAL_FOOTER_PRIORITY_TOOLTIP_ID = "task-modal-footer-priority-tooltip";

const MODAL_FOOTER_ICON_TOOLTIP_GAP_PX = 8;
const MODAL_FOOTER_ICON_TOOLTIP_VIEWPORT_PADDING_PX = 8;
/** Above calendar task modal (`z-[10050]`). */
const MODAL_FOOTER_ICON_TOOLTIP_Z_CLASS = "z-[10060]";

const MODAL_FOOTER_ICON_TOOLTIP_CLASS = `add-task-date-tooltip ${APP_HOVER_TOOLTIP_ABOVE_CENTER} pointer-events-none fixed whitespace-nowrap px-3 py-1.5 text-[11.5px] font-medium ${MODAL_FOOTER_ICON_TOOLTIP_Z_CLASS}`;

const MODAL_FOOTER_ICON_BUTTON_CLASS =
  "flex h-7 mr-1 shrink-0 cursor-pointer items-center justify-center rounded-md text-[#C6C5D1] transition-colors hover:bg-zinc-100 hover:text-slate-450 dark:hover:bg-zinc-800 dark:hover:text-zinc-200";

const MODAL_FOOTER_CONTEXT_MENU_GAP_PX = 1;
const MODAL_FOOTER_CONTEXT_MENU_VIEWPORT_PADDING_PX = 8;
const MODAL_FOOTER_CONTEXT_MENU_Z_CLASS = MODAL_FOOTER_ICON_TOOLTIP_Z_CLASS;

function computeModalFooterContextMenuPosition(
  anchorRect: DOMRect,
  menuRect: DOMRect,
) {
  const padding = MODAL_FOOTER_CONTEXT_MENU_VIEWPORT_PADDING_PX;
  const gap = MODAL_FOOTER_CONTEXT_MENU_GAP_PX;
  const anchorCenterX = anchorRect.left + anchorRect.width / 2;

  let left = anchorCenterX - menuRect.width / 2;
  left = Math.max(
    padding,
    Math.min(left, window.innerWidth - menuRect.width - padding),
  );

  let top = anchorRect.top - menuRect.height - gap;
  if (top < padding) {
    top = anchorRect.bottom + gap;
  }

  return { top, left };
}

function ModalFooterPortaledContextMenu({
  anchorRef,
  menuRef,
  isOpen,
  onMouseEnter,
  onMouseLeave,
  onPointerDown,
  children,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  menuRef: RefObject<HTMLDivElement | null>;
  isOpen: boolean;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  /** Clicking into the menu (e.g. search) pins it open against hover-close. */
  onPointerDown?: () => void;
  children: ReactNode;
}) {
  const [position, setPosition] = useState<{ top: number; left: number } | null>(
    null,
  );

  useLayoutEffect(() => {
    if (!isOpen) {
      setPosition(null);
      return;
    }

    let frameId = 0;

    function updatePosition() {
      const anchor = anchorRef.current;
      const menu = menuRef.current;
      if (!anchor || !menu) {
        frameId = window.requestAnimationFrame(updatePosition);
        return;
      }

      const next = computeModalFooterContextMenuPosition(
        anchor.getBoundingClientRect(),
        menu.getBoundingClientRect(),
      );
      setPosition((current) =>
        current?.top === next.top && current.left === next.left ? current : next,
      );
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    const menu = menuRef.current;
    const resizeObserver =
      menu && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(updatePosition)
        : null;
    if (resizeObserver && menu) {
      resizeObserver.observe(menu);
    }

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      resizeObserver?.disconnect();
    };
  }, [anchorRef, isOpen, menuRef]);

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={menuRef}
      className={`fixed w-fit pb-1 ${MODAL_FOOTER_CONTEXT_MENU_Z_CLASS} ${
        position ? "" : "invisible"
      }`}
      style={
        position
          ? { top: position.top, left: position.left }
          : { top: -9999, left: -9999 }
      }
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onPointerDown={onPointerDown}
    >
      {children}
    </div>,
    document.body,
  );
}

type TaskModalFooterProps = {
  taskId: string;
  listId: string | null;
  priority: number | null;
  assignedLabelIds: string[];
  lists: TodoList[];
  labels: Label[];
  onSetTaskPriority?: (taskId: string, priority: number | null) => void;
  onToggleTaskLabel?: (
    taskId: string,
    labelId: string,
    assigned: boolean,
  ) => Promise<{ id: string; label: string }[]>;
  onLabelsChanged?: () => void;
  onMoveTaskToList?: (
    taskId: string,
    sourceListId: string,
    targetListId: string,
  ) => void;
  onDeleteTask?: (taskId: string) => void | Promise<void>;
  recurrenceOccurrenceDateKey?: string | null;
  onDeleteRecurringOccurrence?: (
    taskId: string,
    occurrenceDateKey: string,
  ) => void | Promise<void>;
  /** When true, assigned labels render as pills (still ordered before Move to / Copy link). */
  showLabelsAfterCopyLink?: boolean;
  hideDelete?: boolean;
  deleteButtonVariant?: "text" | "icon";
  /** Calendar task modal: open priority / labels / move menus on footer control hover. */
  openMenusOnHover?: boolean;
  /** Calendar task modal: pin copy link on the right, before the delete control. */
  fixCopyLinkAtTwoThirds?: boolean;
  /** Rendered after the list / move control in the footer row (e.g. recurring Mark complete). */
  afterMoveActions?: ReactNode;
};

const FOOTER_MENU_HOVER_CLOSE_MS = 120;

function ModalFooterPortaledIconButton({
  tooltipId,
  ariaLabel,
  tooltipText,
  onClick,
  className = MODAL_FOOTER_ICON_BUTTON_CLASS,
  style,
  ariaHaspopup,
  ariaExpanded,
  showTooltip = true,
  children,
}: {
  tooltipId: string;
  ariaLabel: string;
  tooltipText: string;
  onClick: () => void;
  className?: string;
  style?: React.CSSProperties;
  ariaHaspopup?: boolean | "dialog" | "menu";
  ariaExpanded?: boolean;
  showTooltip?: boolean;
  children: React.ReactNode;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const [tooltipVisible, setTooltipVisible] = useState(false);
  const [tooltipStyle, setTooltipStyle] = useState<{
    top: number;
    left: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (!tooltipVisible) {
      setTooltipStyle(null);
      return;
    }

    let frameId = 0;

    function updatePosition() {
      const button = buttonRef.current;
      const tooltip = tooltipRef.current;
      if (!button || !tooltip) {
        frameId = window.requestAnimationFrame(updatePosition);
        return;
      }

      const anchorRect = button.getBoundingClientRect();
      const tooltipRect = tooltip.getBoundingClientRect();
      const anchorCenterX = anchorRect.left + anchorRect.width / 2;
      const halfTooltipWidth = tooltipRect.width / 2;

      const left = Math.max(
        MODAL_FOOTER_ICON_TOOLTIP_VIEWPORT_PADDING_PX + halfTooltipWidth,
        Math.min(
          anchorCenterX,
          window.innerWidth -
            MODAL_FOOTER_ICON_TOOLTIP_VIEWPORT_PADDING_PX -
            halfTooltipWidth,
        ),
      );

      const top =
        anchorRect.top - tooltipRect.height - MODAL_FOOTER_ICON_TOOLTIP_GAP_PX;

      setTooltipStyle({ top, left });
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [tooltipText, tooltipVisible]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup={ariaHaspopup}
        aria-expanded={ariaExpanded}
        aria-describedby={showTooltip && tooltipVisible ? tooltipId : undefined}
        style={style}
        onClick={onClick}
        onMouseEnter={() => {
          if (showTooltip) setTooltipVisible(true);
        }}
        onMouseLeave={() => setTooltipVisible(false)}
        onFocus={() => {
          if (showTooltip) setTooltipVisible(true);
        }}
        onBlur={() => setTooltipVisible(false)}
        className={className}
      >
        {children}
      </button>
      {showTooltip && tooltipVisible && typeof document !== "undefined"
        ? createPortal(
            <span
              ref={tooltipRef}
              id={tooltipId}
              role="tooltip"
              className={`${MODAL_FOOTER_ICON_TOOLTIP_CLASS} ${
                tooltipStyle ? APP_HOVER_TOOLTIP_SHOWN : ""
              }`}
              style={
                tooltipStyle
                  ? { top: tooltipStyle.top, left: tooltipStyle.left }
                  : { top: -9999, left: -9999 }
              }
            >
              {tooltipText}
            </span>,
            document.body,
          )
        : null}
    </>
  );
}

function FooterTextButton({
  children,
  onClick,
  ariaLabel,
  ariaHaspopup,
  ariaExpanded,
}: {
  children: React.ReactNode;
  onClick: () => void;
  ariaLabel: string;
  ariaHaspopup?: "dialog" | "menu";
  ariaExpanded?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-haspopup={ariaHaspopup}
      aria-expanded={ariaExpanded}
      onClick={onClick}
      className="flex h-7 cursor-pointer items-center text-[13px] transition-opacity hover:opacity-80"
      style={{ color: MODAL_FOOTER_ACTION_COLOR }}
    >
      {children}
    </button>
  );
}

export function TaskModalFooter({
  taskId,
  listId,
  priority,
  assignedLabelIds,
  lists,
  labels,
  onSetTaskPriority,
  onToggleTaskLabel,
  onLabelsChanged,
  onMoveTaskToList,
  onDeleteTask,
  recurrenceOccurrenceDateKey = null,
  onDeleteRecurringOccurrence,
  showLabelsAfterCopyLink = false,
  hideDelete = false,
  deleteButtonVariant = "text",
  openMenusOnHover = false,
  fixCopyLinkAtTwoThirds = false,
  afterMoveActions = null,
}: TaskModalFooterProps) {
  const [isPriorityMenuOpen, setIsPriorityMenuOpen] = useState(false);
  const [isLabelMenuOpen, setIsLabelMenuOpen] = useState(false);
  const [isMoveMenuOpen, setIsMoveMenuOpen] = useState(false);
  const [labelQuery, setLabelQuery] = useState("");
  const [moveQuery, setMoveQuery] = useState("");
  const [labelMenuAssignedIds, setLabelMenuAssignedIds] = useState<string[]>(
    [],
  );
  const [isLabelSubmitting, setIsLabelSubmitting] = useState(false);
  const [copyLinkMessage, setCopyLinkMessage] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [recurringDeleteScopeOpen, setRecurringDeleteScopeOpen] = useState(false);
  const deleteScopeAnchorRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const priorityMenuAnchorRef = useRef<HTMLDivElement>(null);
  const priorityMenuPortalRef = useRef<HTMLDivElement>(null);
  const labelMenuAnchorRef = useRef<HTMLDivElement>(null);
  const labelMenuPortalRef = useRef<HTMLDivElement>(null);
  const moveMenuAnchorRef = useRef<HTMLDivElement>(null);
  const moveMenuPortalRef = useRef<HTMLDivElement>(null);
  const copyLinkTimerRef = useRef<number | null>(null);
  const footerMenuHoverCloseTimerRef = useRef<number | null>(null);
  /**
   * When true, hover-leave must not dismiss the open footer menu. Set by click-open,
   * pointerdown inside the menu, or typing in a search field — otherwise filter-driven
   * reflows fire mouseleave and close the menu mid-keystroke.
   */
  const footerMenuPinnedRef = useRef(false);

  const priorityLevel =
    priority !== null && isTaskPriorityLevel(priority) ? priority : null;
  const hasPriorityActions = Boolean(onSetTaskPriority);
  const hasLabelActions = Boolean(onToggleTaskLabel);
  const hasMoveActions = Boolean(onMoveTaskToList && listId);
  const currentList = listId
    ? (lists.find((list) => list.id === listId) ?? null)
    : null;
  const hasDeleteActions = Boolean(onDeleteTask) && !hideDelete;
  const sortedLabels = useMemo(
    () =>
      [...labels].sort((a, b) =>
        a.label.localeCompare(b.label, undefined, { sensitivity: "base" }),
      ),
    [labels],
  );

  useEffect(() => {
    return () => {
      if (copyLinkTimerRef.current !== null) {
        window.clearTimeout(copyLinkTimerRef.current);
      }
      if (footerMenuHoverCloseTimerRef.current !== null) {
        window.clearTimeout(footerMenuHoverCloseTimerRef.current);
      }
    };
  }, []);

  function cancelFooterMenuHoverClose() {
    if (footerMenuHoverCloseTimerRef.current !== null) {
      window.clearTimeout(footerMenuHoverCloseTimerRef.current);
      footerMenuHoverCloseTimerRef.current = null;
    }
  }

  function pinFooterMenuOpen() {
    footerMenuPinnedRef.current = true;
    cancelFooterMenuHoverClose();
  }

  function clearFooterMenuPin() {
    footerMenuPinnedRef.current = false;
  }

  function scheduleFooterMenuHoverClose(
    close: () => void,
  ) {
    if (!openMenusOnHover) return;
    if (footerMenuPinnedRef.current) return;
    cancelFooterMenuHoverClose();
    footerMenuHoverCloseTimerRef.current = window.setTimeout(() => {
      footerMenuHoverCloseTimerRef.current = null;
      if (footerMenuPinnedRef.current) return;
      close();
    }, FOOTER_MENU_HOVER_CLOSE_MS);
  }

  function openPriorityMenuFromHover() {
    if (!openMenusOnHover) return;
    cancelFooterMenuHoverClose();
    clearFooterMenuPin();
    setIsLabelMenuOpen(false);
    setIsMoveMenuOpen(false);
    setIsPriorityMenuOpen(true);
  }

  function openLabelMenuFromHover() {
    if (!openMenusOnHover) return;
    cancelFooterMenuHoverClose();
    clearFooterMenuPin();
    setIsPriorityMenuOpen(false);
    setIsMoveMenuOpen(false);
    syncLabelMenuAssignedFromTask();
    setIsLabelMenuOpen(true);
  }

  function openMoveMenuFromHover() {
    if (!openMenusOnHover) return;
    cancelFooterMenuHoverClose();
    clearFooterMenuPin();
    setIsPriorityMenuOpen(false);
    setIsLabelMenuOpen(false);
    setIsMoveMenuOpen(true);
  }

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (footerRef.current?.contains(target)) return;
      if (priorityMenuPortalRef.current?.contains(target)) return;
      if (labelMenuPortalRef.current?.contains(target)) return;
      if (moveMenuPortalRef.current?.contains(target)) return;

      clearFooterMenuPin();
      setIsPriorityMenuOpen(false);
      setIsLabelMenuOpen(false);
      setIsMoveMenuOpen(false);
    }

    document.addEventListener("mousedown", handlePointerDown, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown, true);
    };
  }, []);

  function closeMenus() {
    clearFooterMenuPin();
    setIsPriorityMenuOpen(false);
    setIsLabelMenuOpen(false);
    setIsMoveMenuOpen(false);
  }

  const hasOpenFooterOverlay =
    isPriorityMenuOpen ||
    isLabelMenuOpen ||
    isMoveMenuOpen ||
    deleteConfirmOpen;

  useEffect(() => {
    if (!hasOpenFooterOverlay) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;

      event.preventDefault();
      event.stopPropagation();

      if (deleteConfirmOpen) {
        setDeleteConfirmOpen(false);
        return;
      }

      clearFooterMenuPin();
      setIsPriorityMenuOpen(false);
      setIsLabelMenuOpen(false);
      setIsMoveMenuOpen(false);
    }

    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [deleteConfirmOpen, hasOpenFooterOverlay]);

  async function handleCopyLink() {
    const url = `${window.location.origin}${buildTodoPath({ kind: "task", taskId })}`;

    try {
      await navigator.clipboard.writeText(url);
      setCopyLinkMessage("Copied");
    } catch {
      setCopyLinkMessage("Copy failed");
    }

    if (copyLinkTimerRef.current !== null) {
      window.clearTimeout(copyLinkTimerRef.current);
    }

    copyLinkTimerRef.current = window.setTimeout(() => {
      copyLinkTimerRef.current = null;
      setCopyLinkMessage(null);
    }, 1600);
  }

  async function handleToggleLabel(labelId: string) {
    if (!onToggleTaskLabel) return;

    const isAssigned = labelMenuAssignedIds.includes(labelId);
    const nextAssigned = !isAssigned;

    setLabelMenuAssignedIds((current) =>
      isAssigned
        ? current.filter((id) => id !== labelId)
        : current.includes(labelId)
          ? current
          : [...current, labelId],
    );
    setIsLabelSubmitting(true);

    try {
      await onToggleTaskLabel(taskId, labelId, nextAssigned);
      setLabelQuery("");
    } catch {
      setLabelMenuAssignedIds((current) =>
        nextAssigned
          ? current.filter((id) => id !== labelId)
          : current.includes(labelId)
            ? current
            : [...current, labelId],
      );
    } finally {
      setIsLabelSubmitting(false);
    }
  }

  async function handleCreateLabel(name: string, color: string) {
    if (!onToggleTaskLabel) return;

    const trimmed = name.trim();
    if (!trimmed) return;

    setIsLabelSubmitting(true);

    try {
      const tag = await createLabel(trimmed, color);
      await onToggleTaskLabel(taskId, tag.id, true);
      onLabelsChanged?.();
      setLabelQuery("");
      closeMenus();
    } catch {
      // Keep menu open so the user can retry.
    } finally {
      setIsLabelSubmitting(false);
    }
  }

  function handleSelectPriority(nextPriority: TaskPriorityLevel) {
    onSetTaskPriority?.(taskId, nextPriority);
    closeMenus();
  }

  function handleClearPriority() {
    onSetTaskPriority?.(taskId, null);
    closeMenus();
  }

  function handleMoveToList(targetListId: string) {
    if (!onMoveTaskToList || !listId || targetListId === listId) return;

    onMoveTaskToList(taskId, listId, targetListId);
    closeMenus();
  }

  const hasRecurringDeleteScope = Boolean(
    recurrenceOccurrenceDateKey &&
      onDeleteRecurringOccurrence &&
      onDeleteTask,
  );

  function handleDeleteClick() {
    closeMenus();
    if (hasRecurringDeleteScope) {
      setRecurringDeleteScopeOpen(true);
      return;
    }
    setDeleteConfirmOpen(true);
  }

  function confirmDeleteTask() {
    setDeleteConfirmOpen(false);
    void Promise.resolve(onDeleteTask?.(taskId));
  }

  function handleDeleteRecurringOccurrence() {
    setRecurringDeleteScopeOpen(false);
    if (!recurrenceOccurrenceDateKey || !onDeleteRecurringOccurrence) return;
    void Promise.resolve(
      onDeleteRecurringOccurrence(taskId, recurrenceOccurrenceDateKey),
    );
  }

  function handleDeleteEntireRecurringSeries() {
    setRecurringDeleteScopeOpen(false);
    void Promise.resolve(onDeleteTask?.(taskId));
  }

  function syncLabelMenuAssignedFromTask() {
    setLabelMenuAssignedIds(assignedLabelIds);
  }

  function openLabelMenu() {
    cancelFooterMenuHoverClose();
    setIsPriorityMenuOpen(false);
    setIsMoveMenuOpen(false);
    setIsLabelMenuOpen((open) => {
      if (open) {
        clearFooterMenuPin();
        return false;
      }
      syncLabelMenuAssignedFromTask();
      pinFooterMenuOpen();
      return true;
    });
  }

  function openMoveMenu() {
    cancelFooterMenuHoverClose();
    setIsPriorityMenuOpen(false);
    setIsLabelMenuOpen(false);
    setIsMoveMenuOpen((open) => {
      if (open) {
        clearFooterMenuPin();
        return false;
      }
      pinFooterMenuOpen();
      return true;
    });
  }

  function openPriorityMenu() {
    cancelFooterMenuHoverClose();
    setIsLabelMenuOpen(false);
    setIsMoveMenuOpen(false);
    setIsPriorityMenuOpen((open) => {
      if (open) {
        clearFooterMenuPin();
        return false;
      }
      pinFooterMenuOpen();
      return true;
    });
  }

  const assignedLabels = useMemo(
    () => sortedLabels.filter((item) => assignedLabelIds.includes(item.id)),
    [assignedLabelIds, sortedLabels],
  );

  function renderLabelMenu(anchorClassName: string) {
    if (!hasLabelActions) return null;

    return (
      <div
        ref={labelMenuAnchorRef}
        className={`relative shrink-0 ${anchorClassName}`}
        onMouseEnter={openLabelMenuFromHover}
        onMouseLeave={() =>
          scheduleFooterMenuHoverClose(() => setIsLabelMenuOpen(false))
        }
      >
        {showLabelsAfterCopyLink ? (
          assignedLabels.length > 0 ? (
            <TaskLabelPills
              labels={assignedLabels}
              truncateAtPx={null}
              className="flex items-center px-1 py-0"
              onClick={(event) => {
                event.stopPropagation();
                openLabelMenu();
              }}
            />
          ) : (
            <FooterTextButton ariaLabel="Labels" onClick={openLabelMenu}>
              Labels
            </FooterTextButton>
          )
        ) : (
          <button
            type="button"
            aria-label="Label"
            aria-haspopup="dialog"
            aria-expanded={isLabelMenuOpen}
            onClick={openLabelMenu}
            className="flex h-7 cursor-pointer items-center justify-center rounded-md transition-opacity hover:opacity-80"
          >
            <LiaTagSolid
              className="size-[18px]"
              style={{ color: MODAL_FOOTER_ACTION_COLOR }}
              aria-hidden="true"
            />
          </button>
        )}

        <ModalFooterPortaledContextMenu
          anchorRef={labelMenuAnchorRef}
          menuRef={labelMenuPortalRef}
          isOpen={isLabelMenuOpen}
          onMouseEnter={cancelFooterMenuHoverClose}
          onMouseLeave={() =>
            scheduleFooterMenuHoverClose(() => setIsLabelMenuOpen(false))
          }
          onPointerDown={pinFooterMenuOpen}
        >
          <TaskLabelSelector
            labels={sortedLabels}
            assignedLabelIds={labelMenuAssignedIds}
            query={labelQuery}
            isSubmitting={isLabelSubmitting}
            listMaxHeightPx={285}
            onQueryChange={(value) => {
              pinFooterMenuOpen();
              setLabelQuery(value);
            }}
            onToggleLabel={(labelId) => void handleToggleLabel(labelId)}
            onCreateLabel={(label, color) =>
              void handleCreateLabel(label, color)
            }
            onCancel={() => {
              clearFooterMenuPin();
              setIsLabelMenuOpen(false);
            }}
            surface="modalContext"
          />
        </ModalFooterPortaledContextMenu>
      </div>
    );
  }

  const copyLinkControl =
    deleteButtonVariant === "icon" ? (
      <ModalFooterPortaledIconButton
        tooltipId={MODAL_FOOTER_COPY_LINK_TOOLTIP_ID}
        ariaLabel="Copy task link"
        tooltipText={copyLinkMessage ?? "Copy Link"}
        onClick={() => void handleCopyLink()}
        className={`${MODAL_FOOTER_ICON_BUTTON_CLASS} w-7`}
      >
        <CiLink className="size-5" strokeWidth={0.5} />
      </ModalFooterPortaledIconButton>
    ) : (
      <FooterTextButton
        ariaLabel="Copy task link"
        onClick={() => void handleCopyLink()}
      >
        {copyLinkMessage ?? "Copy link"}
      </FooterTextButton>
    );

  return (
    <>
    <div
      ref={footerRef}
      className="flex h-full min-h-0 min-w-0 flex-1 items-center gap-3 self-stretch"
    >
      {hasPriorityActions ? (
        <div
          ref={priorityMenuAnchorRef}
          className="relative shrink-0"
          onMouseEnter={openPriorityMenuFromHover}
          onMouseLeave={() =>
            scheduleFooterMenuHoverClose(() => setIsPriorityMenuOpen(false))
          }
        >
          <ModalFooterPortaledIconButton
            tooltipId={MODAL_FOOTER_PRIORITY_TOOLTIP_ID}
            ariaLabel="Priority"
            tooltipText="Priority"
            showTooltip={!openMenusOnHover}
            ariaHaspopup="dialog"
            ariaExpanded={isPriorityMenuOpen}
            onClick={openPriorityMenu}
            className="flex h-7 cursor-pointer items-center justify-center rounded-md transition-opacity hover:opacity-80"
          >
            <TaskPriorityFlagIcon
              level={priorityLevel}
              outline={priorityLevel === null}
              className={
                priorityLevel === null
                  ? "size-[15px] !text-[#a4a4a4]"
                  : "size-[15px]"
              }
            />
          </ModalFooterPortaledIconButton>

          <ModalFooterPortaledContextMenu
            anchorRef={priorityMenuAnchorRef}
            menuRef={priorityMenuPortalRef}
            isOpen={isPriorityMenuOpen}
            onMouseEnter={cancelFooterMenuHoverClose}
            onMouseLeave={() =>
              scheduleFooterMenuHoverClose(() => setIsPriorityMenuOpen(false))
            }
            onPointerDown={pinFooterMenuOpen}
          >
            <div
              className={`w-[196px] overflow-visible rounded-[16px] ${TASK_MODAL_CONTEXT_SURFACE_CLASS}`}
            >
              {openMenusOnHover ? (
                <p className="px-3 pt-1 text-[10px] text-[#7e7e85]">Priority</p>
              ) : null}
              <TaskPrioritySelector
                selectedPriority={priorityLevel}
                onSelectPriority={handleSelectPriority}
                onClearPriority={handleClearPriority}
                portaledOptionTooltips={openMenusOnHover}
              />
            </div>
          </ModalFooterPortaledContextMenu>
        </div>
      ) : null}

      {hasLabelActions
        ? renderLabelMenu(
            showLabelsAfterCopyLink ? "min-w-0 max-w-[min(240px,40vw)]" : "",
          )
        : null}

      {hasMoveActions ? (
        <div
          ref={moveMenuAnchorRef}
          className="relative shrink-0"
          onMouseEnter={openMoveMenuFromHover}
          onMouseLeave={() =>
            scheduleFooterMenuHoverClose(() => setIsMoveMenuOpen(false))
          }
        >
          <FooterTextButton
            ariaLabel={
              currentList ? `List: ${currentList.name}. Change list` : "Move to list"
            }
            ariaHaspopup="dialog"
            ariaExpanded={isMoveMenuOpen}
            onClick={openMoveMenu}
          >
            {currentList ? (
              <span className="flex max-w-[180px] items-center gap-1">
                {isInboxList(currentList) ? (
                  <LuInbox className="size-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <LuList
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span className="truncate">{currentList.name}</span>
              </span>
            ) : (
              "Move to"
            )}
          </FooterTextButton>

          <ModalFooterPortaledContextMenu
            anchorRef={moveMenuAnchorRef}
            menuRef={moveMenuPortalRef}
            isOpen={isMoveMenuOpen}
            onMouseEnter={cancelFooterMenuHoverClose}
            onMouseLeave={() =>
              scheduleFooterMenuHoverClose(() => setIsMoveMenuOpen(false))
            }
            onPointerDown={pinFooterMenuOpen}
          >
            <TaskMoveToSelector
              lists={lists}
              currentListId={listId}
              showCurrentList
              query={moveQuery}
              onQueryChange={(value) => {
                pinFooterMenuOpen();
                setMoveQuery(value);
              }}
              onSelectList={handleMoveToList}
              onCancel={() => {
                clearFooterMenuPin();
                setIsMoveMenuOpen(false);
              }}
              surface="modalContext"
            />
          </ModalFooterPortaledContextMenu>
        </div>
      ) : null}

      {afterMoveActions}

      {!fixCopyLinkAtTwoThirds ? copyLinkControl : null}

      {fixCopyLinkAtTwoThirds || hasDeleteActions ? (
        <div className="ml-auto flex shrink-0 items-center -mr-1.5">
          {fixCopyLinkAtTwoThirds ? (
            <div
              className="shrink-0"
              style={{
                marginRight: hasDeleteActions
                  ? MODAL_FOOTER_COPY_LINK_BEFORE_DELETE_GAP_PX
                  : 0,
              }}
            >
              {copyLinkControl}
            </div>
          ) : null}
          {hasDeleteActions ? (
            <div ref={deleteScopeAnchorRef} className="shrink-0">
              {deleteButtonVariant === "icon" ? (
                <ModalFooterPortaledIconButton
                  tooltipId={MODAL_FOOTER_DELETE_TOOLTIP_ID}
                  ariaLabel="Delete task"
                  tooltipText="Delete task"
                  onClick={handleDeleteClick}
                  className={`${MODAL_FOOTER_ICON_BUTTON_CLASS} hover:text-red-500 dark:hover:text-red-400`}
                >
                  <MdDeleteOutline className="size-[18px]" />
                </ModalFooterPortaledIconButton>
              ) : (
                <FooterTextButton
                  ariaLabel="Delete task"
                  onClick={handleDeleteClick}
                >
                  Delete
                </FooterTextButton>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
    <CalendarRecurrenceScopePopover
      open={recurringDeleteScopeOpen}
      anchorRef={deleteScopeAnchorRef}
      title="Delete repeating task"
      primaryLabel="Delete this occurrence"
      secondaryLabel="Delete all repeating tasks"
      onPrimary={handleDeleteRecurringOccurrence}
      onSecondary={handleDeleteEntireRecurringSeries}
      onDismiss={() => setRecurringDeleteScopeOpen(false)}
    />
    <ConfirmModal
      open={deleteConfirmOpen}
      title="Delete task"
      message="Are you sure you want to delete this task? This cannot be undone."
      confirmLabel="Delete"
      overlayClassName="z-[10070]"
      panelClassName="rounded-[18px]"
      cancelButtonClassName="bg-zinc-50 dark:bg-zinc-800/80"
      onConfirm={confirmDeleteTask}
      onCancel={() => setDeleteConfirmOpen(false)}
    />
    </>
  );
}

export type TaskModalFooterConfig = Omit<TaskModalFooterProps, "taskId">;
