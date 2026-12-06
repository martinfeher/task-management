"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { BiChevronLeft, BiChevronRight } from "react-icons/bi";
// import { IoMdPricetag } from "react-icons/io";
import { IoDuplicateOutline } from "react-icons/io5";
import { PiListStarThin, PiNoteThin } from "react-icons/pi";
import { RiDeleteBinLine, RiFilePdf2Line } from "react-icons/ri";
import { LiaTagSolid } from "react-icons/lia";
import { LuListVideo } from "react-icons/lu";
import {
  TaskContextMenuDateShortcuts,
  type TaskContextMenuDateShortcutVariant,
} from "./task-context-menu-date-shortcuts";
import { TaskListSubtaskIcon } from "./task-list-subtask-icon";
import { TaskRowMenuTransition } from "./task-row-menu-transition";
import { TaskMoveToSelector } from "./task-move-to-selector";
import type { Label } from "./task-label-selector";
import { TaskLabelSelector } from "./task-label-selector";
import { TaskPrioritySelector } from "./task-priority-selector";
import type { TaskListItem, TodoList } from "./todo-app";
import {
  TASK_LIST_CONTEXT_MENU_SURFACE_CLASS,
  getTaskListContextMenuShellClassName,
  getTaskListContextMenuSurfacePresentationStyle,
  type TaskListContextMenuSurfaceOverrides,
} from "@/lib/task-list-context-menu-surface";
import {
  TASK_CONTEXT_MENU_COLORS,
  TASK_CONTEXT_MENU_ITEM_TEXT_COLOR,
  taskContextMenuTextColor,
} from "@/lib/task-context-menu-colors";
import { CalendarRecurrenceScopePopover } from "./calendar-recurrence-scope-popover";
import { parseRecurrenceRule } from "@/lib/task-recurrence";

const TASK_ROW_CONTEXT_MENU_ICON_HOVER_COLOR = "#5F5F74";

function taskRowContextMenuIconStyle(
  baseHex: string,
  extra?: CSSProperties,
): CSSProperties {
  return {
    ...extra,
    color: "var(--tcm-icon)",
    ["--tcm-icon" as string]: baseHex,
    ["--tcm-icon-hover" as string]: TASK_ROW_CONTEXT_MENU_ICON_HOVER_COLOR,
  };
}

function taskRowContextMenuDeleteIconStyle(
  extra?: CSSProperties,
): CSSProperties {
  const base = TASK_CONTEXT_MENU_COLORS.deleteIcon;
  return {
    ...extra,
    color: "var(--tcm-icon)",
    ["--tcm-icon" as string]: base,
    ["--tcm-icon-hover" as string]: base,
  };
}

export type TaskRowContextMenuView = "main" | "label" | "moveTo";

type TaskRowContextMenuProps = {
  task: TaskListItem;
  view: TaskRowContextMenuView;
  lists: TodoList[];
  currentListId: string | null;
  moveQuery: string;
  availableLabels: Label[];
  assignedLabelIds: string[];
  labelQuery: string;
  isLabelSubmitting?: boolean;
  fixedPosition?: { x: number; y?: number; bottom?: number };
  onMoveQueryChange: (value: string) => void;
  onLabelQueryChange: (value: string) => void;
  onToggleLabelSelection: (labelId: string) => void;
  onCreateLabel: (label: string, color: string) => void;
  onClose: () => void;
  onToggleTaskImportant: () => void;
  onOpenLabelMenu: () => void;
  onOpenMoveMenu: () => void;
  onMoveTaskToList: (listId: string) => void;
  onSetTaskDueDate: (dateValue: string) => void;
  onClearTaskDueDate: () => void;
  onOpenCustomDatePicker: () => void;
  onSelectTaskPriority: (priority: number) => void;
  onClearTaskPriority: () => void;
  onConvertTaskToNote: () => void;
  onAddSubtask: () => void;
  onDuplicateTask: () => void;
  onDeleteTask: () => void;
  recurrenceOccurrenceDateKey?: string;
  onDeleteRecurringOccurrence?: (
    occurrenceDateKey: string,
  ) => void | Promise<void>;
  hasDownloadPdfActions?: boolean;
  downloadPdfLabel?: string;
  onDownloadPdf?: () => void;
  hasDueDateActions: boolean;
  hasPriorityActions: boolean;
  hasNoteActions: boolean;
  hasImportantActions: boolean;
  hasLabelActions: boolean;
  hasMoveActions: boolean;
  hasSubtaskActions: boolean;
  hasDuplicateActions: boolean;
  hasDeleteActions: boolean;
  dateShortcutVariant?: TaskContextMenuDateShortcutVariant;
  /** Default `auto` picks left vs right from viewport space. */
  moveSubmenuPlacement?: MoveSubmenuSide | "auto";
  /** Task list panel three-dot / context menu — elevated shadow from globals.css. */
  taskListPanelPopover?: boolean;
  /** Dev lab / previews: override frosted surface CSS vars without editing shipped tokens. */
  surfaceOverrides?: TaskListContextMenuSurfaceOverrides;
};

const menuRegionClassName = `${TASK_LIST_CONTEXT_MENU_SURFACE_CLASS}`;

/** Min width estimate for viewport flip when flyout is content-sized. */
const MOVE_FLYOUT_WIDTH_PX = 120;
/** Gap between menus; was 4px, shifted 3px toward the main menu → 1px. */
const MOVE_FLYOUT_GAP_PX = 1;
/** Nudge flyout toward the parent menu (overlaps gap slightly). */
const MOVE_FLYOUT_SHIFT_TOWARD_MAIN_PX = 2;
const MOVE_FLYOUT_VIEWPORT_PADDING_PX = 8;

type MoveSubmenuSide = "left" | "right";

function resolveMoveFlyoutSide(anchorLeft: number, mainMenuWidth: number) {
  const spaceOnRight =
    window.innerWidth -
    MOVE_FLYOUT_VIEWPORT_PADDING_PX -
    anchorLeft -
    mainMenuWidth -
    MOVE_FLYOUT_GAP_PX;
  return spaceOnRight < MOVE_FLYOUT_WIDTH_PX ? "left" : "right";
}

const menuItemClassName =
  "group tcm-menu-item flex h-[35px] w-full items-center px-3 text-left text-sm hover:text-[#5c5c6a]!";

const deleteMenuItemClassName =
  "group tcm-menu-item tcm-menu-item--delete flex h-[37px] w-full rounded-b-[26px]! items-center px-3 text-left text-sm transition-colors";

const menuItemLabelClassName =
  "tcm-menu-item-label inline-flex flex-col items-start transition-all duration-200 group-hover:scale-101 group-[.tcm-menu-item--active]:font-semibold group-[.tcm-menu-item--active]:scale-101 after:content-[attr(data-text)] after:h-0 after:invisible after:overflow-hidden after:select-none after:font-semibold";
  // "tcm-menu-item-label inline-flex flex-col items-start transition-all duration-200 group-hover:font-semibold group-hover:scale-103 group-[.tcm-menu-item--active]:font-semibold group-[.tcm-menu-item--active]:scale-103 after:content-[attr(data-text)] after:h-0 after:invisible after:overflow-hidden after:select-none after:font-semibold";

/** Move to: keep label at normal weight when hovered / submenu open. */
const menuItemLabelMoveToClassName =
  "tcm-menu-item-label inline-flex flex-col items-start font-normal transition-colors duration-200 after:content-[attr(data-text)] after:h-0 after:invisible after:overflow-hidden after:select-none after:font-normal";

function TaskContextMenuItemLabel({
  children,
  className = "",
  noHoverEmphasis = false,
}: {
  children: string;
  className?: string;
  noHoverEmphasis?: boolean;
}) {
  const labelClassName = noHoverEmphasis
    ? menuItemLabelMoveToClassName
    : menuItemLabelClassName;

  return (
    <span data-text={children} className={`${labelClassName} ${className}`}>
      {children}
    </span>
  );
}

const taskContextMenuSurfaceStyle = {
  color: TASK_CONTEXT_MENU_ITEM_TEXT_COLOR, 
  ["--tcm-text-primary" as string]: TASK_CONTEXT_MENU_COLORS.textPrimary,
  ["--tcm-text-secondary" as string]: TASK_CONTEXT_MENU_COLORS.textSecondary,
  ["--tcm-icon-350" as string]: TASK_CONTEXT_MENU_COLORS.icon350,
  ["--tcm-icon-400" as string]: TASK_CONTEXT_MENU_COLORS.icon400,
  ["--tcm-icon-450" as string]: TASK_CONTEXT_MENU_COLORS.icon450,
  ["--tcm-icon-500" as string]: TASK_CONTEXT_MENU_COLORS.icon500,
  ["--tcm-icon-550" as string]: TASK_CONTEXT_MENU_COLORS.icon550,
  ["--tcm-icon-600" as string]: TASK_CONTEXT_MENU_COLORS.icon600,
  ["--tcm-icon-650" as string]: TASK_CONTEXT_MENU_COLORS.icon650,
  ["--tcm-tag-icon" as string]: TASK_CONTEXT_MENU_COLORS.tagIcon,
  ["--tcm-delete-icon" as string]: TASK_CONTEXT_MENU_COLORS.deleteIcon,
  ["--tcm-delete-text" as string]: TASK_CONTEXT_MENU_COLORS.deleteText,
  ["--tcm-delete-icon-hover" as string]:
    TASK_CONTEXT_MENU_COLORS.deleteIconHover,
} as const;

const menuItemWithIconClassName =
  "tcm-menu-item-with-icon flex items-center gap-2 leading-none";

const menuItemIconSlotClassName =
  "flex size-[21px] shrink-0 items-center justify-center [&>svg]:block [&>svg]:size-[15px]";

const menuItemIconSlot20ClassName =
  "flex size-[19px] shrink-0 items-center justify-center [&>svg]:block [&>svg]:size-[20px]";

const deleteMenuItemIconSlotClassName =
  "flex size-[25px] shrink-0 items-center justify-center [&>svg]:block [&>svg]:size-[25px]";

function MainMenuItems({
  task,
  view,
  hasImportantActions,
  hasPriorityActions,
  hasNoteActions,
  hasDueDateActions,
  hasLabelActions,
  hasMoveActions,
  hasSubtaskActions,
  hasDuplicateActions,
  hasDeleteActions,
  onClose,
  onToggleTaskImportant,
  onOpenLabelMenu,
  onOpenMoveMenu,
  onMoveMouseEnter,
  onMoveMouseLeave,
  onSetTaskDueDate,
  onClearTaskDueDate,
  onOpenCustomDatePicker,
  onSelectTaskPriority,
  onClearTaskPriority,
  onConvertTaskToNote,
  onAddSubtask,
  onDuplicateTask,
  onDeleteTask,
  onDeleteClick,
  deleteScopeAnchorRef,
  moveToMenuItemRef,
  hasDownloadPdfActions = false,
  downloadPdfLabel = "Download PDF",
  onDownloadPdf,
  dateShortcutVariant = "full",
  moveSubmenuSide = "right",
  taskListPanelPopover = false,
  surfacePresentationStyle,
}: Pick<
  TaskRowContextMenuProps,
  | "task"
  | "view"
  | "hasImportantActions"
  | "hasPriorityActions"
  | "hasNoteActions"
  | "hasDueDateActions"
  | "hasLabelActions"
  | "hasMoveActions"
  | "hasSubtaskActions"
  | "hasDuplicateActions"
  | "hasDeleteActions"
  | "hasDownloadPdfActions"
  | "downloadPdfLabel"
  | "onDownloadPdf"
  | "onClose"
  | "onToggleTaskImportant"
  | "onOpenLabelMenu"
  | "onOpenMoveMenu"
  | "onSetTaskDueDate"
  | "onClearTaskDueDate"
  | "onOpenCustomDatePicker"
  | "onSelectTaskPriority"
  | "onClearTaskPriority"
  | "onConvertTaskToNote"
  | "onAddSubtask"
  | "onDuplicateTask"
  | "onDeleteTask"
  | "dateShortcutVariant"
  | "taskListPanelPopover"
> & {
  onMoveMouseEnter?: () => void;
  onMoveMouseLeave?: () => void;
  moveSubmenuSide?: MoveSubmenuSide;
  onDeleteClick?: () => void;
  deleteScopeAnchorRef?: RefObject<HTMLButtonElement | null>;
  moveToMenuItemRef?: RefObject<HTMLButtonElement | null>;
  surfacePresentationStyle: ReturnType<
    typeof getTaskListContextMenuSurfacePresentationStyle
  >;
}) {
  const menuWidthClass =
    hasDueDateActions || hasPriorityActions ? "w-[196px]" : "w-36";
  const prioritySelector = hasPriorityActions ? (
    <TaskPrioritySelector
      selectedPriority={task.priority}
      tone="contextMenu"
      onSelectPriority={(priority) => {
        onSelectTaskPriority(priority);
        onClose();
      }}
      onClearPriority={() => {
        onClearTaskPriority();
        onClose();
      }}
    />
  ) : null;

  const showContextHeader = hasDueDateActions || hasPriorityActions;
  const headerChrome = showContextHeader ? (
    <div
      className="task-context-window-header rounded-t-[26px] px-0 pt-[5px]"
      style={surfacePresentationStyle}
    >
      {hasDueDateActions ? (
        <TaskContextMenuDateShortcuts
          hasDueDate={Boolean(task.dueDate)}
          variant={dateShortcutVariant}
          onSelectDate={(dateValue) => {
            onSetTaskDueDate(dateValue);
            onClose();
          }}
          onClearDate={() => {
            onClearTaskDueDate();
            onClose();
          }}
          onOpenCustomDatePicker={() => {
            onOpenCustomDatePicker();
            onClose();
          }}
        />
      ) : null}
      {hasDueDateActions && hasPriorityActions ? prioritySelector : null}
      {!hasDueDateActions && hasPriorityActions ? prioritySelector : null}
    </div>
  ) : null;

  return (
    <div
      role="menu"
      className={`${menuWidthClass} ${menuRegionClassName} ${getTaskListContextMenuShellClassName(taskListPanelPopover)}`}
      style={surfacePresentationStyle}
    >
      {headerChrome}
      <div
        className={`task-context-window-body rounded-none px-0 ${
          showContextHeader ? "" : "pt-[5px]"
        } ${hasDeleteActions ? "" : "pb-0"}`}
        style={surfacePresentationStyle}
      >
       {hasMoveActions ? (
        <button
          ref={moveToMenuItemRef}
          type="button"
          role="menuitem"
          className={`${menuItemClassName} group cursor-pointer justify-between ${
            view === "moveTo" ? "tcm-menu-item--active" : ""
          }`}
          onMouseEnter={onMoveMouseEnter}
          onMouseLeave={onMoveMouseLeave}
          onClick={(event) => {
            event.stopPropagation();
            onOpenMoveMenu();
          }}
        >
          <span className={`${menuItemWithIconClassName} group`}>
     
            <span className={menuItemIconSlotClassName}>
              <LuListVideo
                className="tcm-icon size-[19px]! mb-[1.5px] dark:text-zinc-400"
                style={taskRowContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.icon350, {
                  ["--tcm-icon-hover" as string]: "var(--color-zinc-650)",
                })}
              />
            </span>
            <TaskContextMenuItemLabel className="text-[15px]" noHoverEmphasis>
              Move to
            </TaskContextMenuItemLabel>
          </span>
          {moveSubmenuSide === "left" ? (
            <BiChevronLeft
              className="tcm-icon size-5 shrink-0"
              style={taskRowContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.icon350)}
              aria-hidden
            />
          ) : (
            <BiChevronRight
              className="tcm-icon size-5 shrink-0"
              style={taskRowContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.icon350)}
              aria-hidden
            />
          )}
        </button>
      ) : null}
      {hasLabelActions ? (
        <button
          type="button"
          role="menuitem"
            className={`${menuItemClassName} group cursor-pointer`}
          onClick={(event) => {
            event.stopPropagation();
            onOpenLabelMenu();
          }}
        >
          <span className={menuItemWithIconClassName}>
            <span className={menuItemIconSlotClassName}>
              <LiaTagSolid
                className="tcm-icon size-[20px]! dark:text-zinc-400"
                style={taskRowContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.tagIcon)}
              />
            </span>
            <TaskContextMenuItemLabel className="text-[15px]">
              {task.labels.length > 0 ? "Labels" : "Add label"}
            </TaskContextMenuItemLabel>
          </span>
        </button>
      ) : null}

      {hasSubtaskActions ? (
        <button
          type="button"
          role="menuitem"
          className={`${menuItemClassName} group cursor-pointer`}
          onClick={(event) => {
            event.stopPropagation();
            onAddSubtask();
          }}
        >
          <span className={menuItemWithIconClassName}>
            <span className={menuItemIconSlotClassName}>
              <span
                className="tcm-icon flex items-center justify-center dark:text-zinc-400"
                style={taskRowContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.icon400)}
              >
                <TaskListSubtaskIcon className="size-[19px]!" />
              </span>
            </span>
            <TaskContextMenuItemLabel className="text-[15px]">
              Add subtask
            </TaskContextMenuItemLabel>
          </span>
        </button>
      ) : null}
      
      {hasImportantActions ? (
        <button
          type="button"
          role="menuitem"
          className={`${menuItemClassName} group cursor-pointer`}
          onClick={(event) => {
            event.stopPropagation();
            onToggleTaskImportant();
          }}
        >
          <span className={menuItemWithIconClassName}>
            <span className={menuItemIconSlot20ClassName}>
              <PiListStarThin
                className="tcm-icon size-[20px] dark:text-zinc-400"
                style={taskRowContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.icon500)}
              />
            </span>
            <TaskContextMenuItemLabel className="text-[15px]">
              {task.important ? "Remove from important" : "Mark as important"}
            </TaskContextMenuItemLabel>
          </span>
        </button>
      ) : null}
      {hasNoteActions ? (
        <button
          type="button"
          role="menuitem"
          className={`${menuItemClassName} group cursor-pointer`}
          onClick={(event) => {
            event.stopPropagation();
            onConvertTaskToNote();
          }}
        >
          <span className={menuItemWithIconClassName}>
            <span className={menuItemIconSlotClassName}>
              <PiNoteThin
                className="tcm-icon size-[19px]! dark:text-zinc-400"
                style={taskRowContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.icon600, {
                  transform: "scaleX(0.87)",
                })}
              />
            </span>
            <TaskContextMenuItemLabel className="text-[15px]">
              {task.isNote ? "Convert to Task" : "Convert to Note"}
            </TaskContextMenuItemLabel>
          </span>
        </button>
      ) : null}
      {hasDuplicateActions ? (
        <button
          type="button"
          role="menuitem"
          className={`${menuItemClassName} group cursor-pointer`}
          onClick={(event) => {
            event.stopPropagation();
            onDuplicateTask();
          }}
        >
          <span className={menuItemWithIconClassName}>
            <span className={menuItemIconSlotClassName}>
              <IoDuplicateOutline
                className="tcm-icon size-[15px] dark:text-zinc-400"
                style={taskRowContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.icon450)}
              />
            </span>
            <TaskContextMenuItemLabel className="text-[15px]">
              Duplicate
            </TaskContextMenuItemLabel>
          </span>
        </button>
      ) : null}
      {hasDownloadPdfActions && onDownloadPdf ? (
        <button
          type="button"
          role="menuitem"
          className={`${menuItemClassName} group cursor-pointer`}
          onClick={(event) => {
            event.stopPropagation();
            onDownloadPdf();
          }}
        >
          <span className={menuItemWithIconClassName}>
            <span className={menuItemIconSlotClassName}>
              <RiFilePdf2Line
                className="tcm-icon size-[16px] dark:text-zinc-400"
                style={taskRowContextMenuIconStyle(TASK_CONTEXT_MENU_COLORS.icon450)}
              />
            </span>
            <TaskContextMenuItemLabel className="text-[15px]">
              {downloadPdfLabel}
            </TaskContextMenuItemLabel>
          </span>
        </button>
      ) : null}
      </div>
      {hasDeleteActions ? (
        <div
          className="task-context-window-footer rounded-b-[26px]! px-0 pb-0"
          style={surfacePresentationStyle}
        >
          <div
            role="separator"
            className="task-list-context-menu-delete-divider border-t"
          />
          <button
            ref={deleteScopeAnchorRef}
            type="button"
            role="menuitem"
            className={`${deleteMenuItemClassName} group -ml-[3px] cursor-pointer`}
            style={taskContextMenuTextColor("deleteText")}
            onClick={(event) => {
              event.stopPropagation();
              if (onDeleteClick) {
                onDeleteClick();
                return;
              }
              onDeleteTask();
            }}
          >
            <span className={menuItemWithIconClassName}>
              <span className={deleteMenuItemIconSlotClassName}>
                <RiDeleteBinLine
                  className="tcm-icon !size-[18px] ml-[3px] mb-[2px] dark:text-red-400"
                  strokeWidth={0.2}
                  style={taskRowContextMenuDeleteIconStyle({
                    transform: "scaleX(0.87)",
                  })}
                />
              </span>
              <span className="text-[15px]">Delete</span>
            </span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function TaskRowContextMenu({
  task,
  view,
  lists,
  currentListId,
  moveQuery,
  availableLabels,
  assignedLabelIds,
  labelQuery,
  isLabelSubmitting = false,
  fixedPosition,
  onMoveQueryChange,
  onLabelQueryChange,
  onToggleLabelSelection,
  onCreateLabel,
  onClose,
  onToggleTaskImportant,
  onOpenLabelMenu,
  onOpenMoveMenu,
  onMoveTaskToList,
  onSetTaskDueDate,
  onClearTaskDueDate,
  onOpenCustomDatePicker,
  onSelectTaskPriority,
  onClearTaskPriority,
  onConvertTaskToNote,
  onAddSubtask,
  onDuplicateTask,
  onDeleteTask,
  recurrenceOccurrenceDateKey,
  onDeleteRecurringOccurrence,
  hasDownloadPdfActions = false,
  downloadPdfLabel = "Download PDF",
  onDownloadPdf,
  hasDueDateActions,
  hasPriorityActions,
  hasNoteActions,
  hasImportantActions,
  hasLabelActions,
  hasMoveActions,
  hasSubtaskActions,
  hasDuplicateActions,
  hasDeleteActions,
  dateShortcutVariant = "full",
  moveSubmenuPlacement = "auto",
  taskListPanelPopover = false,
  surfaceOverrides,
  motionOpen = true,
  onMotionExited,
}: TaskRowContextMenuProps & {
  motionOpen?: boolean;
  onMotionExited?: () => void;
}) {
  const surfacePresentationStyle = getTaskListContextMenuSurfacePresentationStyle(
    surfaceOverrides,
  );
  const deleteScopeAnchorRef = useRef<HTMLButtonElement>(null);
  const [recurringDeleteScopeOpen, setRecurringDeleteScopeOpen] =
    useState(false);
  const hasRecurringDeleteScope = Boolean(
    recurrenceOccurrenceDateKey &&
      onDeleteRecurringOccurrence &&
      parseRecurrenceRule(task.recurrenceRule),
  );

  function handleDeleteClick() {
    onClose();
    if (hasRecurringDeleteScope) {
      setRecurringDeleteScopeOpen(true);
      return;
    }
    onDeleteTask();
  }

  const [isMoveHoverPreviewOpen, setIsMoveHoverPreviewOpen] = useState(false);
  const [moveSubmenuSide, setMoveSubmenuSide] =
    useState<MoveSubmenuSide>("right");
  const moveHoverCloseTimerRef = useRef<number | null>(null);
  const moveFlyoutRowRef = useRef<HTMLDivElement>(null);
  const moveToMenuItemRef = useRef<HTMLButtonElement>(null);
  const [moveFlyoutAnchorTopPx, setMoveFlyoutAnchorTopPx] = useState<
    number | null
  >(null);

  const clearMoveHoverCloseTimer = () => {
    if (moveHoverCloseTimerRef.current !== null) {
      window.clearTimeout(moveHoverCloseTimerRef.current);
      moveHoverCloseTimerRef.current = null;
    }
  };

  const openMoveHoverPreview = () => {
    if (!hasMoveActions) return;

    clearMoveHoverCloseTimer();
    setIsMoveHoverPreviewOpen((current) => {
      if (!current) {
        onMoveQueryChange("");
      }
      return true;
    });
  };

  const scheduleCloseMoveHoverPreview = () => {
    clearMoveHoverCloseTimer();
    moveHoverCloseTimerRef.current = window.setTimeout(() => {
      moveHoverCloseTimerRef.current = null;
      setIsMoveHoverPreviewOpen(false);
    }, 120);
  };

  useEffect(() => {
    return () => {
      clearMoveHoverCloseTimer();
    };
  }, []);

  useEffect(() => {
    if (view !== "main") {
      setIsMoveHoverPreviewOpen(false);
    }
  }, [view]);

  const showMoveFlyout = view === "moveTo" || isMoveHoverPreviewOpen;

  const estimateMainMenuWidth =
    hasDueDateActions || hasPriorityActions ? 196 : 144;

  const updateMoveFlyoutAnchorTop = () => {
    if (!showMoveFlyout) {
      setMoveFlyoutAnchorTopPx(null);
      return;
    }

    const container = moveFlyoutRowRef.current;
    const moveItem = moveToMenuItemRef.current;
    if (!container || !moveItem) return;

    const containerRect = container.getBoundingClientRect();
    const itemRect = moveItem.getBoundingClientRect();
    setMoveFlyoutAnchorTopPx(
      itemRect.top - containerRect.top + itemRect.height / 2,
    );
  };

  const updateMoveSubmenuSide = () => {
    if (!showMoveFlyout) {
      setMoveSubmenuSide("right");
      return;
    }

    if (moveSubmenuPlacement === "left" || moveSubmenuPlacement === "right") {
      setMoveSubmenuSide(moveSubmenuPlacement);
      return;
    }

    const row = moveFlyoutRowRef.current;
    let anchorLeft = fixedPosition?.x ?? 0;
    let mainMenuWidth = estimateMainMenuWidth;

    if (row) {
      const mainMenu = row.querySelector(':scope > [role="menu"]');
      if (mainMenu instanceof HTMLElement) {
        mainMenuWidth = mainMenu.getBoundingClientRect().width;
      }
      anchorLeft = row.getBoundingClientRect().left;
    }

    setMoveSubmenuSide(resolveMoveFlyoutSide(anchorLeft, mainMenuWidth));
  };

  useLayoutEffect(() => {
    updateMoveSubmenuSide();
    updateMoveFlyoutAnchorTop();
  }, [
    estimateMainMenuWidth,
    fixedPosition?.x,
    fixedPosition?.y,
    fixedPosition?.bottom,
    hasDueDateActions,
    hasPriorityActions,
    hasMoveActions,
    showMoveFlyout,
    moveSubmenuPlacement,
    view,
  ]);

  useLayoutEffect(() => {
    if (!showMoveFlyout) return;

    updateMoveFlyoutAnchorTop();

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            updateMoveFlyoutAnchorTop();
            updateMoveSubmenuSide();
          })
        : null;

    const container = moveFlyoutRowRef.current;
    const moveItem = moveToMenuItemRef.current;
    if (container) resizeObserver?.observe(container);
    if (moveItem) resizeObserver?.observe(moveItem);

    const handleResize = () => {
      updateMoveSubmenuSide();
      updateMoveFlyoutAnchorTop();
    };
    window.addEventListener("resize", handleResize);
    window.addEventListener("scroll", handleResize, true);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scroll", handleResize, true);
    };
  }, [showMoveFlyout]);

  const mainMenuProps = {
    task,
    view: showMoveFlyout ? ("moveTo" as const) : view,
    moveSubmenuSide,
    hasImportantActions,
    hasPriorityActions,
    hasNoteActions,
    hasDueDateActions,
    hasLabelActions,
    hasMoveActions,
    hasSubtaskActions,
    hasDuplicateActions,
    hasDeleteActions,
    hasDownloadPdfActions,
    downloadPdfLabel,
    onDownloadPdf,
    onClose,
    onToggleTaskImportant,
    onOpenLabelMenu,
    onOpenMoveMenu,
    onMoveMouseEnter: openMoveHoverPreview,
    onMoveMouseLeave: scheduleCloseMoveHoverPreview,
    onSetTaskDueDate,
    onClearTaskDueDate,
    onOpenCustomDatePicker,
    onSelectTaskPriority,
    onClearTaskPriority,
    onConvertTaskToNote,
    onAddSubtask,
    onDuplicateTask,
    onDeleteTask,
    onDeleteClick: handleDeleteClick,
    deleteScopeAnchorRef,
    moveToMenuItemRef,
    dateShortcutVariant,
    taskListPanelPopover,
    surfacePresentationStyle,
  };

  const moveFlyoutAutoFocus = view === "moveTo";

  const moveFlyoutRow = (
    <div
      ref={moveFlyoutRowRef}
      className="relative"
      onMouseEnter={openMoveHoverPreview}
      onMouseLeave={scheduleCloseMoveHoverPreview}
    >
      <MainMenuItems {...mainMenuProps} />
      <div
        className="absolute z-10"
        style={{
          top: moveFlyoutAnchorTopPx ?? 0,
          transform: "translateY(-50%)",
          ...(moveSubmenuSide === "right"
            ? {
                left: `calc(100% + ${MOVE_FLYOUT_GAP_PX - MOVE_FLYOUT_SHIFT_TOWARD_MAIN_PX}px)`,
              }
            : {
                right: `calc(100% + ${MOVE_FLYOUT_GAP_PX - MOVE_FLYOUT_SHIFT_TOWARD_MAIN_PX}px)`,
              }),
        }}
        onMouseEnter={openMoveHoverPreview}
      >
        <TaskMoveToSelector
          lists={lists}
          currentListId={currentListId}
          query={moveQuery}
          onQueryChange={onMoveQueryChange}
          onSelectList={onMoveTaskToList}
          onCancel={onClose}
          autoFocus={moveFlyoutAutoFocus}
          tone="contextMenu"
          surface="taskListContextMenu"
          surfacePresentationStyle={surfacePresentationStyle}
          taskListPanelPopover={taskListPanelPopover}
        />
      </div>
    </div>
  );

  const fixedLeftOffset =
    fixedPosition && showMoveFlyout && moveSubmenuSide === "left"
      ? -(MOVE_FLYOUT_WIDTH_PX + MOVE_FLYOUT_GAP_PX)
      : 0;

  const menu = (
    <div
      className="task-list-context-menu"
      style={{ ...taskContextMenuSurfaceStyle, ...surfacePresentationStyle }}
    >
      {view === "main" && !showMoveFlyout && <MainMenuItems {...mainMenuProps} />}

      {view === "main" && showMoveFlyout ? moveFlyoutRow : null}

      {view === "moveTo" ? moveFlyoutRow : null}

      {view === "label" && (
        <TaskLabelSelector
          labels={availableLabels}
          assignedLabelIds={assignedLabelIds}
          query={labelQuery}
          isSubmitting={isLabelSubmitting}
          onQueryChange={onLabelQueryChange}
          onToggleLabel={onToggleLabelSelection}
          onCreateLabel={onCreateLabel}
          onCancel={onClose}
          tone="contextMenu"
        />
      )}
    </div>
  );

  const recurringDeleteScopePopover = (
    <CalendarRecurrenceScopePopover
      open={recurringDeleteScopeOpen}
      anchorRef={deleteScopeAnchorRef}
      title="Delete repeating task"
      primaryLabel="Delete this occurrence"
      secondaryLabel="Delete all repeating tasks"
      onPrimary={() => {
        setRecurringDeleteScopeOpen(false);
        if (recurrenceOccurrenceDateKey && onDeleteRecurringOccurrence) {
          void Promise.resolve(
            onDeleteRecurringOccurrence(recurrenceOccurrenceDateKey),
          );
        }
      }}
      onSecondary={() => {
        setRecurringDeleteScopeOpen(false);
        onDeleteTask();
      }}
      onDismiss={() => setRecurringDeleteScopeOpen(false)}
    />
  );

  if (fixedPosition) {
    return (
      <>
        <TaskRowMenuTransition
          open={motionOpen}
          onExited={onMotionExited}
          motionTransformOrigin="top left"
          className="fixed z-[100]"
          style={{
            left: fixedPosition.x + fixedLeftOffset,
            top: fixedPosition.y,
            bottom: fixedPosition.bottom,
          }}
        >
          {menu}
        </TaskRowMenuTransition>
        {recurringDeleteScopePopover}
      </>
    );
  }

  return (
    <>
      {menu}
      {recurringDeleteScopePopover}
    </>
  );
}
