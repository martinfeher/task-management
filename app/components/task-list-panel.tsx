"use client";

import {
  FormEvent,
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { TaskSetDateIcon } from "./task-set-date-icon";
import { BiChevronDown, BiSortAlt2 } from "react-icons/bi";
import {
  LuCalendarCheck2,
  LuCheck,
  LuMenu,
  LuPlus,
  LuX,
} from "react-icons/lu";
import { MdOutlineKeyboardDoubleArrowRight } from "react-icons/md";
import { createLabel, getLabels } from "@/app/actions/todo";
import { taskListTitleGradientTextStyle } from "@/lib/task-list-title-gradient";
import {
  TaskListTitleIcon,
  type TaskListTitleIconKind,
} from "./list-panel-title-icon";
import {
  blurTaskDatePickerDateInput,
  isTaskDatePickerDateInputFocused,
  TaskDatePicker,
} from "./task-date-picker";
import { TaskDatePickerMenuTransition } from "./task-date-picker-menu-transition";
import { TaskRowMenuTransition } from "./task-row-menu-transition";
import { useContextWindowShell } from "@/lib/use-context-window-shell";
import {
  armTaskDatePickerHoverDismiss,
  disarmTaskDatePickerHoverDismiss,
  TASK_DATE_PICKER_SURFACE_CLOSE_BUFFER_PX,
} from "@/lib/task-date-picker-hover-zone";
import { ConfirmModal } from "./confirm-modal";
import { TaskListCompletedSection } from "./task-list-completed-section";
import { TaskListTodayAnytimeDivider } from "./task-list-today-anytime-divider";
import {
  TaskListTaskRow,
  getTaskListItemDividerClass,
  getTaskRowLeftBorderClass,
  isTaskDatePickerTriggerElement,
  isTaskPriorityTriggerElement,
} from "./task-list-task-row";
import { TaskListBulkEditBar } from "./task-list-bulk-edit-bar";
import { TaskLabelSelector, type Label } from "./task-label-selector";
import { TaskPriorityMenu } from "./task-priority-menu";
import { FROSTED_POPOVER_SURFACE_CLASS } from "@/lib/frosted-popover-surface";
import { TaskPriorityFlagIcon } from "./task-priority-icon";
import {
  AddItemKindGlyphSwitch,
  AddItemKindWordSwitch,
  type AddItemKind,
} from "./add-item-kind-control";
import {
  TaskListEntityFilter,
  TaskListEntityFilterActiveChip,
  taskMatchesEntityScope,
  type TaskListEntityScope,
} from "./task-list-entity-filter";
import {
  TaskRowContextMenu,
} from "./task-row-context-menu";
import {
  TaskListSortMenu,
  TASK_LIST_SORT_MENU_MIN_WIDTH_PX,
  MANUAL_SORT_OPTION,
  describeSortOption,
  isManualSortOption,
  sortOptionsEqual,
  type SortDirection,
  type SortField,
  type GroupField,
  type SortMenuView,
  type SortOption,
} from "./task-list-sort-menu";
import { isTaskListSortGroupFlyoutElement } from "@/lib/task-list-sort-group-flyout";
import type { TaskListItem, TodoList, AddTaskOptions } from "./todo-app";
import type { TaskDueTime } from "@/lib/task-due-time";
import type { TaskRecurrenceRule } from "@/lib/task-recurrence";
import {
  buildNaturalLanguageTaskPreview,
  parseNaturalLanguageTask,
} from "@/lib/natural-language-task";
import { resolveCalendarSlotFromPoint } from "@/lib/calendar-drag";
import type { CalendarExternalDragTarget } from "@/lib/calendar-time-grid";
import {
  getSidebarListDropTargetKey,
  resolveSidebarListFromPoint,
  type SidebarListDragTarget,
} from "@/lib/sidebar-list-drag";
import { formatTodayTaskListHeaderDate } from "@/lib/date-format";
import { splitTodayDaySectionTasks } from "@/lib/today-view-tasks";
import { formatTaskDueDateLabel } from "@/lib/task-due-date";
import { openInNewTabFromClick } from "@/lib/open-in-new-tab";
import { buildTodoPath } from "@/lib/todo-routes";
import type { TaskPriorityLevel } from "@/lib/task-priority";
import {
  buildVisibleTasks,
  countIncompleteSubtasksByParentId,
  clampSubtaskKeepDropIndex,
  collectParentUpdates,
  getDragBlockIds,
  getDropIndicatorIndent,
  readSubtasksExpandedByTask,
  reorderVisibleTaskIds,
  resolveHierarchyDragIntent,
  resolveSubtasksExpandedState,
  saveSubtasksExpanded,
  SUBTASK_INDENT_PX,
  SUBTASK_ICON_INDENT_PX,
  SUBTASK_ROOT_LEFT_PX,
  type HierarchyDragIntent,
} from "@/lib/task-subtasks";
import {
  expandSectionReorderIds,
  getTaskDropIndex,
  getTaskRowElements,
  mergeReorderedPinnedTasks,
  mergeReorderedUnpinnedTasks,
} from "./task-reorder";
import {
  clearTaskListTitleEdit,
  closeTaskListPointerMenu,
  getTaskListPointerMenuSnapshot,
  openTaskListPointerMenu,
  shouldSuppressTaskListPointerMenuClose,
  stashTaskListTitleEdit,
  updateTaskListPointerMenu,
  useTaskListPointerMenu,
  useTaskListTitleEditSession,
  type TaskListPointerContextMenuState,
} from "@/lib/task-list-interaction-store";
import { useTaskListBackground } from "@/lib/task-list-background";
import { LiaTagSolid } from "react-icons/lia";
import { computeAnchoredMenuPosition } from "@/lib/anchored-menu-position";
import {
  formatRecentEditTime,
  getContentEditedAtMs,
  getRecentEditGroupLabel,
} from "@/lib/recent-edits";
import { useTimeFormatPreference } from "@/lib/time-format-settings";

const RECENT_EDITS_ENTITY_SCOPE_STORAGE_KEY = "todolist.allViewEntityScope";

function readRecentEditsEntityScope(): TaskListEntityScope {
  if (typeof window === "undefined") return "all";
  const stored = window.localStorage.getItem(
    RECENT_EDITS_ENTITY_SCOPE_STORAGE_KEY,
  );
  return stored === "notes" || stored === "tasks" ? stored : "all";
}

export const TASK_LIST_PANEL_DEFAULT_WIDTH = 520;
export const TASK_LIST_PANEL_NARROW_DEFAULT_WIDTH = 346;
export const TASK_LIST_PANEL_AUTO_EXPAND_MAX_WIDTH = 620;
export const TASK_LIST_PANEL_MIN_WIDTH = 346;

export function resolveTaskListPanelDefaultWidth(isNarrowDesktop: boolean) {
  return isNarrowDesktop
    ? TASK_LIST_PANEL_NARROW_DEFAULT_WIDTH
    : TASK_LIST_PANEL_DEFAULT_WIDTH;
}

const TASK_LIST_TITLE_ICON_BASE_CLASS = "shrink-0";
const TASK_LIST_PANEL_HEADER_ROW_HEIGHT_CLASS = "h-[29px]";

function getTaskListTitleIconClassName(kind: TaskListTitleIconKind) {
  if (kind === "label") {
    return `${TASK_LIST_TITLE_ICON_BASE_CLASS} size-[16px] text-[#d4d4ea]`;
  }

  if (kind === "today") {
    return `${TASK_LIST_TITLE_ICON_BASE_CLASS} size-[20px] text-[#70757a]!`;
  }

  return `${TASK_LIST_TITLE_ICON_BASE_CLASS} size-[16px] text-[#C3C3C6]!`;
}

function measureTaskListTruncationOverflow(root: HTMLElement | null) {
  if (!root) return 0;

  let maxOverflow = 0;
  root.querySelectorAll<HTMLElement>("[data-task-truncate-measure]").forEach((el) => {
    const overflow = el.scrollWidth - el.clientWidth;
    if (overflow > maxOverflow) {
      maxOverflow = overflow;
    }
  });

  return maxOverflow;
}

type SortOrderHistoryEntry = {
  activeSort: SortOption | null;
  pinnedIds: string[];
  unpinnedIds: string[];
};

const MAX_SORT_ORDER_HISTORY = 50;

type DropIndicatorState = {
  top: number;
  section: "pinned" | "unpinned";
  indent: number;
};

type TaskDragState = {
  sourceRow: HTMLElement;
  captureTarget: HTMLElement;
  sourceIndex: number;
  dropIndex: number;
  sourceTaskId: string;
  sourceTaskName: string;
  taskIds: string[];
  blockIds: string[];
  pointerId: number;
  section: "pinned" | "unpinned";
  hierarchyIntent: HierarchyDragIntent;
  sourceParentId: string | null;
  lastPointerX: number;
  lastPointerY: number;
  startClientX: number;
  startClientY: number;
  rowHeight: number;
  appliedNestSignal: number | null;
  lastCalendarDropTargetKey: string | null;
  lastSidebarListDropTargetKey: string | null;
  dragGhost: HTMLElement | null;
  ghostPointerOffsetX: number;
  ghostPointerOffsetY: number;
};

const NEST_SIGNAL_OFFSET_PX = 15;
const TASK_LIST_DRAG_SOURCE_CLASS = "task-row-list-drag-source";
const TASK_LIST_DRAG_GHOST_CLASS = "task-row-drag-ghost";
const TASK_LIST_DROP_INDICATOR_COLOR = "#00a239";

function TaskListDropIndicator({
  top,
  left,
}: {
  top: number;
  left: number;
}) {
  return (
    <div
      className="pointer-events-none absolute right-4 z-20 flex items-center"
      style={{ top, left }}
    >
      <div
        className="size-[7px] shrink-0 rounded-full bg-transparent box-border"
        style={{ border: `2px solid ${TASK_LIST_DROP_INDICATOR_COLOR}` }}
        aria-hidden="true"
      />
      <div
        className="h-[2px] flex-1"
        style={{ backgroundColor: TASK_LIST_DROP_INDICATOR_COLOR }}
      />
    </div>
  );
}

function getCalendarDropTargetKey(
  target: CalendarExternalDragTarget | null,
): string | null {
  if (!target) return null;

  return `${target.dateKey}:${target.dueTimeMinutes ?? "allday"}:${target.taskId}`;
}

function createTaskDragGhost(sourceRow: HTMLElement) {
  const rect = sourceRow.getBoundingClientRect();
  const ghost = sourceRow.cloneNode(true) as HTMLElement;
  ghost.setAttribute("aria-hidden", "true");
  ghost.classList.add(TASK_LIST_DRAG_GHOST_CLASS);
  ghost.style.width = `${rect.width}px`;
  ghost.style.left = `${rect.left}px`;
  ghost.style.top = `${rect.top}px`;
  document.body.appendChild(ghost);
  return ghost;
}

function updateTaskDragGhostPosition(
  ghost: HTMLElement,
  clientX: number,
  clientY: number,
  offsetX: number,
  offsetY: number,
  nestOffsetX: number,
) {
  ghost.style.left = `${clientX - offsetX}px`;
  ghost.style.top = `${clientY - offsetY}px`;
  ghost.style.transform = nestOffsetX ? `translateX(${nestOffsetX}px)` : "";
}

function removeTaskDragGhost(dragState: TaskDragState) {
  dragState.dragGhost?.remove();
  dragState.dragGhost = null;
}

function clearListDragVisuals(dragState: TaskDragState) {
  removeTaskDragGhost(dragState);
  dragState.sourceRow.classList.remove(TASK_LIST_DRAG_SOURCE_CLASS);
  dragState.sourceRow.style.transform = "";
  dragState.sourceRow.style.translate = "";
  dragState.sourceRow.style.scale = "";
}

function ensureListDragVisuals(
  dragState: TaskDragState,
  clientX: number,
  clientY: number,
) {
  dragState.sourceRow.classList.remove(
    "task-row-dragging",
    "task-row-calendar-drag-source",
    "task-row-sidebar-drag-source",
  );

  if (!dragState.dragGhost) {
    const rect = dragState.sourceRow.getBoundingClientRect();
    dragState.ghostPointerOffsetX = clientX - rect.left;
    dragState.ghostPointerOffsetY = clientY - rect.top;
    dragState.dragGhost = createTaskDragGhost(dragState.sourceRow);
  }

  dragState.sourceRow.classList.add(TASK_LIST_DRAG_SOURCE_CLASS);
  dragState.sourceRow.style.transform = "";
  dragState.sourceRow.style.translate = "";
  dragState.sourceRow.style.scale = "";
}

function shouldIgnoreAddTaskShortcut(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;

  if (target.closest("[data-task-details-panel]")) {
    return false;
  }

  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.isContentEditable
  );
}

function shouldIgnoreListSortShortcut(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return true;

  if (target.closest("[data-task-details-panel]")) {
    return true;
  }

  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.isContentEditable
  );
}

const ROW_DRAG_THRESHOLD_PX = 5;

function shouldStartRowDrag(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return true;

  return !target.closest(
    "input, button, textarea, select, a, [role='menu'], [role='menuitem'], [role='checkbox'], .checkbox-wrapper-29, label.checkbox, .task-animated-check-root .check-control",
  );
}

function trySetPointerCapture(target: HTMLElement, pointerId: number) {
  if (!target.isConnected) return false;

  try {
    if (!target.hasPointerCapture(pointerId)) {
      target.setPointerCapture(pointerId);
    }
    return true;
  } catch {
    return false;
  }
}

function tryReleasePointerCapture(target: HTMLElement, pointerId: number) {
  if (!target.isConnected) return;

  try {
    if (target.hasPointerCapture(pointerId)) {
      target.releasePointerCapture(pointerId);
    }
  } catch {
    // Ignore release failures during teardown.
  }
}

function getDueDateTimestamp(dueDate: string | null) {
  if (!dueDate) return null;

  const date = new Date(dueDate);
  return Number.isNaN(date.getTime()) ? null : date.getTime();
}

function compareTaskNames(a: TaskListItem, b: TaskListItem) {
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
}

function getDueDayTimestamp(dueDate: string | null) {
  const timestamp = getDueDateTimestamp(dueDate);
  if (timestamp === null) return null;

  const day = new Date(timestamp);
  day.setHours(0, 0, 0, 0);
  return day.getTime();
}

/** Compares two tasks by their group bucket (0 when in the same group). */
function compareTaskGroups(
  a: TaskListItem,
  b: TaskListItem,
  group: GroupField,
) {
  switch (group) {
    case "kindNotes":
    case "kindTasks": {
      const aRank = a.isNote ? 0 : 1;
      const bRank = b.isNote ? 0 : 1;
      return group === "kindNotes" ? aRank - bRank : bRank - aRank;
    }
    case "list":
      return (a.listName ?? "").localeCompare(b.listName ?? "", undefined, {
        sensitivity: "base",
      });
    case "priority": {
      const priorityRank = (priority: number | null | undefined) =>
        priority === null || priority === undefined ? 99 : priority;
      return priorityRank(a.priority) - priorityRank(b.priority);
    }
    case "groupDate": {
      const aDay = getDueDayTimestamp(a.dueDate);
      const bDay = getDueDayTimestamp(b.dueDate);
      if (aDay === null && bDay === null) return 0;
      if (aDay === null) return 1;
      if (bDay === null) return -1;
      return aDay - bDay;
    }
    default:
      return 0;
  }
}

function compareTaskSortField(
  a: TaskListItem,
  b: TaskListItem,
  field: SortField,
  direction: SortDirection,
) {
  if (field === "manual") {
    return 0;
  }

  if (field === "title") {
    const comparison = compareTaskNames(a, b);
    return direction === "asc" ? comparison : -comparison;
  }

  const aDate = getDueDateTimestamp(a.dueDate);
  const bDate = getDueDateTimestamp(b.dueDate);

  if (aDate === null && bDate === null) return compareTaskNames(a, b);
  if (aDate === null) return direction === "asc" ? 1 : -1;
  if (bDate === null) return direction === "asc" ? -1 : 1;

  const comparison = aDate - bDate;
  if (comparison !== 0) {
    return direction === "asc" ? comparison : -comparison;
  }

  return compareTaskNames(a, b);
}

function sortTasks(tasks: TaskListItem[], option: SortOption) {
  if (isManualSortOption(option)) {
    return [...tasks];
  }

  const sorted = [...tasks];

  sorted.sort((a, b) => {
    const groupComparison = compareTaskGroups(a, b, option.group);
    if (groupComparison !== 0) return groupComparison;

    return compareTaskSortField(a, b, option.field, option.direction);
  });

  return sorted;
}

const TASK_ROW_CONTEXT_MENU_WIDTH = 220;
const TASK_ROW_CONTEXT_MENU_HEIGHT = 350;
/** Tallest the row menu gets; decides whether it opens below or above its icon. */
const TASK_ROW_MENU_ANCHOR_HEIGHT = 420;
const ADD_TASK_METADATA_MENU_HOVER_CLOSE_MS = 120;
/** Extra grace time for the priority hover menu (bridge gap + avoid open/close flicker). */
const TASK_ROW_PRIORITY_MENU_HOVER_CLOSE_MS = 220;
/** Delay before hover-preview opens row metadata menus (date, label, priority, ⋮). */
const TASK_ROW_METADATA_MENU_HOVER_OPEN_MS = 100;
/** Horizontal nudge (px, to the right) of the three-dots menu from its anchor. */
const TASK_ROW_MENU_OFFSET_X = 18;

function clampPointerContextMenuPosition(x: number, y: number) {
  if (typeof window === "undefined") {
    return { x, y };
  }

  return {
    x: Math.min(
      Math.max(8, x),
      window.innerWidth - TASK_ROW_CONTEXT_MENU_WIDTH - 8,
    ),
    y: Math.min(
      Math.max(8, y),
      window.innerHeight - TASK_ROW_CONTEXT_MENU_HEIGHT - 8,
    ),
  };
}

/** Directly under the three-dots icon, or directly over it when there is no room below. */
function computeTaskRowMenuAnchorPosition(anchor: HTMLElement) {
  const position = computeAnchoredMenuPosition(anchor.getBoundingClientRect(), {
    menuWidth: TASK_ROW_CONTEXT_MENU_WIDTH,
    menuHeight: TASK_ROW_MENU_ANCHOR_HEIGHT,
    gap: 4,
    align: "right",
    offsetX: TASK_ROW_MENU_OFFSET_X,
  });

  return { x: position.left, y: position.top, bottom: position.bottom };
}

type TaskListPanelProps = {
  title: string | null;
  titleIconKind?: TaskListTitleIconKind | null;
  viewResetKey: string;
  tasks: TaskListItem[];
  /** Past-due tasks for the Today view (rendered above today-due tasks). */
  overdueTasks?: TaskListItem[];
  completedTasks?: TaskListItem[];
  lists: TodoList[];
  moveTargetLists?: TodoList[];
  getTaskSourceListId?: (
    taskId: string,
    fallbackListId: string | null,
  ) => string | null;
  completingTaskIds: Set<string>;
  completingWithoutBackgroundTaskIds?: Set<string>;
  checkAnimatingTaskIds?: Set<string>;
  selectedTaskId: string | null;
  scrollSelectedTaskIntoViewRequest?: number;
  expanded?: boolean;
  panelWidth?: number;
  panelMaxWidth?: number;
  defaultPanelWidth?: number;
  autoExpandMaxWidth?: number;
  onAutoExpandWidth?: (width: number) => void;
  embedded?: boolean;
  showHeader?: boolean;
  showSortButton?: boolean;
  showAddTask?: boolean;
  /**
   * "All" view: items are already ordered by last title / content edit.
   * Shows date group headings, an "edited …" subline and the All / Notes /
   * Tasks filter (remembered between visits).
   */
  recentEditsView?: boolean;
  isLabelFilter?: boolean;
  preselectedLabelId?: string | null;
  preselectedLabelName?: string | null;
  listId?: string | null;
  defaultCreateAsNote?: boolean;
  onAddTask: (name: string, options?: AddTaskOptions) => void | Promise<void>;
  onToggleTask: (taskId: string) => void;
  onSelectTask: (taskId: string) => void | Promise<void>;
  onSelectTaskQuiet?: (taskId: string) => void | Promise<void>;
  onSelectTaskImmediate?: (taskId: string) => void;
  onListTitleEditStart?: () => void;
  onListTitleEditEnd?: () => void;
  onRenameTask: (taskId: string, name: string) => void;
  onTaskNameChange?: (taskId: string, name: string) => void;
  onReorderTasks?: (
    listId: string,
    taskIds: string[],
    section: "pinned" | "unpinned",
    parentUpdates?: Array<{ taskId: string; parentId: string | null }>,
  ) => void;
  onSetTaskDueDate?: (taskId: string, dateValue: string | null) => void;
  /** Moves a task’s due date to today (preserves due time when set). */
  onRescheduleTaskToToday?: (taskId: string) => void;
  onSetTaskDueTime?: (taskId: string, dueTime: TaskDueTime) => void;
  onSetTaskRecurrence?: (
    taskId: string,
    rule: TaskRecurrenceRule | null,
  ) => void | Promise<void>;
  onSetTaskPriority?: (taskId: string, priority: number | null) => void;
  onSetTaskPinned?: (taskId: string, pinned: boolean) => void;
  onSetTaskImportant?: (taskId: string, important: boolean) => void;
  onConvertTaskToNote?: (taskId: string) => void | Promise<void>;
  onAddSubtask?: (taskId: string) => TaskListItem | null | Promise<TaskListItem | null>;
  onDuplicateTask?: (
    taskId: string,
    options?: { insertAfterTaskId?: string | null },
  ) => void | Promise<void>;
  onDeleteTask?: (taskId: string) => void | Promise<void>;
  onPermanentDeleteTask?: (taskId: string) => void | Promise<void>;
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
  showListCalendarButton?: boolean;
  isListCalendarOpen?: boolean;
  isListCalendarPreview?: boolean;
  listCalendarShowingDetails?: boolean;
  listCalendarButtonRef?: RefObject<HTMLButtonElement | null>;
  onListCalendarClick?: () => void;
  onListCalendarHoverStart?: () => void;
  onListCalendarHoverEnd?: () => void;
  enableCalendarDragDrop?: boolean;
  onCalendarDropTargetChange?: (target: CalendarExternalDragTarget | null) => void;
  onSidebarListDropTargetChange?: (target: SidebarListDragTarget | null) => void;
  isListHovered?: boolean;
  onPanelMouseEnter?: () => void;
  showSidebarMenu?: boolean;
  onOpenSidebar?: () => void;
  subtasksEnabled?: boolean;
};

export function TaskListPanel({
  title,
  titleIconKind = null,
  viewResetKey,
  tasks,
  overdueTasks = [],
  completedTasks = [],
  lists,
  moveTargetLists = lists,
  getTaskSourceListId,
  completingTaskIds,
  completingWithoutBackgroundTaskIds,
  checkAnimatingTaskIds,
  selectedTaskId,
  scrollSelectedTaskIntoViewRequest = 0,
  expanded = false,
  panelWidth,
  panelMaxWidth,
  defaultPanelWidth = TASK_LIST_PANEL_DEFAULT_WIDTH,
  autoExpandMaxWidth = TASK_LIST_PANEL_AUTO_EXPAND_MAX_WIDTH,
  onAutoExpandWidth,
  embedded = false,
  showHeader = true,
  showSortButton = true,
  showAddTask = false,
  recentEditsView = false,
  isLabelFilter = false,
  preselectedLabelId = null,
  preselectedLabelName = null,
  listId = null,
  defaultCreateAsNote = false,
  onAddTask,
  onToggleTask,
  onSelectTask,
  onSelectTaskQuiet,
  onSelectTaskImmediate,
  onListTitleEditStart,
  onListTitleEditEnd,
  onRenameTask,
  onTaskNameChange,
  onReorderTasks,
  onSetTaskDueDate,
  onRescheduleTaskToToday,
  onSetTaskDueTime,
  onSetTaskRecurrence,
  onSetTaskPriority,
  onSetTaskPinned,
  onSetTaskImportant,
  onConvertTaskToNote,
  onAddSubtask,
  onDuplicateTask,
  onDeleteTask,
  onPermanentDeleteTask,
  onToggleTaskLabel,
  onLabelsChanged,
  onMoveTaskToList,
  showListCalendarButton = false,
  isListCalendarOpen = false,
  isListCalendarPreview = false,
  listCalendarShowingDetails = false,
  listCalendarButtonRef,
  onListCalendarClick,
  onListCalendarHoverStart,
  onListCalendarHoverEnd,
  enableCalendarDragDrop = false,
  onCalendarDropTargetChange,
  onSidebarListDropTargetChange,
  isListHovered = false,
  onPanelMouseEnter,
  showSidebarMenu = false,
  onOpenSidebar,
  subtasksEnabled = false,
}: TaskListPanelProps) {
  const { presentation: taskListBackground } = useTaskListBackground();
  const isListCalendarToggleActive =
    (isListCalendarOpen && !listCalendarShowingDetails) || isListCalendarPreview;
  const [newTaskName, setNewTaskName] = useState("");
  const defaultAddItemKind = useMemo(() => {
    const createAsNote =
      defaultCreateAsNote ||
      (listId
        ? Boolean(lists.find((item) => item.id === listId)?.defaultCreateAsNote)
        : title
          ? Boolean(
              lists.find((item) => item.name === title)?.defaultCreateAsNote,
            )
          : false);

    return createAsNote ? "note" : "task";
  }, [defaultCreateAsNote, listId, lists, title]);
  const [addItemKind, setAddItemKind] = useState<AddItemKind>("task");

  useEffect(() => {
    setAddItemKind(defaultAddItemKind);
  }, [defaultAddItemKind]);

  const newTaskParsed = useMemo(() => {
    if (!newTaskName.trim()) return null;
    return parseNaturalLanguageTask(newTaskName, { lists });
  }, [lists, newTaskName]);
  const newTaskParsePreview = useMemo(() => {
    if (!newTaskParsed) return null;
    return buildNaturalLanguageTaskPreview(newTaskName, newTaskParsed);
  }, [newTaskName, newTaskParsed]);
  const canSubmitNewTask = Boolean(newTaskParsed?.name.trim());
  const [newTaskDueDate, setNewTaskDueDate] = useState<string | null>(null);
  const [newTaskDueTime, setNewTaskDueTime] = useState<TaskDueTime | null>(null);
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriorityLevel | null>(
    null,
  );
  const [addTaskLabelIds, setAddTaskLabelIds] = useState<string[]>([]);
  const [addTaskAvailableLabels, setAddTaskAvailableLabels] = useState<Label[]>(
    [],
  );
  const parsedAddTaskLabelId = useMemo(() => {
    const labelName = newTaskParsed?.label;
    if (!labelName) return null;

    const lowered = labelName.toLowerCase();
    return (
      addTaskAvailableLabels.find((item) => item.label.toLowerCase() === lowered)
        ?.id ?? null
    );
  }, [addTaskAvailableLabels, newTaskParsed?.label]);
  const effectiveNewTaskDueDate =
    newTaskDueDate ?? newTaskParsed?.dueDate ?? null;
  const effectiveNewTaskDueTime =
    newTaskDueTime ?? newTaskParsed?.dueTime ?? null;
  const effectiveNewTaskPriority =
    newTaskPriority ?? newTaskParsed?.priority ?? null;
  const hasEffectiveAddTaskLabel =
    addTaskLabelIds.length > 0 || parsedAddTaskLabelId !== null;
  const [addTaskLabelQuery, setAddTaskLabelQuery] = useState("");
  const [isAddTaskLabelSubmitting, setIsAddTaskLabelSubmitting] =
    useState(false);
  const [isAddTaskDatePickerOpen, setIsAddTaskDatePickerOpen] = useState(false);
  const [isAddTaskDatePickerShellMounted, setIsAddTaskDatePickerShellMounted] =
    useState(false);
  const [isAddTaskLabelMenuOpen, setIsAddTaskLabelMenuOpen] = useState(false);
  const [isAddTaskPriorityMenuOpen, setIsAddTaskPriorityMenuOpen] =
    useState(false);
  const [isAddTaskFormResetting, setIsAddTaskFormResetting] = useState(false);
  const [addTaskRefocusRequest, setAddTaskRefocusRequest] = useState(0);
  const [subtasksExpandedByTaskId, setSubtasksExpandedByTaskId] = useState<
    Record<string, boolean>
  >(() => readSubtasksExpandedByTask());
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [isKeyboardNavigating, setIsKeyboardNavigating] = useState(false);
  const [selectAllTitleEditTaskId, setSelectAllTitleEditTaskId] = useState<
    string | null
  >(null);
  const [titleDraft, setTitleDraft] = useState("");
  const titleDraftRef = useRef(titleDraft);
  titleDraftRef.current = titleDraft;
  const [orderedTasks, setOrderedTasks] = useState(tasks);
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const [sortMenuView, setSortMenuView] = useState<SortMenuView>("main");
  const [activeSort, setActiveSort] = useState<SortOption | null>(null);
  const sortUndoStackRef = useRef<SortOrderHistoryEntry[]>([]);
  const sortRedoStackRef = useRef<SortOrderHistoryEntry[]>([]);
  const orderedTasksRef = useRef(orderedTasks);
  orderedTasksRef.current = orderedTasks;
  const activeSortRef = useRef(activeSort);
  activeSortRef.current = activeSort;
  const [isCompletedOpen, setIsCompletedOpen] = useState(true);
  const [pendingCompletedPermanentDelete, setPendingCompletedPermanentDelete] =
    useState<{ id: string; name: string } | null>(null);
  const [isTodayOverdueExpanded, setIsTodayOverdueExpanded] = useState(true);
  const [bulkSelectedTaskIds, setBulkSelectedTaskIds] = useState<string[]>([]);
  const bulkRangeAnchorIdRef = useRef<string | null>(null);
  const [entityScope, setEntityScope] = useState<TaskListEntityScope>("all");
  const { timeFormatPreference } = useTimeFormatPreference();
  const [openDatePickerTaskId, setOpenDatePickerTaskId] = useState<string | null>(
    null,
  );
  const [openMenuTaskId, setOpenMenuTaskId] = useState<string | null>(null);
  const [openLabelMenuTaskId, setOpenLabelMenuTaskId] = useState<string | null>(
    null,
  );
  const [openMoveMenuTaskId, setOpenMoveMenuTaskId] = useState<string | null>(
    null,
  );
  const [openPriorityMenuTaskId, setOpenPriorityMenuTaskId] = useState<
    string | null
  >(null);
  const [moveQuery, setMoveQuery] = useState("");
  const [availableLabels, setAvailableLabels] = useState<Label[]>([]);
  const [assignedLabelIds, setAssignedLabelIds] = useState<string[]>([]);
  const [labelQuery, setLabelQuery] = useState("");
  const [isLabelSubmitting, setIsLabelSubmitting] = useState(false);
  const pointerContextMenu = useTaskListPointerMenu();
  const pointerMenuShell = useContextWindowShell(pointerContextMenu !== null);
  const addTaskLabelMenuShell = useContextWindowShell(isAddTaskLabelMenuOpen);
  const addTaskPriorityMenuShell = useContextWindowShell(
    isAddTaskPriorityMenuOpen,
  );
  const lastPointerContextMenuRef = useRef(pointerContextMenu);
  if (pointerContextMenu) {
    lastPointerContextMenuRef.current = pointerContextMenu;
  }
  const titleEditSession = useTaskListTitleEditSession();
  const [dropIndicator, setDropIndicator] = useState<DropIndicatorState | null>(
    null,
  );

  const activeLabelMenuTaskId =
    openLabelMenuTaskId ??
    (pointerContextMenu?.view === "label" ? pointerContextMenu.taskId : null);

  useEffect(() => {
    if (!activeLabelMenuTaskId) return;

    let cancelled = false;

    void getLabels()
      .then((tags) => {
        if (!cancelled) {
          setAvailableLabels(tags);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAvailableLabels([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeLabelMenuTaskId]);

  useEffect(() => {
    if (!activeLabelMenuTaskId) return;

    const task = orderedTasks.find((item) => item.id === activeLabelMenuTaskId);
    if (!task) return;

    setAssignedLabelIds(task.labels.map((tag) => tag.id));
  }, [activeLabelMenuTaskId]);
  const addTaskFormRef = useRef<HTMLFormElement>(null);
  const addTaskDateMenuRef = useRef<HTMLDivElement>(null);
  const addTaskDatePickerRef = useRef<HTMLDivElement>(null);
  const addTaskLabelMenuRef = useRef<HTMLDivElement>(null);
  const addTaskPriorityMenuRef = useRef<HTMLDivElement>(null);
  const addTaskKindMenuRef = useRef<HTMLDivElement>(null);
  const addTaskDateMenuCloseTimerRef = useRef<number | null>(null);
  const addTaskLabelMenuCloseTimerRef = useRef<number | null>(null);
  const addTaskPriorityMenuCloseTimerRef = useRef<number | null>(null);
  const taskRowDateMenuCloseTimerRef = useRef<number | null>(null);
  const taskRowLabelMenuCloseTimerRef = useRef<number | null>(null);
  const taskRowPriorityMenuCloseTimerRef = useRef<number | null>(null);
  const taskRowMenuCloseTimerRef = useRef<number | null>(null);
  const taskRowDateMenuOpenTimerRef = useRef<number | null>(null);
  const taskRowLabelMenuOpenTimerRef = useRef<number | null>(null);
  const taskRowPriorityMenuOpenTimerRef = useRef<number | null>(null);
  const taskRowMenuOpenTimerRef = useRef<number | null>(null);
  /** Task whose three-dots menu was opened by hover and not yet pinned by a click. */
  const hoverOpenedTaskRowMenuTaskIdRef = useRef<string | null>(null);
  const isTaskListDateInputFocusedRef = useRef(false);
  const isAddTaskDatePickerOpenRef = useRef(false);
  const keepAddTaskOpenRef = useRef(false);
  const isAddTaskFormResettingRef = useRef(false);
  const addTaskRefocusClearTimerRef = useRef<number | null>(null);
  const addTaskSubmitInFlightRef = useRef(false);
  const titleEditReadyRef = useRef(false);
  const editingTaskIdRef = useRef<string | null>(null);
  editingTaskIdRef.current = editingTaskId;
  const newTaskInputRef = useRef<HTMLInputElement>(null);
  const titleEditIdleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const sortMenuRef = useRef<HTMLDivElement>(null);
  const taskDateMenuRef = useRef<HTMLDivElement>(null);
  const taskLabelMenuRef = useRef<HTMLDivElement>(null);
  const taskPriorityMenuRef = useRef<HTMLDivElement>(null);
  const taskContextMenuRef = useRef<HTMLDivElement>(null);
  const pointerContextMenuRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const pinnedListRef = useRef<HTMLUListElement>(null);
  const taskListScrollRef = useRef<HTMLDivElement>(null);
  const [hasTaskListVerticalScrollbar, setHasTaskListVerticalScrollbar] =
    useState(false);
  const [embeddedAutoWidth, setEmbeddedAutoWidth] = useState(
    TASK_LIST_PANEL_DEFAULT_WIDTH,
  );
  const autoExpandViewKeyRef = useRef<string | null>(null);
  const dragStateRef = useRef<TaskDragState | null>(null);
  const suppressRowClickRef = useRef(false);
  const selectedTaskIdRef = useRef(selectedTaskId);
  selectedTaskIdRef.current = selectedTaskId;

  const canReorder = showAddTask && Boolean(listId && onReorderTasks);
  const enableSidebarListDragDrop =
    Boolean(onMoveTaskToList) && lists.length > 1;

  const pinnedTasks = useMemo(
    () =>
      showAddTask ? orderedTasks.filter((task) => Boolean(task.pinned)) : [],
    [orderedTasks, showAddTask],
  );

  const listTasks = useMemo(
    () =>
      showAddTask
        ? orderedTasks.filter((task) => !Boolean(task.pinned))
        : orderedTasks,
    [orderedTasks, showAddTask],
  );

  const subtaskCountByParentId = useMemo(
    () => countIncompleteSubtasksByParentId(orderedTasks),
    [orderedTasks],
  );

  const collapsedSubtasksParentIds = useMemo(() => {
    const collapsed = new Set<string>();
    if (!subtasksEnabled) return collapsed;

    for (const [parentId, count] of subtaskCountByParentId) {
      const expanded = resolveSubtasksExpandedState(
        parentId,
        count,
        subtasksExpandedByTaskId,
      );
      if (!expanded) {
        collapsed.add(parentId);
      }
    }

    return collapsed;
  }, [subtaskCountByParentId, subtasksEnabled, subtasksExpandedByTaskId]);

  const toggleSubtasksExpanded = useCallback(
    (taskId: string, subtaskCount: number) => {
      setSubtasksExpandedByTaskId((current) => {
        const expanded = resolveSubtasksExpandedState(
          taskId,
          subtaskCount,
          current,
        );
        const nextExpanded = !expanded;
        saveSubtasksExpanded(taskId, nextExpanded);
        return { ...current, [taskId]: nextExpanded };
      });
    },
    [],
  );

  const pinnedVisibleTasks = useMemo(
    () => {
      if (subtasksEnabled) {
        return buildVisibleTasks(
          orderedTasks,
          true,
          true,
          collapsedSubtasksParentIds,
        );
      }

      return canReorder
        ? buildVisibleTasks(orderedTasks, true, false)
        : pinnedTasks.map((task) => ({ ...task, depth: 0 }));
    },
    [
      canReorder,
      collapsedSubtasksParentIds,
      orderedTasks,
      pinnedTasks,
      subtasksEnabled,
    ],
  );

  const unpinnedVisibleTasks = useMemo(
    () => {
      if (subtasksEnabled) {
        return buildVisibleTasks(
          orderedTasks,
          false,
          true,
          collapsedSubtasksParentIds,
        );
      }

      return canReorder
        ? buildVisibleTasks(orderedTasks, false, false)
        : listTasks.map((task) => ({ ...task, depth: 0 }));
    },
    [
      canReorder,
      collapsedSubtasksParentIds,
      listTasks,
      orderedTasks,
      subtasksEnabled,
    ],
  );

  const overdueVisibleTasks = useMemo(() => {
    if (overdueTasks.length === 0) return [];

    if (subtasksEnabled) {
      return buildVisibleTasks(
        overdueTasks,
        false,
        true,
        collapsedSubtasksParentIds,
      );
    }

    return overdueTasks.map((task) => ({ ...task, depth: 0 }));
  }, [collapsedSubtasksParentIds, overdueTasks, subtasksEnabled]);

  const tasksById = useMemo(
    () =>
      new Map(
        [...overdueTasks, ...orderedTasks].map((task) => [task.id, task]),
      ),
    [orderedTasks, overdueTasks],
  );

  const showEntityFilter = useMemo(() => {
    const scopedTasks = [...overdueTasks, ...orderedTasks];
    if (scopedTasks.length === 0) return false;
    if (recentEditsView) return true;

    const hasIncompleteNote = scopedTasks.some(
      (task) => task.isNote && !task.completed,
    );
    const hasIncompleteTask = scopedTasks.some(
      (task) => !task.isNote && !task.completed,
    );

    return hasIncompleteNote && hasIncompleteTask;
  }, [orderedTasks, overdueTasks, recentEditsView]);

  const filterTaskByEntityScope = useCallback(
    (task: TaskListItem) => taskMatchesEntityScope(task.isNote, entityScope),
    [entityScope],
  );

  const filteredPinnedVisibleTasks = useMemo(
    () =>
      entityScope === "all"
        ? pinnedVisibleTasks
        : pinnedVisibleTasks.filter((task) => {
            const resolved = tasksById.get(task.id) ?? task;
            return filterTaskByEntityScope(resolved);
          }),
    [
      entityScope,
      filterTaskByEntityScope,
      pinnedVisibleTasks,
      tasksById,
    ],
  );

  const filteredUnpinnedVisibleTasks = useMemo(
    () =>
      entityScope === "all"
        ? unpinnedVisibleTasks
        : unpinnedVisibleTasks.filter((task) => {
            const resolved = tasksById.get(task.id) ?? task;
            return filterTaskByEntityScope(resolved);
          }),
    [
      entityScope,
      filterTaskByEntityScope,
      tasksById,
      unpinnedVisibleTasks,
    ],
  );

  const filteredListTasks = useMemo(
    () =>
      entityScope === "all"
        ? listTasks
        : listTasks.filter(filterTaskByEntityScope),
    [entityScope, filterTaskByEntityScope, listTasks],
  );

  const filteredOverdueVisibleTasks = useMemo(
    () =>
      entityScope === "all"
        ? overdueVisibleTasks
        : overdueVisibleTasks.filter((task) => {
            const resolved = tasksById.get(task.id) ?? task;
            return filterTaskByEntityScope(resolved);
          }),
    [
      entityScope,
      filterTaskByEntityScope,
      overdueVisibleTasks,
      tasksById,
    ],
  );

  const showTodayOverdueSection =
    title === "Today" && filteredOverdueVisibleTasks.length > 0;
  const isTodayViewHeader = title === "Today";
  const todayHeaderDateLabel = isTodayViewHeader
    ? formatTodayTaskListHeaderDate(new Date())
    : null;

  const filteredCompletedTasks = useMemo(
    () =>
      entityScope === "all"
        ? completedTasks
        : completedTasks.filter(filterTaskByEntityScope),
    [completedTasks, entityScope, filterTaskByEntityScope],
  );

  const keyboardNavigableTasks = useMemo(() => {
    const items: TaskListItem[] = [];

    if (showAddTask && filteredPinnedVisibleTasks.length > 0) {
      for (const task of filteredPinnedVisibleTasks) {
        items.push(tasksById.get(task.id) ?? task);
      }
    }

    if (showTodayOverdueSection) {
      for (const task of filteredOverdueVisibleTasks) {
        items.push(tasksById.get(task.id) ?? task);
      }
    }

    const unpinnedItems = canReorder
      ? filteredUnpinnedVisibleTasks
      : filteredListTasks.map((task) => ({ ...task, depth: 0 }));

    for (const task of unpinnedItems) {
      items.push(tasksById.get(task.id) ?? task);
    }

    return items;
  }, [
    canReorder,
    filteredListTasks,
    filteredOverdueVisibleTasks,
    filteredPinnedVisibleTasks,
    filteredUnpinnedVisibleTasks,
    showAddTask,
    showTodayOverdueSection,
    tasksById,
  ]);

  const bulkRangeTaskOrder = useMemo(() => {
    const items: TaskListItem[] = [];

    if (showAddTask && filteredPinnedVisibleTasks.length > 0) {
      for (const task of filteredPinnedVisibleTasks) {
        items.push(tasksById.get(task.id) ?? task);
      }
    }

    if (showTodayOverdueSection && isTodayOverdueExpanded) {
      for (const task of filteredOverdueVisibleTasks) {
        items.push(tasksById.get(task.id) ?? task);
      }
    }

    const unpinnedItems = canReorder
      ? filteredUnpinnedVisibleTasks
      : filteredListTasks.map((task) => ({ ...task, depth: 0 }));

    for (const task of unpinnedItems) {
      items.push(tasksById.get(task.id) ?? task);
    }

    return items;
  }, [
    canReorder,
    filteredListTasks,
    filteredOverdueVisibleTasks,
    filteredPinnedVisibleTasks,
    filteredUnpinnedVisibleTasks,
    isTodayOverdueExpanded,
    showAddTask,
    showTodayOverdueSection,
    tasksById,
  ]);

  const bulkSelectedTaskIdSet = useMemo(
    () => new Set(bulkSelectedTaskIds),
    [bulkSelectedTaskIds],
  );

  const bulkSelectionSummary = useMemo(() => {
    if (bulkSelectedTaskIds.length < 2) {
      return {
        active: false,
        noteCount: 0,
        taskCount: 0,
      };
    }

    let noteCount = 0;
    let taskCount = 0;

    for (const taskId of bulkSelectedTaskIds) {
      const task = tasksById.get(taskId);
      if (!task) continue;
      if (task.isNote) {
        noteCount += 1;
      } else {
        taskCount += 1;
      }
    }

    return {
      active: true,
      noteCount,
      taskCount,
    };
  }, [bulkSelectedTaskIds, tasksById]);

  const hasListCalendarItems = useMemo(
    () =>
      orderedTasks.some((task) => task.dueDate) ||
      orderedTasks.some((task) => task.isNote),
    [orderedTasks],
  );

  useEffect(() => {
    setOrderedTasks((current) => {
      const nextIds = tasks.map((task) => task.id);
      const currentIds = current.map((task) => task.id);

      if (nextIds.join(",") === currentIds.join(",")) {
        const tasksById = new Map(tasks.map((task) => [task.id, task]));
        const merged = nextIds.map((id) => tasksById.get(id)!);
        if (merged.every((task, index) => task === current[index])) {
          return current;
        }
        return merged;
      }

      return tasks;
    });
  }, [tasks]);

  useEffect(() => {
    if (!editingTaskId) return;

    const task = tasks.find((item) => item.id === editingTaskId);
    if (!task || task.name === titleDraft) return;
    if (
      document.activeElement instanceof HTMLElement &&
      document.activeElement.closest("[data-task-title-input]")
    ) {
      return;
    }

    setTitleDraft(task.name);
  }, [tasks, editingTaskId, titleDraft]);

  const clearBulkSelection = useCallback(() => {
    setBulkSelectedTaskIds([]);
    bulkRangeAnchorIdRef.current = null;
  }, []);

  useEffect(() => {
    setEditingTaskId(null);
    setTitleDraft("");
    setBulkSelectedTaskIds([]);
    bulkRangeAnchorIdRef.current = null;
    setOpenDatePickerTaskId(null);
    setOpenMenuTaskId(null);
    setOpenLabelMenuTaskId(null);
    setOpenMoveMenuTaskId(null);
    setOpenPriorityMenuTaskId(null);
    resetLabelMenuState();
    resetMoveMenuState();
    closeTaskListPointerMenu();
    clearTaskListTitleEdit();
    setNewTaskName("");
    setNewTaskDueDate(null);
    setNewTaskDueTime(null);
    setNewTaskPriority(null);
    setAddTaskLabelIds(preselectedLabelId ? [preselectedLabelId] : []);
    setActiveSort(null);
    sortUndoStackRef.current = [];
    sortRedoStackRef.current = [];
    setIsCompletedOpen(false);
    setEntityScope(recentEditsView ? readRecentEditsEntityScope() : "all");
    finishTitleEdit();
  }, [viewResetKey, preselectedLabelId]);

  useEffect(() => {
    if (!recentEditsView || typeof window === "undefined") return;
    window.localStorage.setItem(
      RECENT_EDITS_ENTITY_SCOPE_STORAGE_KEY,
      entityScope,
    );
  }, [entityScope, recentEditsView]);

  useEffect(() => {
    if (!showEntityFilter && entityScope !== "all") {
      setEntityScope("all");
    }
  }, [entityScope, showEntityFilter]);

  useEffect(() => {
    if (panelWidth != null) return;
    setEmbeddedAutoWidth(defaultPanelWidth);
  }, [defaultPanelWidth, panelWidth, isLabelFilter]);

  const resolvedPanelWidth = panelWidth ?? embeddedAutoWidth;
  const resolvedPanelWidthRef = useRef(resolvedPanelWidth);
  resolvedPanelWidthRef.current = resolvedPanelWidth;

  const applyAutoExpandedWidth = useCallback(
    (nextWidth: number) => {
      const clampedWidth = Math.min(
        autoExpandMaxWidth,
        Math.max(defaultPanelWidth, nextWidth),
      );

      if (panelWidth != null) {
        onAutoExpandWidth?.(clampedWidth);
        return;
      }

      setEmbeddedAutoWidth((currentWidth) =>
        clampedWidth <= currentWidth ? currentWidth : clampedWidth,
      );
    },
    [autoExpandMaxWidth, defaultPanelWidth, onAutoExpandWidth, panelWidth],
  );

  const syncTaskListVerticalScrollbar = useCallback(() => {
    const root = taskListScrollRef.current;
    setHasTaskListVerticalScrollbar(
      Boolean(root && root.scrollHeight > root.clientHeight + 1),
    );
  }, []);

  useLayoutEffect(() => {
    syncTaskListVerticalScrollbar();

    const root = taskListScrollRef.current;
    if (!root) return;

    const observer = new ResizeObserver(() => {
      syncTaskListVerticalScrollbar();
    });
    observer.observe(root);
    for (const child of root.children) {
      if (child instanceof Element) {
        observer.observe(child);
      }
    }

    return () => observer.disconnect();
  }, [
    syncTaskListVerticalScrollbar,
    orderedTasks,
    completedTasks,
    isCompletedOpen,
    showAddTask,
    panelWidth,
    title,
  ]);

  useLayoutEffect(() => {
    const root = taskListScrollRef.current;
    if (!root || !title) return;

    const viewKey = viewResetKey ?? "";
    if (autoExpandViewKeyRef.current !== viewKey) {
      autoExpandViewKeyRef.current = viewKey;
      return;
    }

    const measureAndExpand = () => {
      const overflow = measureTaskListTruncationOverflow(root);
      if (overflow <= 1) return;

      const currentWidth = resolvedPanelWidthRef.current;
      if (currentWidth >= autoExpandMaxWidth) return;

      applyAutoExpandedWidth(currentWidth + overflow);
    };

    measureAndExpand();

    if (typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(measureAndExpand);
    observer.observe(root);
    return () => observer.disconnect();
  }, [
    applyAutoExpandedWidth,
    autoExpandMaxWidth,
    completedTasks,
    isCompletedOpen,
    listTasks,
    pinnedVisibleTasks,
    title,
    unpinnedVisibleTasks,
    viewResetKey,
  ]);

  useLayoutEffect(() => {
    if (!titleEditSession) return;
    if (editingTaskId === titleEditSession.taskId) return;

    onListTitleEditStart?.();
    setEditingTaskId(titleEditSession.taskId);
    setTitleDraft(titleEditSession.name);
  }, [editingTaskId, onListTitleEditStart, selectedTaskId, titleEditSession]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (event.button !== 0) return;
      if (shouldSuppressTaskListPointerMenuClose()) return;

      const target = event.target as Node;
      const targetElement = target instanceof Element ? target : null;

      if (taskDateMenuRef.current?.contains(target)) return;
      if (
        targetElement?.closest(
          "[data-task-date-picker-menu], [data-task-date-picker-root], [data-task-time-menu]",
        )
      ) {
        return;
      }
      if (isTaskDatePickerTriggerElement(target)) return;
      if (isTaskPriorityTriggerElement(target)) return;
      if (targetElement?.closest("[data-task-priority-menu]")) return;
      if (targetElement?.closest("[data-task-label-menu]")) return;
      if (taskLabelMenuRef.current?.contains(target)) return;
      if (taskPriorityMenuRef.current?.contains(target)) return;
      if (taskContextMenuRef.current?.contains(target)) return;
      if (pointerContextMenuRef.current?.contains(target)) return;
      if (targetElement?.closest("[data-task-row-menu-trigger]")) return;

      setOpenDatePickerTaskId(null);
      setOpenMenuTaskId(null);
      setOpenLabelMenuTaskId(null);
      setOpenMoveMenuTaskId(null);
      setOpenPriorityMenuTaskId(null);
      resetLabelMenuState();
      resetMoveMenuState();
      closeTaskListPointerMenu();
    }

    if (
      !openDatePickerTaskId &&
      !openMenuTaskId &&
      !openLabelMenuTaskId &&
      !openMoveMenuTaskId &&
      !openPriorityMenuTaskId &&
      !pointerContextMenu
    ) {
      return;
    }

    document.addEventListener("mousedown", handleClickOutside, true);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside, true);
    };
  }, [
    openDatePickerTaskId,
    openMenuTaskId,
    openLabelMenuTaskId,
    openMoveMenuTaskId,
    openPriorityMenuTaskId,
    pointerContextMenu,
  ]);

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;

      if (openDatePickerTaskId) {
        setOpenDatePickerTaskId(null);
        return;
      }

      setOpenMenuTaskId(null);
      setOpenLabelMenuTaskId(null);
      setOpenMoveMenuTaskId(null);
      setOpenPriorityMenuTaskId(null);
      resetLabelMenuState();
      resetMoveMenuState();
      closeTaskListPointerMenu();
    }

    if (
      !openDatePickerTaskId &&
      !openMenuTaskId &&
      !openLabelMenuTaskId &&
      !openMoveMenuTaskId &&
      !openPriorityMenuTaskId &&
      !pointerContextMenu
    ) {
      return;
    }

    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [
    openDatePickerTaskId,
    openMenuTaskId,
    openLabelMenuTaskId,
    openMoveMenuTaskId,
    openPriorityMenuTaskId,
    pointerContextMenu,
  ]);

  useEffect(() => {
    if (!editingTaskId) {
      clearTitleEditIdleTimeout();
      return;
    }

    const task = orderedTasks.find((item) => item.id === editingTaskId);
    if (!task) {
      clearTitleEditIdleTimeout();
      return;
    }

    scheduleTitleEditIdleExit(task);

    return () => {
      clearTitleEditIdleTimeout();
    };
  }, [editingTaskId, orderedTasks]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (
        !sortMenuRef.current?.contains(target) &&
        !isTaskListSortGroupFlyoutElement(target)
      ) {
        setIsSortMenuOpen(false);
      }
    }

    if (!isSortMenuOpen) return;

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isSortMenuOpen]);

  useEffect(() => {
    if (orderedTasks.length < 2) {
      setActiveSort(null);
      setIsSortMenuOpen(false);
    }
  }, [orderedTasks.length]);

  useEffect(() => {
    if (!showAddTask) return;

    function handleAddTaskShortcut(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (event.key !== "Enter") return;
      if (event.altKey || event.shiftKey) return;
      if (shouldIgnoreAddTaskShortcut(event.target)) return;

      event.preventDefault();
      focusAddTaskInput();
    }

    window.addEventListener("keydown", handleAddTaskShortcut);
    return () => window.removeEventListener("keydown", handleAddTaskShortcut);
  }, [showAddTask]);

  useEffect(() => {
    if (!isAddTaskLabelMenuOpen && !preselectedLabelId) return;

    let cancelled = false;

    void getLabels()
      .then((tags) => {
        if (!cancelled) {
          setAddTaskAvailableLabels(tags);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAddTaskAvailableLabels([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isAddTaskLabelMenuOpen, preselectedLabelId]);

  useEffect(() => {
    isAddTaskDatePickerOpenRef.current = isAddTaskDatePickerOpen;
  }, [isAddTaskDatePickerOpen]);

  useEffect(() => {
    if (isAddTaskDatePickerOpen) {
      setIsAddTaskDatePickerShellMounted(true);
    }
  }, [isAddTaskDatePickerOpen]);

  useEffect(() => {
    if (!isAddTaskDatePickerOpen) return;

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (addTaskDateMenuRef.current?.contains(target)) return;
      if (addTaskDatePickerRef.current?.contains(target)) return;
      if (
        target instanceof Element &&
        target.closest("[data-task-time-menu]")
      ) {
        return;
      }
      setIsAddTaskDatePickerOpen(false);
    }

    document.addEventListener("mousedown", handlePointerDown, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown, true);
    };
  }, [isAddTaskDatePickerOpen]);

  useEffect(() => {
    if (!isAddTaskLabelMenuOpen && !isAddTaskPriorityMenuOpen) return;

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (addTaskLabelMenuRef.current?.contains(target)) return;
      if (addTaskPriorityMenuRef.current?.contains(target)) return;
      if (addTaskFormRef.current?.contains(target)) return;
      setIsAddTaskLabelMenuOpen(false);
      setIsAddTaskPriorityMenuOpen(false);
    }

    document.addEventListener("mousedown", handlePointerDown, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown, true);
    };
  }, [isAddTaskLabelMenuOpen, isAddTaskPriorityMenuOpen]);

  function clearAddTaskDateMenuCloseTimer() {
    if (addTaskDateMenuCloseTimerRef.current !== null) {
      window.clearTimeout(addTaskDateMenuCloseTimerRef.current);
      addTaskDateMenuCloseTimerRef.current = null;
    }
    disarmTaskDatePickerHoverDismiss();
  }

  function clearAddTaskLabelMenuCloseTimer() {
    if (addTaskLabelMenuCloseTimerRef.current !== null) {
      window.clearTimeout(addTaskLabelMenuCloseTimerRef.current);
      addTaskLabelMenuCloseTimerRef.current = null;
    }
  }

  function clearAddTaskPriorityMenuCloseTimer() {
    if (addTaskPriorityMenuCloseTimerRef.current !== null) {
      window.clearTimeout(addTaskPriorityMenuCloseTimerRef.current);
      addTaskPriorityMenuCloseTimerRef.current = null;
    }
  }

  function clearAllAddTaskMetadataMenuCloseTimers() {
    clearAddTaskDateMenuCloseTimer();
    clearAddTaskLabelMenuCloseTimer();
    clearAddTaskPriorityMenuCloseTimer();
  }

  function closeOtherAddTaskMetadataMenus(
    except: "date" | "label" | "priority",
  ) {
    if (except !== "date") {
      clearAddTaskDateMenuCloseTimer();
      setIsAddTaskDatePickerOpen(false);
    }
    if (except !== "label") {
      clearAddTaskLabelMenuCloseTimer();
      setIsAddTaskLabelMenuOpen(false);
    }
    if (except !== "priority") {
      clearAddTaskPriorityMenuCloseTimer();
      setIsAddTaskPriorityMenuOpen(false);
    }
  }

  function openAddTaskDateMenu() {
    closeOtherAddTaskMetadataMenus("date");
    clearAddTaskDateMenuCloseTimer();
    setIsAddTaskDatePickerOpen(true);
  }

  function scheduleAddTaskDateMenuClose(event?: React.MouseEvent) {
    clearAddTaskDateMenuCloseTimer();

    armTaskDatePickerHoverDismiss(
      () => {
        blurTaskDatePickerDateInput();
        isTaskListDateInputFocusedRef.current = false;
        setIsAddTaskDatePickerOpen(false);
      },
      {
        extraElements: () => [addTaskDateMenuRef.current],
        initialClientX: event?.clientX,
        initialClientY: event?.clientY,
      },
    );
  }

  function handleTaskDateInputFocusChange(focused: boolean) {
    isTaskListDateInputFocusedRef.current = focused;
    if (focused) {
      clearTaskRowDateMenuCloseTimer();
      clearAddTaskDateMenuCloseTimer();
    }
  }

  function openAddTaskLabelMenu() {
    closeOtherAddTaskMetadataMenus("label");
    clearAddTaskLabelMenuCloseTimer();
    setIsAddTaskLabelMenuOpen(true);
  }

  function scheduleAddTaskLabelMenuClose() {
    clearAddTaskLabelMenuCloseTimer();
    addTaskLabelMenuCloseTimerRef.current = window.setTimeout(() => {
      addTaskLabelMenuCloseTimerRef.current = null;
      setIsAddTaskLabelMenuOpen(false);
    }, ADD_TASK_METADATA_MENU_HOVER_CLOSE_MS);
  }

  function openAddTaskPriorityMenu() {
    closeOtherAddTaskMetadataMenus("priority");
    clearAddTaskPriorityMenuCloseTimer();
    setIsAddTaskPriorityMenuOpen(true);
  }

  function scheduleAddTaskPriorityMenuClose() {
    clearAddTaskPriorityMenuCloseTimer();
    addTaskPriorityMenuCloseTimerRef.current = window.setTimeout(() => {
      addTaskPriorityMenuCloseTimerRef.current = null;
      setIsAddTaskPriorityMenuOpen(false);
    }, ADD_TASK_METADATA_MENU_HOVER_CLOSE_MS);
  }

  useEffect(() => {
    return () => {
      clearAllAddTaskMetadataMenuCloseTimers();
      clearAllTaskRowMetadataMenuHoverTimers();
    };
  }, []);

  function clearTaskRowDateMenuCloseTimer() {
    if (taskRowDateMenuCloseTimerRef.current !== null) {
      window.clearTimeout(taskRowDateMenuCloseTimerRef.current);
      taskRowDateMenuCloseTimerRef.current = null;
    }
    disarmTaskDatePickerHoverDismiss();
  }

  function clearTaskRowLabelMenuCloseTimer() {
    if (taskRowLabelMenuCloseTimerRef.current !== null) {
      window.clearTimeout(taskRowLabelMenuCloseTimerRef.current);
      taskRowLabelMenuCloseTimerRef.current = null;
    }
  }

  function clearTaskRowPriorityMenuCloseTimer() {
    if (taskRowPriorityMenuCloseTimerRef.current !== null) {
      window.clearTimeout(taskRowPriorityMenuCloseTimerRef.current);
      taskRowPriorityMenuCloseTimerRef.current = null;
    }
  }

  function clearTaskRowMenuCloseTimer() {
    if (taskRowMenuCloseTimerRef.current !== null) {
      window.clearTimeout(taskRowMenuCloseTimerRef.current);
      taskRowMenuCloseTimerRef.current = null;
    }
  }

  function clearTaskRowDateMenuOpenTimer() {
    if (taskRowDateMenuOpenTimerRef.current !== null) {
      window.clearTimeout(taskRowDateMenuOpenTimerRef.current);
      taskRowDateMenuOpenTimerRef.current = null;
    }
  }

  function clearTaskRowLabelMenuOpenTimer() {
    if (taskRowLabelMenuOpenTimerRef.current !== null) {
      window.clearTimeout(taskRowLabelMenuOpenTimerRef.current);
      taskRowLabelMenuOpenTimerRef.current = null;
    }
  }

  function clearTaskRowPriorityMenuOpenTimer() {
    if (taskRowPriorityMenuOpenTimerRef.current !== null) {
      window.clearTimeout(taskRowPriorityMenuOpenTimerRef.current);
      taskRowPriorityMenuOpenTimerRef.current = null;
    }
  }

  function clearTaskRowMenuOpenTimer() {
    if (taskRowMenuOpenTimerRef.current !== null) {
      window.clearTimeout(taskRowMenuOpenTimerRef.current);
      taskRowMenuOpenTimerRef.current = null;
    }
  }

  function clearAllTaskRowMetadataMenuOpenTimers() {
    clearTaskRowDateMenuOpenTimer();
    clearTaskRowLabelMenuOpenTimer();
    clearTaskRowPriorityMenuOpenTimer();
    clearTaskRowMenuOpenTimer();
  }

  function clearAllTaskRowMetadataMenuCloseTimers() {
    clearTaskRowMenuCloseTimer();
    clearTaskRowDateMenuCloseTimer();
    clearTaskRowLabelMenuCloseTimer();
    clearTaskRowPriorityMenuCloseTimer();
  }

  function clearAllTaskRowMetadataMenuHoverTimers() {
    clearAllTaskRowMetadataMenuCloseTimers();
    clearAllTaskRowMetadataMenuOpenTimers();
  }

  function closeOtherTaskRowMetadataMenus(
    except: "date" | "label" | "priority",
  ) {
    if (except !== "date") {
      clearTaskRowDateMenuCloseTimer();
      setOpenDatePickerTaskId(null);
    }
    if (except !== "label") {
      clearTaskRowLabelMenuCloseTimer();
      setOpenLabelMenuTaskId(null);
      resetLabelMenuState();
    }
    if (except !== "priority") {
      clearTaskRowPriorityMenuCloseTimer();
      setOpenPriorityMenuTaskId(null);
    }
  }

  function ensureTaskLabelMenuOpen(taskId: string) {
    const labelMenuAlreadyOpen =
      openLabelMenuTaskId === taskId ||
      (pointerContextMenu?.taskId === taskId &&
        pointerContextMenu.view === "label");
    if (labelMenuAlreadyOpen) {
      return;
    }

    setOpenDatePickerTaskId(null);
    setOpenMenuTaskId(null);
    setOpenMoveMenuTaskId(null);
    setOpenPriorityMenuTaskId(null);
    resetMoveMenuState();
    initLabelMenuForTask(taskId);
    closeTaskListPointerMenu();
    setOpenLabelMenuTaskId(taskId);
  }

  function hoverOpenTaskDatePicker(taskId: string) {
    if (!onSetTaskDueDate) return;

    clearAllTaskRowMetadataMenuOpenTimers();
    if (openDatePickerTaskId === taskId) return;

    clearTaskRowDateMenuCloseTimer();

    taskRowDateMenuOpenTimerRef.current = window.setTimeout(() => {
      taskRowDateMenuOpenTimerRef.current = null;
      closeOtherTaskRowMetadataMenus("date");
      openDatePicker(taskId);
    }, TASK_ROW_METADATA_MENU_HOVER_OPEN_MS);
  }

  function isEnteringTaskDatePickerSurface(target: EventTarget | null) {
    if (!(target instanceof Element)) return false;
    return (
      target.closest("[data-task-time-menu]") !== null ||
      target.closest("[data-task-date-picker-menu]") !== null ||
      target.closest("[data-task-date-picker-root]") !== null
    );
  }

  function closeTaskRowDatePickerNow() {
    disarmTaskDatePickerHoverDismiss();
    blurTaskDatePickerDateInput();
    isTaskListDateInputFocusedRef.current = false;
    setOpenDatePickerTaskId(null);
  }

  function scheduleCloseTaskDatePicker(event?: React.MouseEvent) {
    if (
      isTaskListDateInputFocusedRef.current ||
      isTaskDatePickerDateInputFocused()
    ) {
      clearTaskRowDateMenuCloseTimer();
      return;
    }

    clearTaskRowDateMenuOpenTimer();
    clearTaskRowDateMenuCloseTimer();

    if (isEnteringTaskDatePickerSurface(event?.relatedTarget ?? null)) {
      return;
    }

    const leftDatePickerMenu =
      event?.currentTarget instanceof Element &&
      event.currentTarget.matches("[data-task-date-picker-menu]");

    armTaskDatePickerHoverDismiss(closeTaskRowDatePickerNow, {
      bufferPx: TASK_DATE_PICKER_SURFACE_CLOSE_BUFFER_PX,
      includeTriggers: leftDatePickerMenu ? false : true,
      initialClientX: event?.clientX,
      initialClientY: event?.clientY,
    });
  }

  function hoverOpenTaskLabelMenu(taskId: string) {
    if (!onToggleTaskLabel) return;

    clearAllTaskRowMetadataMenuOpenTimers();
    clearTaskRowLabelMenuCloseTimer();

    const labelMenuAlreadyOpen =
      openLabelMenuTaskId === taskId ||
      (pointerContextMenu?.taskId === taskId &&
        pointerContextMenu.view === "label");
    if (labelMenuAlreadyOpen) return;

    taskRowLabelMenuOpenTimerRef.current = window.setTimeout(() => {
      taskRowLabelMenuOpenTimerRef.current = null;
      closeOtherTaskRowMetadataMenus("label");
      ensureTaskLabelMenuOpen(taskId);
    }, TASK_ROW_METADATA_MENU_HOVER_OPEN_MS);
  }

  function scheduleCloseTaskLabelMenu() {
    clearTaskRowLabelMenuOpenTimer();
    clearTaskRowLabelMenuCloseTimer();
    taskRowLabelMenuCloseTimerRef.current = window.setTimeout(() => {
      taskRowLabelMenuCloseTimerRef.current = null;
      setOpenLabelMenuTaskId(null);
      resetLabelMenuState();
    }, ADD_TASK_METADATA_MENU_HOVER_CLOSE_MS);
  }

  function hoverOpenTaskPriorityMenu(taskId: string) {
    if (!onSetTaskPriority) return;

    clearAllTaskRowMetadataMenuOpenTimers();
    clearTaskRowMenuCloseTimer();
    hoverOpenedTaskRowMenuTaskIdRef.current = null;
    clearTaskRowPriorityMenuCloseTimer();
    if (openPriorityMenuTaskId === taskId) return;

    taskRowPriorityMenuOpenTimerRef.current = window.setTimeout(() => {
      taskRowPriorityMenuOpenTimerRef.current = null;
      closeOtherTaskRowMetadataMenus("priority");
      setOpenDatePickerTaskId(null);
      setOpenMenuTaskId(null);
      setOpenLabelMenuTaskId(null);
      setOpenMoveMenuTaskId(null);
      resetLabelMenuState();
      resetMoveMenuState();
      closeTaskListPointerMenu();
      setOpenPriorityMenuTaskId(taskId);
    }, TASK_ROW_METADATA_MENU_HOVER_OPEN_MS);
  }

  function scheduleCloseTaskPriorityMenu() {
    clearTaskRowPriorityMenuOpenTimer();
    clearTaskRowPriorityMenuCloseTimer();
    taskRowPriorityMenuCloseTimerRef.current = window.setTimeout(() => {
      taskRowPriorityMenuCloseTimerRef.current = null;
      if (taskPriorityMenuRef.current?.matches(":hover")) {
        return;
      }
      setOpenPriorityMenuTaskId(null);
    }, TASK_ROW_PRIORITY_MENU_HOVER_CLOSE_MS);
  }

  useEffect(() => {
    isAddTaskFormResettingRef.current = isAddTaskFormResetting;
  }, [isAddTaskFormResetting]);

  const scheduleRefocusAddTaskInput = useCallback(() => {
    if (addTaskRefocusClearTimerRef.current !== null) {
      window.clearTimeout(addTaskRefocusClearTimerRef.current);
      addTaskRefocusClearTimerRef.current = null;
    }

    keepAddTaskOpenRef.current = true;

    const focusInput = () => {
      if (!showAddTask) return;
      const input = newTaskInputRef.current;
      if (!input) return;

      input.focus({ preventScroll: true });
      const end = input.value.length;
      try {
        input.setSelectionRange(end, end);
      } catch {
        /* ignore */
      }
    };

    focusInput();
    requestAnimationFrame(focusInput);
    requestAnimationFrame(() => {
      requestAnimationFrame(focusInput);
    });

    for (const delay of [0, 16, 50, 120, 200, 350, 500, 750, 1000]) {
      window.setTimeout(focusInput, delay);
    }

    addTaskRefocusClearTimerRef.current = window.setTimeout(() => {
      addTaskRefocusClearTimerRef.current = null;
      if (document.activeElement !== newTaskInputRef.current) {
        focusInput();
      }
      keepAddTaskOpenRef.current = false;
    }, 1100);
  }, [showAddTask]);

  useLayoutEffect(() => {
    if (addTaskRefocusRequest === 0) return;
    scheduleRefocusAddTaskInput();
  }, [addTaskRefocusRequest, scheduleRefocusAddTaskInput]);

  useEffect(() => {
    if (!isAddTaskFormResetting) return;

    const timer = window.setTimeout(() => {
      setIsAddTaskFormResetting(false);
      setAddTaskRefocusRequest((current) => current + 1);
    }, 200);

    return () => window.clearTimeout(timer);
  }, [isAddTaskFormResetting]);

  useEffect(
    () => () => {
      if (addTaskRefocusClearTimerRef.current !== null) {
        window.clearTimeout(addTaskRefocusClearTimerRef.current);
      }
    },
    [],
  );

  function focusAddTaskInput() {
    requestAnimationFrame(() => {
      newTaskInputRef.current?.focus({ preventScroll: true });
    });
  }

  function resetNewTaskSchedule() {
    setNewTaskDueDate(null);
    setNewTaskDueTime(null);
    clearAddTaskDateMenuCloseTimer();
    setIsAddTaskDatePickerOpen(false);
  }

  function resetNewTaskMetadata() {
    setNewTaskPriority(null);
    setAddTaskLabelIds(preselectedLabelId ? [preselectedLabelId] : []);
    setAddTaskLabelQuery("");
    clearAddTaskLabelMenuCloseTimer();
    clearAddTaskPriorityMenuCloseTimer();
    setIsAddTaskLabelMenuOpen(false);
    setIsAddTaskPriorityMenuOpen(false);
  }

  function resetNewTaskForm() {
    keepAddTaskOpenRef.current = false;
    setNewTaskName("");
    resetNewTaskSchedule();
    resetNewTaskMetadata();
  }

  function cancelAddTask() {
    resetNewTaskForm();
  }

  function isFocusWithinAddTaskForm() {
    const activeElement = document.activeElement;
    if (!(activeElement instanceof Node)) return false;

    if (addTaskFormRef.current?.contains(activeElement)) return true;
    if (addTaskDatePickerRef.current?.contains(activeElement)) return true;
    if (addTaskLabelMenuRef.current?.contains(activeElement)) return true;
    if (addTaskPriorityMenuRef.current?.contains(activeElement)) return true;
    if (addTaskKindMenuRef.current?.contains(activeElement)) return true;

    return false;
  }

  async function handleCreateAddTaskLabel(label: string, color: string) {
    const trimmed = label.trim();
    if (!trimmed) return;

    setIsAddTaskLabelSubmitting(true);
    try {
      const created = await createLabel(trimmed, color);
      setAddTaskAvailableLabels((current) =>
        [...current, created].sort((a, b) =>
          a.label.localeCompare(b.label, undefined, { sensitivity: "base" }),
        ),
      );
      setAddTaskLabelIds([created.id]);
      setAddTaskLabelQuery("");
      setIsAddTaskLabelMenuOpen(false);
      onLabelsChanged?.();
    } finally {
      setIsAddTaskLabelSubmitting(false);
    }
  }

  async function submitNewTask() {
    if (addTaskSubmitInFlightRef.current) return;

    const rawInput = newTaskName.trim();
    if (!rawInput) {
      newTaskInputRef.current?.focus();
      return;
    }

    const parsed =
      newTaskParsed ?? parseNaturalLanguageTask(rawInput, { lists });
    const taskName = parsed.name.trim();
    if (!taskName) {
      newTaskInputRef.current?.focus();
      return;
    }
    const manualDueDate = newTaskDueDate;
    const manualDueTime = newTaskDueTime;
    const manualPriority = newTaskPriority;
    const manualLabel =
      addTaskLabelIds.length > 0
        ? addTaskAvailableLabels.find((item) => item.id === addTaskLabelIds[0])
            ?.label ??
          preselectedLabelName ??
          null
        : null;

    const addOptions: AddTaskOptions = {
      keepFormOpen: true,
      ...(addItemKind === "note" ? { isNote: true } : {}),
      ...(manualDueDate !== null || parsed.dueDate
        ? { dueDate: manualDueDate ?? parsed.dueDate }
        : {}),
      ...(manualDueTime !== null || parsed.dueTime
        ? {
            dueTime:
              manualDueTime ??
              parsed.dueTime ?? {
                dueTimeMinutes: null,
                dueDurationMinutes: null,
                dueTimeZone: "floating",
              },
          }
        : {}),
      ...(manualPriority !== null || parsed.priority !== null
        ? { priority: manualPriority ?? parsed.priority }
        : {}),
      ...(manualLabel || parsed.label
        ? { label: manualLabel ?? parsed.label ?? undefined }
        : {}),
      ...(parsed.recurrenceRule ? { recurrenceRule: parsed.recurrenceRule } : {}),
      ...(parsed.listId ? { listId: parsed.listId } : {}),
      ...(parsed.subtasks.length > 0 && subtasksEnabled
        ? { subtasks: parsed.subtasks }
        : {}),
    };

    addTaskSubmitInFlightRef.current = true;
    keepAddTaskOpenRef.current = true;
    setNewTaskName("");
    resetNewTaskSchedule();
    resetNewTaskMetadata();
    setIsAddTaskFormResetting(true);
    setActiveSort(null);

    newTaskInputRef.current?.focus({ preventScroll: true });

    try {
      await onAddTask(taskName, addOptions);
    } finally {
      addTaskSubmitInFlightRef.current = false;
      newTaskInputRef.current?.focus({ preventScroll: true });
      setAddTaskRefocusRequest((current) => current + 1);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitNewTask();
  }

  function handleTitleEditBlur(task: TaskListItem) {
    requestAnimationFrame(() => {
      if (!titleEditReadyRef.current) return;
      if (editingTaskIdRef.current !== task.id) return;
      if (
        document.activeElement instanceof HTMLElement &&
        document.activeElement.closest("[data-task-title-input]")
      ) {
        return;
      }
      commitTitleEdit(task);
    });
  }

  const handleTitleEditReady = useCallback(() => {
    titleEditReadyRef.current = true;
    setSelectAllTitleEditTaskId(null);
    if (titleEditSession?.taskId === editingTaskIdRef.current) {
      clearTaskListTitleEdit();
    }
  }, [titleEditSession]);

  function startTitleEdit(
    task: TaskListItem,
    options?: { selectAll?: boolean },
  ) {
    titleEditReadyRef.current = false;
    setSelectAllTitleEditTaskId(options?.selectAll ? task.id : null);
    stashTaskListTitleEdit(task.id, task.name);
    onListTitleEditStart?.();
    setEditingTaskId(task.id);
    setTitleDraft(task.name);
  }

  function finishTitleEdit() {
    clearTaskListTitleEdit();
    onListTitleEditEnd?.();
  }

  function clearTitleEditIdleTimeout() {
    if (titleEditIdleTimeoutRef.current === null) return;

    clearTimeout(titleEditIdleTimeoutRef.current);
    titleEditIdleTimeoutRef.current = null;
  }

  function scheduleTitleEditIdleExit(task: TaskListItem) {
    clearTitleEditIdleTimeout();
    titleEditIdleTimeoutRef.current = setTimeout(() => {
      if (!titleEditReadyRef.current) return;

      const trimmed = titleDraftRef.current.trim();
      if (!trimmed) {
        cancelTitleEdit(task);
        return;
      }

      if (trimmed !== task.name) {
        onRenameTask(task.id, trimmed);
      }

      setEditingTaskId(null);
      clearTitleEditIdleTimeout();
    }, 5000);
  }

  const selectBulkRange = useCallback(
    (anchorTaskId: string, targetTaskId: string) => {
      const order = bulkRangeTaskOrder;
      const anchorIndex = order.findIndex((item) => item.id === anchorTaskId);
      const targetIndex = order.findIndex((item) => item.id === targetTaskId);
      if (anchorIndex === -1 || targetIndex === -1) {
        setBulkSelectedTaskIds([targetTaskId]);
        return;
      }

      const start = Math.min(anchorIndex, targetIndex);
      const end = Math.max(anchorIndex, targetIndex);
      setBulkSelectedTaskIds(
        order.slice(start, end + 1).map((item) => item.id),
      );
    },
    [bulkRangeTaskOrder],
  );

  function handleTaskClick(task: TaskListItem, event?: React.MouseEvent) {
    if (suppressRowClickRef.current) {
      suppressRowClickRef.current = false;
      return;
    }

    if (
      event &&
      openInNewTabFromClick(
        event,
        buildTodoPath({ kind: "task", taskId: task.id }),
      )
    ) {
      return;
    }

    const selectTaskForClick = isListCalendarOpen
      ? onSelectTask
      : (onSelectTaskImmediate ?? onSelectTaskQuiet ?? onSelectTask);
    const taskId = task.id;
    const previousSelectedTaskId = selectedTaskIdRef.current;

    if (editingTaskId !== null && editingTaskId !== task.id) {
      const editingTask = orderedTasks.find((item) => item.id === editingTaskId);
      if (editingTask) {
        commitTitleEdit(editingTask);
      }
    }

    if (event?.shiftKey) {
      const anchorId =
        bulkRangeAnchorIdRef.current ?? previousSelectedTaskId ?? taskId;
      if (!bulkRangeAnchorIdRef.current && previousSelectedTaskId) {
        bulkRangeAnchorIdRef.current = previousSelectedTaskId;
      } else if (!bulkRangeAnchorIdRef.current) {
        bulkRangeAnchorIdRef.current = taskId;
      }

      selectBulkRange(anchorId, taskId);

      queueMicrotask(() => {
        if (taskId !== previousSelectedTaskId || isListCalendarOpen) {
          selectTaskForClick(taskId);
        }
      });
      return;
    }

    if (bulkSelectedTaskIds.length > 0) {
      clearBulkSelection();
    }
    bulkRangeAnchorIdRef.current = taskId;

    startTitleEdit(task);

    queueMicrotask(() => {
      if (taskId !== previousSelectedTaskId || isListCalendarOpen) {
        selectTaskForClick(taskId);
      }
    });
  }

  function cancelTitleEdit(task: TaskListItem) {
    clearTitleEditIdleTimeout();
    setTitleDraft(task.name);
    setEditingTaskId(null);
    finishTitleEdit();
  }

  function commitTitleEdit(task: TaskListItem) {
    clearTitleEditIdleTimeout();
    const trimmed = titleDraft.trim();

    if (!trimmed) {
      cancelTitleEdit(task);
      return;
    }

    if (trimmed !== task.name) {
      onRenameTask(task.id, trimmed);
    }

    setEditingTaskId(null);
    finishTitleEdit();
  }

  function scrollTaskRowIntoView(taskId: string) {
    const root = taskListScrollRef.current;
    if (!root) return false;

    const row = root.querySelector(
      `[data-task-id="${CSS.escape(taskId)}"]`,
    );
    if (!(row instanceof HTMLElement)) return false;

    row.scrollIntoView({ block: "nearest", inline: "nearest" });
    return true;
  }

  function revealSelectedTaskInList(taskId: string) {
    if (completedTasks.some((task) => task.id === taskId)) {
      setIsCompletedOpen(true);
    }

    const task = tasksById.get(taskId);
    if (!task?.parentId) return;

    const parentIds: string[] = [];
    let parentId: string | null = task.parentId;
    while (parentId) {
      parentIds.push(parentId);
      parentId = tasksById.get(parentId)?.parentId ?? null;
    }

    if (parentIds.length === 0) return;

    setSubtasksExpandedByTaskId((current) => {
      const next = { ...current };
      for (const id of parentIds) {
        next[id] = true;
        saveSubtasksExpanded(id, true);
      }
      return next;
    });
  }

  useEffect(() => {
    if (!scrollSelectedTaskIntoViewRequest || !selectedTaskId) return;

    const taskId = selectedTaskId;
    revealSelectedTaskInList(taskId);

    let cancelled = false;
    let attempt = 0;

    const tryScroll = () => {
      if (cancelled) return;
      if (scrollTaskRowIntoView(taskId)) return;

      attempt += 1;
      if (attempt < 10) {
        requestAnimationFrame(tryScroll);
      }
    };

    requestAnimationFrame(tryScroll);

    return () => {
      cancelled = true;
    };
  }, [
    completedTasks,
    scrollSelectedTaskIntoViewRequest,
    selectedTaskId,
    tasksById,
  ]);

  function navigateTitleEditByArrow(task: TaskListItem, direction: "up" | "down") {
    const currentIndex = keyboardNavigableTasks.findIndex(
      (item) => item.id === task.id,
    );
    if (currentIndex === -1) return;

    const nextIndex =
      direction === "down" ? currentIndex + 1 : currentIndex - 1;
    if (nextIndex < 0 || nextIndex >= keyboardNavigableTasks.length) {
      return;
    }

    const nextTask = keyboardNavigableTasks[nextIndex];

    setIsKeyboardNavigating(true);
    commitTitleEdit(task);

    const selectTaskForNavigation = isListCalendarOpen
      ? onSelectTask
      : (onSelectTaskImmediate ?? onSelectTask);
    selectTaskForNavigation(nextTask.id);

    startTitleEdit(nextTask);
    scrollTaskRowIntoView(nextTask.id);
  }

  function handleTitleKeyDown(
    event: React.KeyboardEvent<HTMLInputElement>,
    task: TaskListItem,
  ) {
    if (event.key === "Enter") {
      event.preventDefault();
      commitTitleEdit(task);
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      cancelTitleEdit(task);
      return;
    }

    if (
      (event.key === "ArrowDown" || event.key === "ArrowUp") &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey
    ) {
      event.preventDefault();
      navigateTitleEditByArrow(
        task,
        event.key === "ArrowDown" ? "down" : "up",
      );
      return;
    }

    scheduleTitleEditIdleExit(task);
  }

  const captureSortOrderSnapshot = useCallback((): SortOrderHistoryEntry => {
    const currentTasks = orderedTasksRef.current;
    const pinned = currentTasks.filter((task) => task.pinned);
    const unpinned = currentTasks.filter((task) => !task.pinned);
    const currentSort = activeSortRef.current;

    return {
      activeSort: currentSort ? { ...currentSort } : null,
      pinnedIds: pinned.map((task) => task.id),
      unpinnedIds: unpinned.map((task) => task.id),
    };
  }, []);

  const restoreSortOrderSnapshot = useCallback(
    (entry: SortOrderHistoryEntry) => {
      const currentTasks = orderedTasksRef.current;
      const tasksById = new Map(currentTasks.map((task) => [task.id, task]));

      const pinned = entry.pinnedIds
        .map((id) => tasksById.get(id))
        .filter((task): task is TaskListItem => Boolean(task));
      const unpinned = entry.unpinnedIds
        .map((id) => tasksById.get(id))
        .filter((task): task is TaskListItem => Boolean(task));

      const restoredIds = new Set([
        ...entry.pinnedIds,
        ...entry.unpinnedIds,
      ]);
      const trailing = currentTasks.filter((task) => !restoredIds.has(task.id));

      const nextPinned = [
        ...pinned,
        ...trailing.filter((task) => task.pinned),
      ];
      const nextUnpinned = [
        ...unpinned,
        ...trailing.filter((task) => !task.pinned),
      ];

      setOrderedTasks([...nextPinned, ...nextUnpinned]);
      setActiveSort(entry.activeSort ? { ...entry.activeSort } : null);

      if (listId && onReorderTasks) {
        void onReorderTasks(listId, nextUnpinned.map((task) => task.id), "unpinned");
      }
    },
    [listId, onReorderTasks],
  );

  const pushSortOrderUndoSnapshot = useCallback(() => {
    sortUndoStackRef.current.push(captureSortOrderSnapshot());
    if (sortUndoStackRef.current.length > MAX_SORT_ORDER_HISTORY) {
      sortUndoStackRef.current.shift();
    }
    sortRedoStackRef.current = [];
  }, [captureSortOrderSnapshot]);

  const applySort = useCallback(
    (sortOption: SortOption) => {
      setSortMenuView("main");

      if (sortOptionsEqual(activeSortRef.current, sortOption)) {
        return;
      }

      pushSortOrderUndoSnapshot();

      if (isManualSortOption(sortOption)) {
        setActiveSort(sortOption);
        return;
      }

      const pinned = orderedTasksRef.current.filter((task) => task.pinned);
      const unpinned = orderedTasksRef.current.filter((task) => !task.pinned);
      const sorted = sortTasks(unpinned, sortOption);
      setOrderedTasks([...pinned, ...sorted]);

      if (listId && onReorderTasks) {
        void onReorderTasks(
          listId,
          sorted.map((task) => task.id),
          "unpinned",
        );
      }

      setActiveSort(sortOption);
    },
    [listId, onReorderTasks, pushSortOrderUndoSnapshot],
  );

  useEffect(() => {
    if (!showSortButton) return;

    function handleSortOrderUndoRedo(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (shouldIgnoreListSortShortcut(event.target)) return;

      const key = event.key.toLowerCase();
      const isUndo = key === "z" && !event.shiftKey;
      const isRedo = (key === "z" && event.shiftKey) || key === "y";
      if (!isUndo && !isRedo) return;

      if (isUndo) {
        const previous = sortUndoStackRef.current.pop();
        if (!previous) return;

        event.preventDefault();
        sortRedoStackRef.current.push(captureSortOrderSnapshot());
        if (sortRedoStackRef.current.length > MAX_SORT_ORDER_HISTORY) {
          sortRedoStackRef.current.shift();
        }
        restoreSortOrderSnapshot(previous);
        return;
      }

      const next = sortRedoStackRef.current.pop();
      if (!next) return;

      event.preventDefault();
      sortUndoStackRef.current.push(captureSortOrderSnapshot());
      if (sortUndoStackRef.current.length > MAX_SORT_ORDER_HISTORY) {
        sortUndoStackRef.current.shift();
      }
      restoreSortOrderSnapshot(next);
    }

    window.addEventListener("keydown", handleSortOrderUndoRedo);
    return () => {
      window.removeEventListener("keydown", handleSortOrderUndoRedo);
    };
  }, [
    captureSortOrderSnapshot,
    restoreSortOrderSnapshot,
    showSortButton,
  ]);

  function resetLabelMenuState() {
    setAssignedLabelIds([]);
    setLabelQuery("");
    setIsLabelSubmitting(false);
  }

  function resetMoveMenuState() {
    setMoveQuery("");
  }

  function resolveTaskListId(task: TaskListItem): string | null {
    const fallbackListId = task.listId ?? listId ?? null;
    return (
      getTaskSourceListId?.(task.id, fallbackListId) ??
      fallbackListId
    );
  }

  function initLabelMenuForTask(taskId: string) {
    const task = orderedTasks.find((item) => item.id === taskId);
    setAssignedLabelIds(task?.labels.map((item) => item.id) ?? []);
    setLabelQuery("");
    setIsLabelSubmitting(false);
  }

  function closeTaskMenus() {
    clearAllTaskRowMetadataMenuHoverTimers();
    hoverOpenedTaskRowMenuTaskIdRef.current = null;
    setOpenMenuTaskId(null);
    setOpenLabelMenuTaskId(null);
    setOpenMoveMenuTaskId(null);
    setOpenPriorityMenuTaskId(null);
    resetLabelMenuState();
    resetMoveMenuState();
    closeTaskListPointerMenu();
  }

  function togglePriorityMenu(taskId: string) {
    clearAllTaskRowMetadataMenuOpenTimers();
    setOpenDatePickerTaskId(null);
    setOpenMenuTaskId(null);
    setOpenLabelMenuTaskId(null);
    setOpenMoveMenuTaskId(null);
    resetLabelMenuState();
    resetMoveMenuState();
    closeTaskListPointerMenu();
    setOpenPriorityMenuTaskId((current) =>
      current === taskId ? null : taskId,
    );
  }

  function toggleDatePicker(taskId: string) {
    closeTaskMenus();
    setOpenDatePickerTaskId((current) => (current === taskId ? null : taskId));
  }

  function openDatePicker(taskId: string) {
    clearAllTaskRowMetadataMenuOpenTimers();
    suppressRowClickRef.current = true;
    closeTaskMenus();
    setOpenDatePickerTaskId(taskId);
  }

  function openTaskRowMenuFromButton(
    task: TaskListItem,
    anchor: HTMLElement,
  ) {
    clearAllTaskRowMetadataMenuOpenTimers();
    suppressRowClickRef.current = true;

    const currentPointerMenu = getTaskListPointerMenuSnapshot();
    clearTaskRowMenuCloseTimer();
    if (
      currentPointerMenu?.taskId === task.id &&
      currentPointerMenu.view === "main"
    ) {
      if (hoverOpenedTaskRowMenuTaskIdRef.current === task.id) {
        // Menu was opened by hovering: a click pins it open instead of closing it.
        hoverOpenedTaskRowMenuTaskIdRef.current = null;
        const selectTaskForMenu =
          onSelectTaskImmediate ?? onSelectTaskQuiet ?? onSelectTask;
        if (task.id !== selectedTaskIdRef.current) {
          selectTaskForMenu(task.id);
        }
        return;
      }
      closeTaskMenus();
      return;
    }

    hoverOpenedTaskRowMenuTaskIdRef.current = null;
    const position = computeTaskRowMenuAnchorPosition(anchor);
    const menuState: TaskListPointerContextMenuState = {
      taskId: task.id,
      task,
      x: position.x,
      y: position.y,
      bottom: position.bottom,
      view: "main",
    };

    setOpenDatePickerTaskId(null);
    setOpenMenuTaskId(null);
    setOpenLabelMenuTaskId(null);
    setOpenMoveMenuTaskId(null);
    setOpenPriorityMenuTaskId(null);
    resetLabelMenuState();
    resetMoveMenuState();
    initLabelMenuForTask(task.id);
    openTaskListPointerMenu(menuState);

    const selectTaskForMenu =
      onSelectTaskImmediate ?? onSelectTaskQuiet ?? onSelectTask;
    const taskId = task.id;
    const previousSelectedTaskId = selectedTaskIdRef.current;
    queueMicrotask(() => {
      if (taskId !== previousSelectedTaskId) {
        selectTaskForMenu(taskId);
      }
    });
  }

  function openTaskRowMenuFromHover(task: TaskListItem, anchor: HTMLElement) {
    clearTaskRowMenuCloseTimer();

    const currentPointerMenu = getTaskListPointerMenuSnapshot();
    if (currentPointerMenu?.taskId === task.id) return;

    const position = computeTaskRowMenuAnchorPosition(anchor);

    clearAllTaskRowMetadataMenuCloseTimers();
    setOpenDatePickerTaskId(null);
    setOpenMenuTaskId(null);
    setOpenLabelMenuTaskId(null);
    setOpenMoveMenuTaskId(null);
    setOpenPriorityMenuTaskId(null);
    resetLabelMenuState();
    resetMoveMenuState();
    initLabelMenuForTask(task.id);
    hoverOpenedTaskRowMenuTaskIdRef.current = task.id;
    openTaskListPointerMenu({
      taskId: task.id,
      task,
      x: position.x,
      y: position.y,
      bottom: position.bottom,
      view: "main",
    });
  }

  /** Hovering the three-dots icon previews the row menu without selecting the task. */
  function hoverOpenTaskRowMenu(task: TaskListItem, anchor: HTMLElement) {
    clearAllTaskRowMetadataMenuOpenTimers();
    clearTaskRowMenuCloseTimer();

    const currentPointerMenu = getTaskListPointerMenuSnapshot();
    if (currentPointerMenu?.taskId === task.id) return;

    taskRowMenuOpenTimerRef.current = window.setTimeout(() => {
      taskRowMenuOpenTimerRef.current = null;
      openTaskRowMenuFromHover(task, anchor);
    }, TASK_ROW_METADATA_MENU_HOVER_OPEN_MS);
  }

  function scheduleCloseTaskRowMenu() {
    clearTaskRowMenuOpenTimer();
    clearTaskRowMenuCloseTimer();
    if (hoverOpenedTaskRowMenuTaskIdRef.current === null) return;

    taskRowMenuCloseTimerRef.current = window.setTimeout(() => {
      taskRowMenuCloseTimerRef.current = null;
      const hoverTaskId = hoverOpenedTaskRowMenuTaskIdRef.current;
      hoverOpenedTaskRowMenuTaskIdRef.current = null;
      if (hoverTaskId === null) return;
      if (getTaskListPointerMenuSnapshot()?.taskId !== hoverTaskId) return;
      closeTaskMenus();
    }, ADD_TASK_METADATA_MENU_HOVER_CLOSE_MS);
  }

  function pinHoverOpenedTaskRowMenu() {
    clearTaskRowMenuCloseTimer();
    hoverOpenedTaskRowMenuTaskIdRef.current = null;
  }

  function openLabelMenu(taskId: string) {
    clearAllTaskRowMetadataMenuOpenTimers();
    if (
      openLabelMenuTaskId === taskId &&
      pointerContextMenu?.taskId !== taskId
    ) {
      setOpenLabelMenuTaskId(null);
      resetLabelMenuState();
      return;
    }

    setOpenDatePickerTaskId(null);
    setOpenMenuTaskId(null);
    setOpenMoveMenuTaskId(null);
    setOpenPriorityMenuTaskId(null);
    resetMoveMenuState();
    initLabelMenuForTask(taskId);
    if (pointerContextMenu?.taskId === taskId) {
      updateTaskListPointerMenu((current) =>
        current ? { ...current, view: "label" } : current,
      );
      return;
    }

    closeTaskListPointerMenu();
    setOpenLabelMenuTaskId(taskId);
  }

  function openMoveMenu(taskId: string) {
    setOpenMenuTaskId(null);
    setOpenLabelMenuTaskId(null);
    setOpenPriorityMenuTaskId(null);
    resetLabelMenuState();
    setMoveQuery("");
    if (pointerContextMenu?.taskId === taskId) {
      updateTaskListPointerMenu((current) =>
        current ? { ...current, view: "moveTo" } : current,
      );
      return;
    }

    closeTaskListPointerMenu();
    setOpenMoveMenuTaskId(taskId);
  }

  function handleMoveTaskToList(taskId: string, targetListId: string) {
    if (!onMoveTaskToList) return;

    const task = orderedTasks.find((item) => item.id === taskId);
    if (!task) return;

    const sourceListId = resolveTaskListId(task);
    if (!sourceListId || sourceListId === targetListId) return;

    onMoveTaskToList(taskId, sourceListId, targetListId);
    closeTaskMenus();
  }

  async function handleToggleLabel(taskId: string, labelId: string) {
    if (!onToggleTaskLabel) return;

    let nextAssigned = false;

    setAssignedLabelIds((current) => {
      const isAssigned = current.includes(labelId);
      nextAssigned = !isAssigned;
      return isAssigned
        ? current.filter((id) => id !== labelId)
        : current.includes(labelId)
          ? current
          : [...current, labelId];
    });
    setIsLabelSubmitting(true);

    try {
      const updatedTags = await onToggleTaskLabel(
        taskId,
        labelId,
        nextAssigned,
      );
      setAssignedLabelIds(updatedTags.map((tag) => tag.id));
    } catch {
      setAssignedLabelIds((current) =>
        nextAssigned
          ? current.filter((id) => id !== labelId)
          : current.includes(labelId)
            ? current
            : [...current, labelId],
      );
      return;
    } finally {
      setIsLabelSubmitting(false);
    }
  }

  async function handleCreateLabel(
    taskId: string,
    label: string,
    color: string,
  ) {
    const trimmed = label.trim();
    if (!trimmed) return;

    setIsLabelSubmitting(true);

    try {
      const tag = await createLabel(trimmed, color);
      setAvailableLabels((current) => {
        if (current.some((item) => item.id === tag.id)) {
          return current;
        }

        return [...current, tag].sort((a, b) =>
          a.label.localeCompare(b.label, undefined, { sensitivity: "base" }),
        );
      });

      if (onToggleTaskLabel) {
        const updatedTags = await onToggleTaskLabel(taskId, tag.id, true);
        setAssignedLabelIds(updatedTags.map((item) => item.id));
      } else {
        setAssignedLabelIds((current) =>
          current.includes(tag.id) ? current : [...current, tag.id],
        );
      }

      setLabelQuery("");
      onLabelsChanged?.();
    } catch {
      return;
    } finally {
      setIsLabelSubmitting(false);
    }
  }

  function handleSelectTaskDueDate(taskId: string, dateValue: string | null) {
    if (!onSetTaskDueDate) return;
    void onSetTaskDueDate(taskId, dateValue);
    if (dateValue === null) {
      setOpenDatePickerTaskId(null);
    } else {
      clearTaskRowDateMenuCloseTimer();
    }
  }

  function handleSetTaskDueDateFromMenu(taskId: string, dateValue: string) {
    onSetTaskDueDate?.(taskId, dateValue);
    closeTaskMenus();
  }

  function handleClearTaskDueDateFromMenu(taskId: string) {
    handleSelectTaskDueDate(taskId, null);
    closeTaskMenus();
  }

  function handleRescheduleAllOverdueToToday() {
    if (!onRescheduleTaskToToday) return;
    for (const task of filteredOverdueVisibleTasks) {
      onRescheduleTaskToToday(task.id);
    }
  }

  function handleOpenCustomDatePicker(taskId: string) {
    openDatePicker(taskId);
  }

  function handleSaveTaskDueTime(
    taskId: string,
    dueTime: TaskDueTime,
    options?: { keepOpen?: boolean },
  ) {
    onSetTaskDueTime?.(taskId, dueTime);
    if (!options?.keepOpen) {
      setOpenDatePickerTaskId(null);
    }
  }

  async function handleSaveTaskRecurrence(
    taskId: string,
    rule: TaskRecurrenceRule | null,
  ) {
    await onSetTaskRecurrence?.(taskId, rule);
  }

  function handleConvertTaskToNote(taskId: string) {
    closeTaskMenus();
    void onConvertTaskToNote?.(taskId);
  }

  async function handleAddSubtask(taskId: string) {
    if (!onAddSubtask) return;

    closeTaskMenus();
    setSubtasksExpandedByTaskId((current) => {
      saveSubtasksExpanded(taskId, true);
      return { ...current, [taskId]: true };
    });
    const subtask = await onAddSubtask(taskId);
    if (!subtask) return;

    startTitleEdit(subtask, { selectAll: true });
  }

  function handleDuplicateTask(taskId: string) {
    closeTaskMenus();
    void onDuplicateTask?.(taskId, {
      insertAfterTaskId:
        activeSort === null || isManualSortOption(activeSort) ? taskId : null,
    });
  }

  function handleDeleteTask(taskId: string) {
    closeTaskMenus();
    void onDeleteTask?.(taskId);
  }

  function handleBulkConvertToNotes() {
    if (!onConvertTaskToNote) return;

    closeTaskMenus();
    for (const taskId of bulkSelectedTaskIds) {
      const task = tasksById.get(taskId);
      if (task && !task.isNote) {
        void onConvertTaskToNote(taskId);
      }
    }
    clearBulkSelection();
  }

  function handleBulkConvertToTasks() {
    if (!onConvertTaskToNote) return;

    closeTaskMenus();
    for (const taskId of bulkSelectedTaskIds) {
      const task = tasksById.get(taskId);
      if (task?.isNote) {
        void onConvertTaskToNote(taskId);
      }
    }
    clearBulkSelection();
  }

  function handleBulkDelete() {
    if (!onDeleteTask) return;

    closeTaskMenus();
    for (const taskId of bulkSelectedTaskIds) {
      void onDeleteTask(taskId);
    }
    clearBulkSelection();
  }

  useEffect(() => {
    if (!bulkSelectionSummary.active) return;

    function handlePointerDown(event: MouseEvent) {
      if (event.button !== 0) return;

      const target = event.target;
      if (!(target instanceof Element)) {
        clearBulkSelection();
        return;
      }

      if (target.closest("[data-task-bulk-edit-bar]")) return;
      if (target.closest("[data-task-id]")) return;
      clearBulkSelection();
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      clearBulkSelection();
    }

    document.addEventListener("mousedown", handlePointerDown, true);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown, true);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [bulkSelectionSummary.active, clearBulkSelection]);

  function handleSelectTaskPriority(taskId: string, priority: number) {
    onSetTaskPriority?.(taskId, priority);
    closeTaskMenus();
  }

  function handleToggleTaskImportant(task: TaskListItem) {
    onSetTaskImportant?.(task.id, !task.important);
    closeTaskMenus();
  }

  function handleClearTaskPriority(taskId: string) {
    onSetTaskPriority?.(taskId, null);
    closeTaskMenus();
  }

  function handleTaskContextMenu(
    event: React.MouseEvent<HTMLElement>,
    task: TaskListItem,
  ) {
    event.preventDefault();
    event.stopPropagation();
    pinHoverOpenedTaskRowMenu();

    const position = clampPointerContextMenuPosition(
      event.clientX,
      event.clientY,
    );

    const menuState: TaskListPointerContextMenuState = {
      taskId: task.id,
      task,
      x: position.x,
      y: position.y,
      view: "main",
    };

    setOpenDatePickerTaskId(null);
    setOpenMenuTaskId(null);
    setOpenLabelMenuTaskId(null);
    setOpenMoveMenuTaskId(null);
    setOpenPriorityMenuTaskId(null);
    resetLabelMenuState();
    resetMoveMenuState();
    initLabelMenuForTask(task.id);

    openTaskListPointerMenu(menuState);

    const selectTaskForMenu =
      onSelectTaskImmediate ?? onSelectTaskQuiet ?? onSelectTask;
    const taskId = task.id;
    const previousSelectedTaskId = selectedTaskIdRef.current;
    queueMicrotask(() => {
      if (taskId !== previousSelectedTaskId) {
        selectTaskForMenu(taskId);
      }
    });
  }

  function handleTaskListContextMenu(event: React.MouseEvent<HTMLUListElement>) {
    if (event.defaultPrevented) return;

    const target = event.target;
    if (!(target instanceof Element)) return;

    const row = target.closest("[data-task-id]");
    if (!(row instanceof HTMLElement)) return;

    const taskId = row.dataset.taskId;
    if (!taskId) return;

    const task = tasksById.get(taskId);
    if (!task) return;

    handleTaskContextMenu(event, task);
  }

  function handleDragMove(event: PointerEvent) {
    const dragState = dragStateRef.current;
    if (!dragState) return;

    dragState.lastPointerX = event.clientX;
    dragState.lastPointerY = event.clientY;

    const list =
      dragState.section === "pinned"
        ? pinnedListRef.current
        : listRef.current;

    if (enableSidebarListDragDrop) {
      const targetListId = resolveSidebarListFromPoint(
        event.clientX,
        event.clientY,
      );

      if (targetListId) {
        const sourceTask = tasksById.get(dragState.sourceTaskId);
        const sourceListId = sourceTask
          ? resolveTaskListId(sourceTask)
          : listId;
        const isValidTarget =
          Boolean(sourceListId) && targetListId !== sourceListId;
        const nextDropTargetKey = getSidebarListDropTargetKey(
          dragState.sourceTaskId,
          targetListId,
        );

        if (nextDropTargetKey !== dragState.lastSidebarListDropTargetKey) {
          dragState.lastSidebarListDropTargetKey = nextDropTargetKey;
          onSidebarListDropTargetChange?.(
            isValidTarget
              ? {
                  taskId: dragState.sourceTaskId,
                  taskName: dragState.sourceTaskName,
                  listId: targetListId,
                }
              : null,
          );
        }

        if (dragState.lastCalendarDropTargetKey !== null) {
          dragState.lastCalendarDropTargetKey = null;
          onCalendarDropTargetChange?.(null);
        }

        setDropIndicator((current) => (current === null ? current : null));
        clearListDragVisuals(dragState);
        dragState.appliedNestSignal = 0;
        dragState.sourceRow.classList.remove("task-row-calendar-drag-source");
        dragState.sourceRow.classList.add(
          "task-row-dragging",
          "task-row-sidebar-drag-source",
        );
        return;
      }

      if (dragState.lastSidebarListDropTargetKey !== null) {
        dragState.lastSidebarListDropTargetKey = null;
        onSidebarListDropTargetChange?.(null);
      }
      dragState.sourceRow.classList.remove("task-row-sidebar-drag-source");
    }

    if (enableCalendarDragDrop) {
      const dropSlot = resolveCalendarSlotFromPoint(
        event.clientX,
        event.clientY,
      );

      if (dropSlot) {
        const nextDropTargetKey = getCalendarDropTargetKey({
          ...dropSlot,
          taskId: dragState.sourceTaskId,
          taskName: dragState.sourceTaskName,
        });

        if (nextDropTargetKey !== dragState.lastCalendarDropTargetKey) {
          dragState.lastCalendarDropTargetKey = nextDropTargetKey;
          onCalendarDropTargetChange?.({
            ...dropSlot,
            taskId: dragState.sourceTaskId,
            taskName: dragState.sourceTaskName,
          });
        }

        setDropIndicator((current) => (current === null ? current : null));
        clearListDragVisuals(dragState);
        dragState.appliedNestSignal = 0;
        dragState.sourceRow.classList.add(
          "task-row-dragging",
          "task-row-calendar-drag-source",
        );
        return;
      }

      if (dragState.lastCalendarDropTargetKey !== null) {
        dragState.lastCalendarDropTargetKey = null;
        onCalendarDropTargetChange?.(null);
      }
      dragState.sourceRow.classList.remove("task-row-calendar-drag-source");
    }

    if (!list) return;

    ensureListDragVisuals(dragState, event.clientX, event.clientY);

    const rows = getTaskRowElements(list);
    let dropIndex = getTaskDropIndex(
      event.clientY,
      rows,
      dragState.sourceIndex,
    );

    const listRect = list.getBoundingClientRect();
    const hasChildBlock = dragState.blockIds.length > 1;
    const sourceParentId = dragState.sourceParentId;
    const hierarchyIntent = !subtasksEnabled || hasChildBlock
      ? "root"
      : resolveHierarchyDragIntent(
          event.clientX,
          dragState.startClientX,
          sourceParentId,
        );
    dragState.hierarchyIntent = hierarchyIntent;

    const nestSignalOffset =
      hierarchyIntent === "nest" || hierarchyIntent === "keep"
        ? NEST_SIGNAL_OFFSET_PX
        : 0;
    if (nestSignalOffset !== dragState.appliedNestSignal) {
      dragState.appliedNestSignal = nestSignalOffset;
    }

    if (dragState.dragGhost) {
      updateTaskDragGhostPosition(
        dragState.dragGhost,
        event.clientX,
        event.clientY,
        dragState.ghostPointerOffsetX,
        dragState.ghostPointerOffsetY,
        nestSignalOffset,
      );
    }

    if (sourceParentId && hierarchyIntent === "keep") {
      dropIndex = clampSubtaskKeepDropIndex(
        dragState.taskIds,
        dragState.sourceIndex,
        dropIndex,
        sourceParentId,
        tasksById,
      );
    }

    dragState.dropIndex = dropIndex;

    let indicatorTop: number;

    if (dropIndex >= rows.length) {
      const lastRow = rows[rows.length - 1];
      if (!lastRow) return;
      const rect = lastRow.getBoundingClientRect();
      indicatorTop = rect.bottom - listRect.top;
    } else {
      const targetRow = rows[dropIndex];
      const rect = targetRow.getBoundingClientRect();
      indicatorTop = rect.top - listRect.top;
    }

    const indent = getDropIndicatorIndent(
      hierarchyIntent,
      dropIndex,
      sourceParentId,
    );

    setDropIndicator({ top: indicatorTop, section: dragState.section, indent });
  }

  function beginTaskDrag(
    sourceRow: HTMLElement,
    pointerId: number,
    sourceIndex: number,
    sourceTaskId: string,
    taskIds: string[],
    blockIds: string[],
    section: "pinned" | "unpinned",
    sourceParentId: string | null,
    startClientX: number,
    startClientY: number,
  ) {
    const list =
      section === "pinned" ? pinnedListRef.current : listRef.current;
    let activeRow = sourceRow;
    if (!activeRow.isConnected && list) {
      activeRow =
        getTaskRowElements(list).find(
          (row) => row.dataset.taskId === sourceTaskId,
        ) ?? sourceRow;
    }

    const rows = list ? getTaskRowElements(list) : [];
    const activeIndex = rows.indexOf(activeRow);
    const resolvedIndex = activeIndex >= 0 ? activeIndex : sourceIndex;

    dragStateRef.current = {
      sourceRow: activeRow,
      captureTarget: activeRow,
      sourceIndex: resolvedIndex,
      dropIndex: resolvedIndex,
      sourceTaskId,
      sourceTaskName: tasksById.get(sourceTaskId)?.name ?? "",
      taskIds,
      blockIds,
      pointerId,
      section,
      hierarchyIntent: sourceParentId ? "keep" : "root",
      sourceParentId,
      lastPointerX: 0,
      lastPointerY: 0,
      startClientX,
      startClientY,
      rowHeight: activeRow.getBoundingClientRect().height,
      appliedNestSignal: null,
      lastCalendarDropTargetKey: null,
      lastSidebarListDropTargetKey: null,
      dragGhost: null,
      ghostPointerOffsetX: startClientX - activeRow.getBoundingClientRect().left,
      ghostPointerOffsetY: startClientY - activeRow.getBoundingClientRect().top,
    };

    ensureListDragVisuals(
      dragStateRef.current,
      startClientX,
      startClientY,
    );
    if (dragStateRef.current.dragGhost) {
      updateTaskDragGhostPosition(
        dragStateRef.current.dragGhost,
        startClientX,
        startClientY,
        dragStateRef.current.ghostPointerOffsetX,
        dragStateRef.current.ghostPointerOffsetY,
        0,
      );
    }
    trySetPointerCapture(activeRow, pointerId);
    activeRow.style.cursor = "grabbing";
    document.body.style.cursor = "grabbing";
    document.addEventListener("pointermove", handleDragMove);
    document.addEventListener("pointerup", handleDragEnd);
    document.addEventListener("pointercancel", handleDragEnd);
  }

  function handleDragEnd() {
    const dragState = dragStateRef.current;
    const wasDragging = dragState !== null;

    document.removeEventListener("pointermove", handleDragMove);
    document.removeEventListener("pointerup", handleDragEnd);
    document.removeEventListener("pointercancel", handleDragEnd);
    document.body.style.cursor = "";

    if (dragState) {
      tryReleasePointerCapture(dragState.captureTarget, dragState.pointerId);
      clearListDragVisuals(dragState);
      dragState.sourceRow.classList.remove(
        "task-row-dragging",
        "task-row-calendar-drag-source",
        "task-row-sidebar-drag-source",
      );
      dragState.sourceRow.style.cursor = "";
    }

    setDropIndicator(null);

    if (
      enableSidebarListDragDrop &&
      dragState &&
      dragState.lastSidebarListDropTargetKey !== null
    ) {
      dragState.lastSidebarListDropTargetKey = null;
      onSidebarListDropTargetChange?.(null);
    }

    if (
      enableSidebarListDragDrop &&
      dragState &&
      onMoveTaskToList
    ) {
      const targetListId = resolveSidebarListFromPoint(
        dragState.lastPointerX,
        dragState.lastPointerY,
      );

      if (targetListId) {
        handleMoveTaskToList(dragState.sourceTaskId, targetListId);

        if (wasDragging) {
          suppressRowClickRef.current = true;
        }

        dragStateRef.current = null;
        return;
      }
    }

    if (
      enableCalendarDragDrop &&
      dragState &&
      dragState.lastCalendarDropTargetKey !== null
    ) {
      dragState.lastCalendarDropTargetKey = null;
      onCalendarDropTargetChange?.(null);
    }

    if (
      dragState &&
      enableCalendarDragDrop &&
      onSetTaskDueDate
    ) {
      const dropSlot = resolveCalendarSlotFromPoint(
        dragState.lastPointerX,
        dragState.lastPointerY,
      );

      if (dropSlot) {
        onSetTaskDueDate(dragState.sourceTaskId, dropSlot.dateKey);

        if (dropSlot.dueTimeMinutes !== null && onSetTaskDueTime) {
          onSetTaskDueTime(dragState.sourceTaskId, {
            dueTimeMinutes: dropSlot.dueTimeMinutes,
            dueDurationMinutes: null,
            dueTimeZone: "floating",
          });
        }

        if (wasDragging) {
          suppressRowClickRef.current = true;
        }

        dragStateRef.current = null;
        return;
      }
    }

    if (dragState && listId && onReorderTasks && canReorder) {
      let dropIndex = dragState.dropIndex;

      if (
        dragState.sourceParentId &&
        dragState.hierarchyIntent === "keep"
      ) {
        dropIndex = clampSubtaskKeepDropIndex(
          dragState.taskIds,
          dragState.sourceIndex,
          dropIndex,
          dragState.sourceParentId,
          tasksById,
        );
      }

      const nextVisibleIds = reorderVisibleTaskIds(
        dragState.taskIds,
        dragState.sourceIndex,
        dropIndex,
        dragState.blockIds,
      );
      const nextIds = expandSectionReorderIds(
        nextVisibleIds,
        orderedTasks,
        dragState.section,
      );

      const orderChanged =
        nextVisibleIds.join(",") !== dragState.taskIds.join(",");
      const hierarchyIntentByTaskId = new Map([
        [dragState.sourceTaskId, dragState.hierarchyIntent],
      ]);
      const parentUpdates = subtasksEnabled
        ? collectParentUpdates(
            orderedTasks,
            nextVisibleIds,
            [dragState.sourceTaskId],
            hierarchyIntentByTaskId,
            tasksById,
          )
        : [];
      const parentChanged = parentUpdates.length > 0;

      if (orderChanged || parentChanged) {
        pushSortOrderUndoSnapshot();
        setActiveSort(MANUAL_SORT_OPTION);

        let nextOrderedTasks =
          dragState.section === "pinned"
            ? mergeReorderedPinnedTasks(orderedTasks, nextIds)
            : mergeReorderedUnpinnedTasks(orderedTasks, nextIds);

        if (parentUpdates.length > 0) {
          const parentByTaskId = new Map(
            parentUpdates.map((update) => [update.taskId, update.parentId]),
          );
          nextOrderedTasks = nextOrderedTasks.map((task) =>
            parentByTaskId.has(task.id)
              ? { ...task, parentId: parentByTaskId.get(task.id)! }
              : task,
          );
        }

        setOrderedTasks(nextOrderedTasks);
        onReorderTasks(
          listId,
          nextIds,
          dragState.section,
          parentUpdates,
        );
      }
    }

    if (wasDragging) {
      suppressRowClickRef.current = true;
    }

    dragStateRef.current = null;
  }

  function handleRowPointerDown(
    event: React.PointerEvent<HTMLLIElement>,
    taskId: string,
    section: "pinned" | "unpinned",
  ) {
    if ((!canReorder && !enableCalendarDragDrop && !enableSidebarListDragDrop) || event.button !== 0) return;
    if (!shouldStartRowDrag(event.target)) return;

    const list =
      section === "pinned" ? pinnedListRef.current : listRef.current;
    if (!list) return;

    const rows = getTaskRowElements(list);
    const sourceRow = rows.find((row) => row.dataset.taskId === taskId);
    if (!sourceRow) return;

    const dragRow = sourceRow;
    const sourceIndex = rows.indexOf(dragRow);
    if (sourceIndex < 0) return;

    const visibleTasks =
      section === "pinned"
        ? filteredPinnedVisibleTasks
        : filteredUnpinnedVisibleTasks;
    const taskIds = visibleTasks.map((task) => task.id);
    const blockIds = getDragBlockIds(taskIds, sourceIndex, tasksById);
    const sourceParentId = tasksById.get(taskId)?.parentId ?? null;

    const captureTarget = dragRow;
    const startX = event.clientX;
    const startY = event.clientY;
    const pointerId = event.pointerId;
    let dragStarted = false;

    trySetPointerCapture(captureTarget, pointerId);

    dragRow.style.cursor = "move";
    document.body.style.cursor = "move";

    function clearPendingListeners() {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("pointercancel", onPointerUp);
    }

    function onPointerMove(moveEvent: PointerEvent) {
      if (moveEvent.pointerId !== pointerId) return;

      if (dragStarted) return;

      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (Math.hypot(dx, dy) < ROW_DRAG_THRESHOLD_PX) return;

      dragStarted = true;
      clearPendingListeners();
      beginTaskDrag(
        dragRow,
        pointerId,
        sourceIndex,
        taskId,
        taskIds,
        blockIds,
        section,
        sourceParentId,
        startX,
        startY,
      );
    }

    function onPointerUp(upEvent: PointerEvent) {
      if (upEvent.pointerId !== pointerId) return;
      clearPendingListeners();
      if (!dragStarted) {
        tryReleasePointerCapture(captureTarget, pointerId);
        dragRow.style.cursor = "";
        document.body.style.cursor = "";
      }
    }

    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerUp);
  }

  function renderRecentEditGroups(
    taskItems: Array<TaskListItem & { depth?: number }>,
  ) {
    const now = Date.now();
    const groups: Array<{
      label: string;
      items: Array<TaskListItem & { depth?: number }>;
    }> = [];

    // The order is frozen while the view is open, so an item edited in place
    // can carry a newer label than its neighbours; keep it in the current
    // group instead of repeating a heading.
    const seenLabels = new Set<string>();
    for (const task of taskItems) {
      const label = getRecentEditGroupLabel(getContentEditedAtMs(task), now);
      const last = groups[groups.length - 1];
      if (last && (last.label === label || seenLabels.has(label))) {
        last.items.push(task);
      } else {
        seenLabels.add(label);
        groups.push({ label, items: [task] });
      }
    }

    return groups.map((group, index) => (
      <Fragment key={group.label}>
        <li
          aria-hidden="true"
          className={`pointer-events-none select-none px-4 pb-[3px] text-[10.5px] font-semibold uppercase tracking-wide text-[#b9b9d2] dark:ptxt-400 ${
            index === 0 ? "pt-[5px]" : "pt-3"
          }`}
        >
          {group.label}
        </li>
        {renderTaskItems(group.items, "unpinned")}
      </Fragment>
    ));
  }

  function renderTaskItems(
    taskItems: Array<TaskListItem & { depth?: number }>,
    section: "pinned" | "unpinned",
    options?: {
      showRescheduleToTodayButton?: boolean;
      hideTaskPriorityUi?: boolean;
    },
  ) {
    const showRescheduleToTodayButton =
      Boolean(options?.showRescheduleToTodayButton) &&
      Boolean(onRescheduleTaskToToday);
    const hideTaskPriorityUi = Boolean(options?.hideTaskPriorityUi);
    const hasLabelActions = Boolean(onToggleTaskLabel);
    const hasMoveActions = Boolean(onMoveTaskToList) && lists.length > 1;
    const useWiderRowPadding =
      title === "Today" || title === "Important" || recentEditsView;
    const recentEditsNow = recentEditsView ? Date.now() : 0;
    return taskItems.map((task) => {
      const depth = task.depth ?? 0;
      const parentSubtaskCountForTask = subtaskCountByParentId.get(task.id) ?? 0;

      return (
        <TaskListTaskRow
          key={task.id}
          task={task}
          depth={depth}
          isCompleting={completingTaskIds.has(task.id)}
          showCompletionBackground={
            completingTaskIds.has(task.id) &&
            !completingWithoutBackgroundTaskIds?.has(task.id)
          }
          useFastCompletionAnimation={completingWithoutBackgroundTaskIds?.has(
            task.id,
          )}
          isCheckAnimating={checkAnimatingTaskIds?.has(task.id) ?? false}
          selectedTaskId={selectedTaskId}
          isBulkSelected={bulkSelectedTaskIdSet.has(task.id)}
          isKeyboardNavigating={isKeyboardNavigating}
          editingTaskId={editingTaskId}
          titleDraft={titleDraft}
          selectAllTitleOnEdit={selectAllTitleEditTaskId === task.id}
          showDragHandle={canReorder || enableCalendarDragDrop || enableSidebarListDragDrop}
          onTitleEditReady={handleTitleEditReady}
          openDatePickerTaskId={openDatePickerTaskId}
          isPointerMenuOpen={pointerContextMenu?.taskId === task.id}
          openLabelMenuTaskId={openLabelMenuTaskId}
          openMoveMenuTaskId={openMoveMenuTaskId}
          openPriorityMenuTaskId={openPriorityMenuTaskId}
          lists={moveTargetLists}
          currentListId={resolveTaskListId(task)}
          moveQuery={moveQuery}
          availableLabels={availableLabels}
          assignedLabelIds={assignedLabelIds}
          labelQuery={labelQuery}
          isLabelSubmitting={isLabelSubmitting}
          taskDateMenuRef={taskDateMenuRef}
          taskLabelMenuRef={taskLabelMenuRef}
          taskPriorityMenuRef={taskPriorityMenuRef}
          taskContextMenuRef={taskContextMenuRef}
          dueDateLabel={formatTaskDueDateLabel(task.dueDate)}
          recentEditSubline={
            recentEditsView
              ? [
                  task.listName,
                  formatRecentEditTime(
                    getContentEditedAtMs(task),
                    recentEditsNow,
                    timeFormatPreference,
                  ),
                ]
                  .filter(Boolean)
                  .join(" · ")
              : null
          }
          onTaskClick={handleTaskClick}
          onTaskContextMenu={handleTaskContextMenu}
          onToggleTask={onToggleTask}
          onTitleDraftChange={(taskId, value) => {
            setTitleDraft(value);
            if (value.trim()) {
              onTaskNameChange?.(taskId, value);
            }
          }}
          onCommitTitleEdit={handleTitleEditBlur}
          onTitleKeyDown={handleTitleKeyDown}
          onTaskDragStart={(event, taskId) =>
            handleRowPointerDown(event, taskId, section)
          }
          onToggleDatePicker={toggleDatePicker}
          onOpenDatePicker={openDatePicker}
          onHoverOpenDatePicker={hoverOpenTaskDatePicker}
          onScheduleCloseDatePicker={scheduleCloseTaskDatePicker}
          onDateInputFocusChange={handleTaskDateInputFocusChange}
          onKeepTaskDatePickerOpen={clearTaskRowDateMenuCloseTimer}
          onHoverOpenLabelMenu={hoverOpenTaskLabelMenu}
          onScheduleCloseLabelMenu={scheduleCloseTaskLabelMenu}
          onHoverOpenPriorityMenu={hoverOpenTaskPriorityMenu}
          onScheduleClosePriorityMenu={scheduleCloseTaskPriorityMenu}
          onSelectTaskDueDate={handleSelectTaskDueDate}
          onSaveTaskDueTime={handleSaveTaskDueTime}
          onSaveTaskRecurrence={handleSaveTaskRecurrence}
          onOpenTaskRowMenu={openTaskRowMenuFromButton}
          onHoverOpenTaskRowMenu={hoverOpenTaskRowMenu}
          onScheduleCloseTaskRowMenu={scheduleCloseTaskRowMenu}
          onTogglePriorityMenu={togglePriorityMenu}
          onToggleTaskImportant={handleToggleTaskImportant}
          onOpenLabelMenu={openLabelMenu}
          onOpenMoveMenu={openMoveMenu}
          onMoveQueryChange={setMoveQuery}
          onMoveTaskToList={handleMoveTaskToList}
          onLabelQueryChange={setLabelQuery}
          onToggleLabel={(labelId) => handleToggleLabel(task.id, labelId)}
          onCreateLabel={(label, color) =>
            handleCreateLabel(task.id, label, color)
          }
          onSetTaskDueDateFromMenu={handleSetTaskDueDateFromMenu}
          onClearTaskDueDateFromMenu={handleClearTaskDueDateFromMenu}
          onOpenCustomDatePicker={handleOpenCustomDatePicker}
          onSelectTaskPriority={handleSelectTaskPriority}
          onClearTaskPriority={handleClearTaskPriority}
          onConvertTaskToNote={() => handleConvertTaskToNote(task.id)}
          onAddSubtask={handleAddSubtask}
          onDuplicateTask={handleDuplicateTask}
          onDeleteTask={handleDeleteTask}
          onCloseTaskMenu={closeTaskMenus}
          hasDueDateActions={Boolean(onSetTaskDueDate)}
          hasPriorityActions={Boolean(onSetTaskPriority)}
          hasNoteActions={Boolean(onConvertTaskToNote)}
          hasImportantActions={Boolean(onSetTaskImportant)}
          hasLabelActions={hasLabelActions}
          hasMoveActions={hasMoveActions}
          hasSubtaskActions={
            subtasksEnabled &&
            Boolean(onAddSubtask) &&
            !task.parentId &&
            !task.isNote
          }
          hasDuplicateActions={Boolean(onDuplicateTask)}
          hasDeleteActions={Boolean(onDeleteTask)}
          useWiderRowPadding={useWiderRowPadding}
          subtaskCount={depth === 0 ? parentSubtaskCountForTask : 0}
          subtasksExpanded={
            depth === 0
              ? resolveSubtasksExpandedState(
                  task.id,
                  parentSubtaskCountForTask,
                  subtasksExpandedByTaskId,
                )
              : undefined
          }
          onToggleSubtasksExpanded={
            depth === 0 && parentSubtaskCountForTask > 0
              ? () =>
                  toggleSubtasksExpanded(task.id, parentSubtaskCountForTask)
              : undefined
          }
          showSubtaskCollapseToggle={subtasksEnabled}
          onRescheduleToToday={
            showRescheduleToTodayButton
              ? () => onRescheduleTaskToToday?.(task.id)
              : undefined
          }
          hideTaskPriorityUi={hideTaskPriorityUi}
        />
      );
    });
  }

  function renderTodaySectionTaskItems() {
    const taskItems = canReorder
      ? filteredUnpinnedVisibleTasks
      : filteredListTasks.map((task) => ({ ...task, depth: 0 }));
    const { timed, anytime } = splitTodayDaySectionTasks(taskItems);

    return (
      <>
        {timed.length > 0 ? renderTaskItems(timed, "unpinned") : null}
        {anytime.length > 0 ? (
          <>
            <TaskListTodayAnytimeDivider />
            {renderTaskItems(anytime, "unpinned")}
          </>
        ) : null}
      </>
    );
  }

  const pointerMenuSession =
    pointerContextMenu ?? lastPointerContextMenuRef.current;
  const pointerMenuTask = pointerMenuSession?.task ?? null;

  const pointerContextMenuPortal =
    pointerMenuShell.showShell &&
    pointerMenuSession &&
    pointerMenuTask &&
    typeof document !== "undefined"
      ? createPortal(
          <div
            ref={pointerContextMenuRef}
            onMouseEnter={clearTaskRowMenuCloseTimer}
            onMouseLeave={scheduleCloseTaskRowMenu}
            onMouseDownCapture={pinHoverOpenedTaskRowMenu}
          >
            <TaskRowContextMenu
              key={pointerMenuTask.id}
              taskListPanelPopover
              task={pointerMenuTask}
              motionOpen={pointerContextMenu !== null}
              onMotionExited={() => {
                pointerMenuShell.onExited();
                lastPointerContextMenuRef.current = null;
              }}
              view={pointerMenuSession.view}
              lists={moveTargetLists}
              currentListId={resolveTaskListId(pointerMenuTask)}
              moveQuery={moveQuery}
              availableLabels={availableLabels}
              assignedLabelIds={assignedLabelIds}
              labelQuery={labelQuery}
              isLabelSubmitting={isLabelSubmitting}
              fixedPosition={{
                x: pointerMenuSession.x,
                y: pointerMenuSession.y,
                bottom: pointerMenuSession.bottom,
              }}
              onMoveQueryChange={setMoveQuery}
              onLabelQueryChange={setLabelQuery}
              onToggleLabelSelection={(labelId) =>
                handleToggleLabel(pointerMenuTask.id, labelId)
              }
              onCreateLabel={(label, color) =>
                handleCreateLabel(pointerMenuTask.id, label, color)
              }
              onClose={closeTaskMenus}
              onToggleTaskImportant={() =>
                handleToggleTaskImportant(pointerMenuTask)
              }
              onOpenLabelMenu={() => openLabelMenu(pointerMenuTask.id)}
              onOpenMoveMenu={() => openMoveMenu(pointerMenuTask.id)}
              onMoveTaskToList={(targetListId) =>
                handleMoveTaskToList(pointerMenuTask.id, targetListId)
              }
              onSetTaskDueDate={(dateValue) =>
                handleSetTaskDueDateFromMenu(pointerMenuTask.id, dateValue)
              }
              onClearTaskDueDate={() =>
                handleClearTaskDueDateFromMenu(pointerMenuTask.id)
              }
              onOpenCustomDatePicker={() =>
                handleOpenCustomDatePicker(pointerMenuTask.id)
              }
              onSelectTaskPriority={(priority) =>
                handleSelectTaskPriority(pointerMenuTask.id, priority)
              }
              onClearTaskPriority={() =>
                handleClearTaskPriority(pointerMenuTask.id)
              }
              onConvertTaskToNote={() =>
                handleConvertTaskToNote(pointerMenuTask.id)
              }
              onAddSubtask={() => handleAddSubtask(pointerMenuTask.id)}
              onDuplicateTask={() => handleDuplicateTask(pointerMenuTask.id)}
              onDeleteTask={() => handleDeleteTask(pointerMenuTask.id)}
              hasDueDateActions={Boolean(onSetTaskDueDate)}
              hasPriorityActions={Boolean(onSetTaskPriority)}
              hasNoteActions={Boolean(onConvertTaskToNote)}
              hasImportantActions={Boolean(onSetTaskImportant)}
              hasLabelActions={Boolean(onToggleTaskLabel)}
              hasMoveActions={Boolean(onMoveTaskToList) && lists.length > 1}
              hasSubtaskActions={
                subtasksEnabled &&
                Boolean(onAddSubtask) &&
                !pointerMenuTask.parentId &&
                !pointerMenuTask.isNote
              }
              hasDuplicateActions={Boolean(onDuplicateTask)}
              hasDeleteActions={Boolean(onDeleteTask)}
            />
          </div>,
          document.body,
        )
      : null;

  const panelLayoutStyle =
    panelWidth != null
      ? {
          width: resolvedPanelWidth,
          minWidth: TASK_LIST_PANEL_MIN_WIDTH,
          maxWidth: panelMaxWidth,
          flexShrink: 0,
        }
      : title
        ? {
            width: resolvedPanelWidth,
            minWidth: TASK_LIST_PANEL_MIN_WIDTH,
            maxWidth: autoExpandMaxWidth,
            flexShrink: 0,
          }
        : undefined;

  const isAddTaskMetadataPopoverOpen =
    isAddTaskDatePickerOpen ||
    isAddTaskLabelMenuOpen ||
    isAddTaskPriorityMenuOpen;

  return (
    <section
      style={
        panelLayoutStyle || taskListBackground.style
          ? {
              ...panelLayoutStyle,
              ...taskListBackground.style,
            }
          : undefined
      }
      onMouseEnter={onPanelMouseEnter}
      onMouseMove={(event) => {
        if (event.movementX === 0 && event.movementY === 0) return;
        setIsKeyboardNavigating(false);
      }}
      className={`group/tasklist panel-text-scope relative shrink-0 dark:bg-zinc-950 border-l border-l-[#ffffff] ${
        taskListBackground.className
      } ${isListHovered ? "border-l border-l-[#bbbbbb]" : ""} ${
        panelWidth != null || title
          ? "flex min-h-0 flex-col border-r border-zinc-200 dark:border-zinc-800"
          : embedded
            ? "w-[520px] border-r border-zinc-200 dark:border-zinc-800"
            : "w-full min-w-[346px] border-r border-zinc-200 dark:border-zinc-800"
      }`}
    >
      {title ? (
        <div
          className={`relative flex flex-col ${
            panelWidth != null || title ? "min-h-0 flex-1" : ""
          }`}
        >
          {showHeader && (
            <header className="flex items-center justify-between gap-2 border-b border-zinc-200 py-[6px] pl-[8px]! pr-4 dark:border-zinc-800">
              <div
                className={`flex min-w-0 items-center gap-[5px] ${TASK_LIST_PANEL_HEADER_ROW_HEIGHT_CLASS}`}
              >
                {showSidebarMenu && onOpenSidebar ? (
                  <button
                    type="button"
                    aria-label="Open menu"
                    className={`-ml-2 flex ${TASK_LIST_PANEL_HEADER_ROW_HEIGHT_CLASS} w-9 shrink-0 items-center justify-center rounded-lg ptxt-600 hover:bg-zinc-100 dark:ptxt-300 dark:hover:bg-zinc-800 lg:hidden cursor-pointer`}
                    onClick={onOpenSidebar}
                  >
                    <LuMenu className="size-5" aria-hidden="true" />
                  </button>
                ) : null}
                {titleIconKind ? (
                  titleIconKind === "label" ? (
                    <div className="flex shrink-0 flex-col items-center justify-center gap-px self-center">
                      <TaskListTitleIcon
                        kind={titleIconKind}
                        className={getTaskListTitleIconClassName(titleIconKind)}
                      />
                      <div className=" -mb-[5px] text-[6.5px] leading-none text-[#afafaf]">
                        label
                      </div>
                    </div>
                  ) : (
                    <span
                      className={`flex shrink-0 items-center justify-center ${TASK_LIST_PANEL_HEADER_ROW_HEIGHT_CLASS}`}
                    >
                      <TaskListTitleIcon
                        kind={titleIconKind}
                        className={getTaskListTitleIconClassName(titleIconKind)}
                      />
                    </span>
                  )
                ) : null}
                <h1
                  className={`min-w-0 overflow-hidden ml-[2px] mr-1 ${TASK_LIST_PANEL_HEADER_ROW_HEIGHT_CLASS} flex items-center ${
                    isTodayViewHeader ? "shrink-0" : "flex-1"
                  }`}
                >
                  <span
                    className={`block w-full truncate text-[19px] font-semibold leading-none ${
                      isTodayViewHeader
                        ? "text-[#202124] dark:text-zinc-100"
                        : "ptxt-task-list-title"
                    }`}
                    style={
                      isTodayViewHeader ? undefined : taskListTitleGradientTextStyle
                    }
                    title={title}
                  >
                    {title}
                  </span>
                </h1>
                {showListCalendarButton && hasListCalendarItems ? (
                  <div
                    className={`list-calendar-button ml-1 flex shrink-0 items-center rounded-lg ${TASK_LIST_PANEL_HEADER_ROW_HEIGHT_CLASS}`}
                  >
                    <button
                      ref={listCalendarButtonRef}
                      type="button"
                      onClick={onListCalendarClick}
                      onMouseEnter={() => onListCalendarHoverStart?.()}
                      onMouseLeave={() => onListCalendarHoverEnd?.()}
                      aria-pressed={isListCalendarToggleActive}
                      aria-label={`Calendar - ${title}`}
                      className={`group flex ${TASK_LIST_PANEL_HEADER_ROW_HEIGHT_CLASS} items-center overflow-hidden rounded-lg pl-[9px] pr-[9px] transition-[background-color,padding,max-width,opacity] cursor-pointer ${
                        isListCalendarToggleActive
                          ? "bg-[#4873c7] text-white"
                          : "bg-[#f4f6f8] ptxt-700 hover:bg-zinc-250 dark:bg-zinc-800 dark:ptxt-200 dark:hover:bg-zinc-700 border border-[#d9dbe0]"
                      }`}
                    >
                      <LuCalendarCheck2
                        className="size-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span
                        className={`overflow-hidden whitespace-nowrap text-[12px] font-medium transition-[max-width,opacity,padding] duration-200 ease-out ${
                          isListCalendarToggleActive
                            ? "max-w-[12rem] pl-1.5 opacity-100"
                            : "max-w-0 opacity-0 group-hover:max-w-[12rem] group-hover:pl-1.5 group-hover:opacity-100"
                        }`}
                      >
                        Calendar
                      </span>
                    </button>
                  </div>
                ) : null}
              </div>
              <div
                className={`flex shrink-0 items-center gap-1 ${TASK_LIST_PANEL_HEADER_ROW_HEIGHT_CLASS}`}
              >
              {todayHeaderDateLabel ? (
                <span
                  className="mr-1 whitespace-nowrap text-[15px] font-normal leading-none text-[#70757a] dark:text-zinc-400"
                  suppressHydrationWarning
                >
                  {todayHeaderDateLabel}
                </span>
              ) : null}
              {showSortButton && orderedTasks.length >= 2 ? (
                <div
                  className={`relative flex shrink-0 items-center justify-center rounded-[6px] bg-[#fbfbfc] border border-[#e7e7eb] shadow-[0_7px_17px_rgba(0,0,0,0.06)] ${TASK_LIST_PANEL_HEADER_ROW_HEIGHT_CLASS} w-[29px]`}
                  ref={sortMenuRef}
                  onMouseEnter={() => {
                    setSortMenuView("main");
                    setIsSortMenuOpen(true);
                  }}
                  onMouseLeave={(event) => {
                    const next = event.relatedTarget;
                    if (
                      next instanceof Node &&
                      (sortMenuRef.current?.contains(next) ||
                        isTaskListSortGroupFlyoutElement(next))
                    ) {
                      return;
                    }
                    setIsSortMenuOpen(false);
                  }}
                >
                  <button
                    type="button"
                    aria-label={
                      activeSort
                        ? `Sort tasks. Currently ${describeSortOption(activeSort)}`
                        : "Sort tasks"
                    }
                    aria-haspopup="menu"
                    aria-expanded={isSortMenuOpen}
                    className="flex size-[27px] cursor-pointer items-center justify-center rounded-lg p-0 text-[13px] ptxt-500 transition-colors hover:ptxt-900 dark:ptxt-400 dark:hover:ptxt-100"
                  >
                    <BiSortAlt2
                      className="size-[15px] shrink-0"
                      aria-hidden="true"
                    />
                  </button>

                  {isSortMenuOpen ? (
                    <div
                      className="absolute right-0 top-full z-50 pt-1"
                      style={{ minWidth: TASK_LIST_SORT_MENU_MIN_WIDTH_PX }}
                    >
                      <TaskListSortMenu
                        activeSort={activeSort}
                        sortMenuView={sortMenuView}
                        onSortMenuViewChange={setSortMenuView}
                        onApplySort={applySort}
                        onInteractionEnd={() => setIsSortMenuOpen(false)}
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}
              </div>
            </header>
          )}

          <div
            className={`relative flex flex-col overflow-visible pl-[8px] pr-[10px] pt-2 pb-[5px] min-h-[50px] ${
              isAddTaskMetadataPopoverOpen ? "z-[10050]" : "z-20"
            } ${hasTaskListVerticalScrollbar ? "mr-[5.5px]" : ""}`}
          >
            {showAddTask ? (
              <div className="min-w-0 w-full flex-1 overflow-visible">
                <form
                  ref={addTaskFormRef}
                  onSubmit={handleSubmit}
                  onAnimationEnd={(event) => {
                    if (event.animationName !== "add-task-form-reset") return;
                    setIsAddTaskFormResetting(false);
                    setAddTaskRefocusRequest((current) => current + 1);
                  }}
                  className={`add-task-form add-task-form-enter flex min-w-0 w-full pr-1.5 items-center z-[10050] rounded-[9px] border border-[#dfe3ea] bg-[#f8f9fb] py-[3px] pl-3 dark:border-zinc-600 dark:bg-zinc-900 ${
                    hasTaskListVerticalScrollbar ? "w-full" : "w-full"
                  } ${
                    isAddTaskFormResetting ? "add-task-form-reset" : ""
                  }`}
                >
                  <div className="relative flex min-w-0 flex-1 items-center gap-1.5">
                    <input
                      ref={newTaskInputRef}
                      type="text"
                      value={newTaskName}
                      onChange={(event) => setNewTaskName(event.target.value)}
                      placeholder=""
                      aria-label={
                        addItemKind === "note" ? "Note title" : "Task name"
                      }
                      aria-describedby={
                        newTaskParsePreview ? "add-task-nl-preview" : undefined
                      }
                      title="Natural language dates, @labels, p1–p3, and times work here (Ctrl+Enter / Cmd+Enter)"
                      className="add-task-input min-w-0 flex-1 bg-transparent py-1.5 text-sm ptxt-700 outline-none dark:ptxt-50 placeholder:text-[14px]"
                      onKeyDown={(event) => {
                        if (
                          event.key === "Enter" &&
                          !event.nativeEvent.isComposing &&
                          !event.shiftKey
                        ) {
                          event.preventDefault();
                          void submitNewTask();
                          return;
                        }

                        if (event.key === "Escape") {
                          event.preventDefault();
                          if (isAddTaskDatePickerOpenRef.current) {
                            setIsAddTaskDatePickerOpen(false);
                            return;
                          }
                          if (isAddTaskLabelMenuOpen) {
                            setIsAddTaskLabelMenuOpen(false);
                            return;
                          }
                          if (isAddTaskPriorityMenuOpen) {
                            setIsAddTaskPriorityMenuOpen(false);
                            return;
                          }
                          cancelAddTask();
                        }
                      }}
                      onBlur={() => {
                        window.setTimeout(() => {
                          if (keepAddTaskOpenRef.current) return;
                          if (isAddTaskFormResettingRef.current) return;
                          if (isFocusWithinAddTaskForm()) return;

                          cancelAddTask();
                        }, 180);
                      }}
                    />
                    {!newTaskName ? (
                      <span
                        className="add-task-input-hint pointer-events-none absolute inset-y-0 left-0 right-0 z-[1] flex min-w-0 items-center overflow-visible text-[14px] leading-5"
                        aria-hidden="true"
                      >
                        <span className="shrink-0 mr-1">Add </span>
                        <span className="pointer-events-auto relative z-[2] shrink-0 ">
                          <AddItemKindWordSwitch
                            kind={addItemKind}
                            onKindChange={setAddItemKind}
                            hintEmphasis
                            menuRef={addTaskKindMenuRef}
                            inputRef={newTaskInputRef}
                            onMenuOpenChange={(open) => {
                              keepAddTaskOpenRef.current = open;
                            }}
                            onAfterKindSelect={() => {
                              keepAddTaskOpenRef.current = false;
                              newTaskInputRef.current?.focus();
                            }}
                            onTypeWhileMenuOpen={(key) => {
                              setNewTaskName((current) => current + key);
                            }}
                          />
                        </span>
                        {title ? (
                          <span className="flex min-w-0 items-center overflow-hidden">
                            <span className="shrink-0"> in "</span>
                            <span className="min-w-0 truncate">{title}</span>
                            <span className="shrink-0">"</span>
                          </span>
                        ) : (
                          <span className="shrink-0"> — @label p1</span>
                        )}
                      </span>
                    ) : null}
                    {newTaskName ? (
                      <AddItemKindGlyphSwitch
                        kind={addItemKind}
                        onKindChange={setAddItemKind}
                        className="pointer-events-auto absolute left-[3px] top-[2px] z-[3] !h-[15px] !w-[15px]"
                      />
                    ) : null}
                  </div>

                  <div
                    className="group/date-picker relative shrink-0"
                    ref={addTaskDateMenuRef}
                    onMouseEnter={openAddTaskDateMenu}
                    onMouseLeave={scheduleAddTaskDateMenuClose}
                  >
                    <button
                      type="button"
                      data-task-date-picker-trigger
                      aria-label={
                        effectiveNewTaskDueDate
                          ? "Change due date and time"
                          : "Set due date and time"
                      }
                      aria-haspopup="dialog"
                      aria-expanded={isAddTaskDatePickerOpen}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={openAddTaskDateMenu}
                      className={`group flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-[#eef0f3] dark:hover:bg-zinc-800 ${
                        effectiveNewTaskDueDate || effectiveNewTaskDueTime
                          ? "text-[#4873c7] dark:text-[#7da2ff]"
                          : ""
                      }`}
                    >
                      <TaskSetDateIcon className="size-[19px] ptxt-400 group-hover:text-[#91939a]" />
                    </button>
                    {isAddTaskDatePickerOpen || isAddTaskDatePickerShellMounted ? (
                      <div className="absolute left-0 right-0 top-full z-[10050] mt-1 flex justify-center">
                        <TaskDatePickerMenuTransition
                          open={isAddTaskDatePickerOpen}
                          innerRef={addTaskDatePickerRef}
                          motionTransformOrigin="top right"
                          onExited={() => setIsAddTaskDatePickerShellMounted(false)}
                          data-task-date-picker-menu
                          className="w-fit"
                          onMouseEnter={clearAddTaskDateMenuCloseTimer}
                          onMouseLeave={scheduleAddTaskDateMenuClose}
                          onKeyDown={(event) => {
                            if (event.key !== "Escape") return;
                            event.stopPropagation();
                            setIsAddTaskDatePickerOpen(false);
                            newTaskInputRef.current?.focus();
                          }}
                        >
                          <TaskDatePicker
                            className={`relative z-[10050] overflow-visible ${FROSTED_POPOVER_SURFACE_CLASS}`}
                            compactForTaskList
                            onDone={() => setIsAddTaskDatePickerOpen(false)}
                            onKeepPickerOpen={clearAddTaskDateMenuCloseTimer}
                            onDateInputFocusChange={handleTaskDateInputFocusChange}
                            dueDate={effectiveNewTaskDueDate}
                            dueTimeMinutes={
                              effectiveNewTaskDueTime?.dueTimeMinutes ?? null
                            }
                            dueDurationMinutes={
                              effectiveNewTaskDueTime?.dueDurationMinutes ?? null
                            }
                            dueTimeZone={
                              effectiveNewTaskDueTime?.dueTimeZone ?? null
                            }
                            onSelectDate={(dateValue) => {
                              setNewTaskDueDate(dateValue);
                              if (dateValue === null) {
                                setNewTaskDueTime(null);
                              }
                            }}
                            onSaveDueTime={(dueTime) => {
                              setNewTaskDueTime(dueTime);
                            }}
                          />
                        </TaskDatePickerMenuTransition>
                      </div>
                    ) : null}
                  </div>

                  <div
                    className="group/add-label relative shrink-0"
                    ref={addTaskLabelMenuRef}
                    onMouseEnter={openAddTaskLabelMenu}
                    onMouseLeave={scheduleAddTaskLabelMenuClose}
                  >
                    <button
                      type="button"
                      aria-label="label"
                      aria-haspopup="dialog"
                      aria-expanded={isAddTaskLabelMenuOpen}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={openAddTaskLabelMenu}
                      className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-[#eef0f3] dark:hover:bg-zinc-800 ${
                        hasEffectiveAddTaskLabel
                          ? "text-[#4873c7] dark:text-[#7da2ff]"
                          : ""
                      }`}
                    >
                      <LiaTagSolid className="size-4 text-[#acadb2] hover:text-[#767984]" />
                    </button>
                    {addTaskLabelMenuShell.showShell ? (
                      <TaskRowMenuTransition
                        open={isAddTaskLabelMenuOpen}
                        onExited={addTaskLabelMenuShell.onExited}
                        motionTransformOrigin="top center"
                        className="absolute left-1/2 top-full z-[10050] mt-1 w-max -translate-x-1/2"
                      >
                        <div className="w-fit shrink-0">
                          <TaskLabelSelector
                            surface="solid"
                            labels={addTaskAvailableLabels}
                            assignedLabelIds={addTaskLabelIds}
                            query={addTaskLabelQuery}
                            isSubmitting={isAddTaskLabelSubmitting}
                            onQueryChange={setAddTaskLabelQuery}
                            onToggleLabel={(labelId) => {
                              setAddTaskLabelIds((current) =>
                                current.includes(labelId)
                                  ? current.filter((id) => id !== labelId)
                                  : [labelId],
                              );
                              setIsAddTaskLabelMenuOpen(false);
                            }}
                            onCreateLabel={(label, color) =>
                              void handleCreateAddTaskLabel(label, color)
                            }
                            onCancel={() => setIsAddTaskLabelMenuOpen(false)}
                          />
                        </div>
                      </TaskRowMenuTransition>
                    ) : null}
                  </div>

                  <div
                    className="relative shrink-0"
                    ref={addTaskPriorityMenuRef}
                    onMouseEnter={openAddTaskPriorityMenu}
                    onMouseLeave={scheduleAddTaskPriorityMenuClose}
                  >
                    {/*
                      Tooltip hover group wraps only the trigger. If the group
                      wrapped the whole menu, hovering the flag would reveal
                      every option tooltip inside the menu at once.
                    */}
                    <div className="group/add-priority-trigger relative">
                    <button
                      type="button"
                      aria-label="priority"
                      aria-haspopup="dialog"
                      aria-expanded={isAddTaskPriorityMenuOpen}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={openAddTaskPriorityMenu}
                      className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-[#eef0f3] dark:hover:bg-zinc-800 ${
                        effectiveNewTaskPriority !== null
                          ? "text-[#4873c7] dark:text-[#7da2ff]"
                          : ""
                      }`}
                    >
                      <TaskPriorityFlagIcon
                        level={effectiveNewTaskPriority}
                        outline={effectiveNewTaskPriority === null}
                        className="size-[14px] text-[#a3a3b1]! hover:text-[#767984]  ptxt-400!"
                      />
                    </button>
                    </div>
                    {addTaskPriorityMenuShell.showShell ? (
                      <TaskRowMenuTransition
                        open={isAddTaskPriorityMenuOpen}
                        onExited={addTaskPriorityMenuShell.onExited}
                        motionTransformOrigin="top center"
                        className="absolute left-1/2 top-full z-[10050] mt-1 w-max -translate-x-1/2"
                      >
                        <div className="w-fit shrink-0">
                          <TaskPriorityMenu
                            selectedPriority={effectiveNewTaskPriority}
                            onSelectPriority={(priority) => {
                              setNewTaskPriority(priority);
                              setIsAddTaskPriorityMenuOpen(false);
                            }}
                            onClearPriority={() => {
                              setNewTaskPriority(null);
                              setIsAddTaskPriorityMenuOpen(false);
                            }}
                          />
                        </div>
                      </TaskRowMenuTransition>
                    ) : null}
                  </div>

                  <button
                    type="submit"
                    disabled={!canSubmitNewTask}
                    onMouseDown={(event) => event.preventDefault()}
                    className="add-task-submit-button ml-px flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full text-[#f1f1f1] bg-[#6f81c1] px-2.5 text-xs font-medium transition-colors enabled:hover:bg-[#6272a0] disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <LuCheck className="size-3.5" aria-hidden="true" />
                    Add
                  </button>
                </form>
                {newTaskParsePreview ? (
                  <p
                    id="add-task-nl-preview"
                    className="mt-1 px-1 text-[11px] font-medium text-[#4873c7] dark:text-[#7da2ff]"
                  >
                    {newTaskParsePreview}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div
            ref={taskListScrollRef}
            className={
              panelWidth != null || title
                ? `list-panel-scroll list-panel-scroll--tooltip-clearance min-h-0 flex-1 ${
                    showTodayOverdueSection
                      ? "flex flex-col overflow-hidden"
                      : "overflow-y-auto overflow-x-hidden"
                  }${showEntityFilter ? " pb-14" : ""}`
                : undefined
            }
          >
          {showEntityFilter && entityScope !== "all" ? (
            <TaskListEntityFilterActiveChip
              scope={entityScope}
              onClear={() => setEntityScope("all")}
            />
          ) : null}

          {showAddTask && filteredPinnedVisibleTasks.length > 0 && (
            <div className="mb-2 border-b border-zinc-200 bg-zinc-50/40 dark:border-zinc-700 dark:bg-zinc-900/40">
              <p className="px-4 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-[#bebec7] dark:ptxt-400">
                Pinned
              </p>
              <ul
                ref={pinnedListRef}
                className="relative flex flex-col"
                onContextMenu={handleTaskListContextMenu}
              >
                {dropIndicator?.section === "pinned" && (
                  <TaskListDropIndicator
                    top={dropIndicator.top}
                    left={16 + dropIndicator.indent}
                  />
                )}
                {renderTaskItems(filteredPinnedVisibleTasks, "pinned")}
              </ul>
            </div>
          )}

          {showTodayOverdueSection ? (
            <div className="shrink-0 border-b border-zinc-200 dark:border-zinc-700">
              <div className="flex w-full items-center justify-between gap-2 pb-[6.5px] pl-1 pr-4 pt-1">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 cursor-pointer flex-row items-center justify-start gap-1 border-0 bg-transparent text-left text-[10px] font-semibold uppercase tracking-wide text-[#bebec7] outline-none transition-colors hover:text-[#9e9eaf] dark:ptxt-400 dark:hover:ptxt-300"
                  aria-expanded={isTodayOverdueExpanded}
                  aria-label={
                    isTodayOverdueExpanded
                      ? "Collapse overdue tasks"
                      : "Expand overdue tasks"
                  }
                  onClick={() =>
                    setIsTodayOverdueExpanded((expanded) => !expanded)
                  }
                >
                  <span>
                    Overdue ({filteredOverdueVisibleTasks.length})
                  </span>
                  <BiChevronDown
                    className={`size-4 shrink-0 text-[#bebec7] transition-transform dark:ptxt-400 ${
                      isTodayOverdueExpanded ? "rotate-0" : "-rotate-90"
                    }`}
                    aria-hidden
                  />
                </button>
                {onRescheduleTaskToToday ? (
                  <button
                    type="button"
                    className="shrink-0 cursor-pointer border-0 bg-transparent py-0 pl-2 pr-0 -mr-2 text-[10px] font-medium leading-[1.2] tracking-[0.01em] text-[#c8c8d2] outline-none transition-colors duration-[160ms] ease-out normal-case hover:text-[#9e9eaf] focus-visible:text-[#9e9eaf] dark:text-[#71717a] dark:hover:text-[#a1a1aa] dark:focus-visible:text-[#a1a1aa]"
                    onClick={(event) => {
                      event.stopPropagation();
                      handleRescheduleAllOverdueToToday();
                    }}
                  >
                    Reschedule all to today
                  </button>
                ) : null}
              </div>
              {isTodayOverdueExpanded ? (
                <ul
                  className="relative flex max-h-[min(40vh,265px)] flex-col overflow-y-auto overflow-x-hidden"
                  onContextMenu={handleTaskListContextMenu}
                >
                  {renderTaskItems(filteredOverdueVisibleTasks, "unpinned", {
                    showRescheduleToTodayButton: true,
                    hideTaskPriorityUi: true,
                  })}
                </ul>
              ) : null}
            </div>
          ) : null}

          <div
            className={
              showTodayOverdueSection
                ? "flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden"
                : undefined
            }
          >
            {showTodayOverdueSection ? (
              <p className="px-4 pt-[5px] pb-[3px] text-[10.5px] font-semibold uppercase tracking-wide text-[#afafd4] dark:ptxt-400">
                Today
              </p>
            ) : null}

            <ul
              ref={listRef}
              className={`relative flex flex-col ${
                showAddTask && filteredPinnedVisibleTasks.length > 0
                  ? "border-t border-zinc-200 dark:border-zinc-700"
                  : ""
              }`}
              onContextMenu={handleTaskListContextMenu}
            >
              {dropIndicator?.section === "unpinned" && (
                <TaskListDropIndicator
                  top={dropIndicator.top}
                  left={16 + dropIndicator.indent}
                />
              )}

              {listTasks.length === 0 &&
              pinnedVisibleTasks.length === 0 &&
              !showTodayOverdueSection ? (
                <li className="pl-[33px] pr-4 py-3 text-sm ptxt-500 dark:ptxt-400">
                  {title === "Today"
                    ? "No tasks for today"
                    // : title === "Next 7 days"
                    //   ? "No tasks in the next 7 days"
                    : title === "Important"
                      ? "No important tasks"
                      : recentEditsView
                        ? "Notes and tasks you edit appear here"
                      : title === "Calendar"
                        ? "No scheduled tasks"
                        : isLabelFilter
                          ? "No tasks with this label"
                          : "No tasks"}
                </li>
              ) : filteredListTasks.length === 0 &&
                filteredPinnedVisibleTasks.length === 0 ? (
                <li className="pl-[33px] pr-4 py-3 text-sm ptxt-500 dark:ptxt-400">
                  {title === "Today" && showTodayOverdueSection
                    ? "No tasks for today"
                    : entityScope === "notes"
                      ? "No notes"
                      : "No tasks"}
                </li>
              ) : recentEditsView ? (
                renderRecentEditGroups(filteredListTasks)
              ) : title === "Today" ? (
                renderTodaySectionTaskItems()
              ) : (
                renderTaskItems(
                  canReorder ? filteredUnpinnedVisibleTasks : filteredListTasks,
                  "unpinned",
                )
              )}
            </ul>
          </div>

          {showAddTask && listId && filteredCompletedTasks.length > 0 ? (
            <TaskListCompletedSection
              tasks={filteredCompletedTasks}
              listTitle={title}
              selectedTaskId={selectedTaskId}
              expanded={isCompletedOpen}
              onExpandedChange={setIsCompletedOpen}
              onSelectTask={onSelectTask}
              onRestoreTask={onToggleTask}
              onPermanentDeleteTask={
                onPermanentDeleteTask
                  ? (task) => setPendingCompletedPermanentDelete(task)
                  : undefined
              }
            />
          ) : null}
          </div>
        </div>
      ) : (
        <div className="p-4">
          <p className="text-sm ptxt-500 dark:ptxt-400">
            Select a list, Today, or Calendar to view tasks
          </p>
        </div>
      )}

      {bulkSelectionSummary.active ? (
        <TaskListBulkEditBar
          selectedCount={bulkSelectedTaskIds.length}
          showConvertToNotes={
            Boolean(onConvertTaskToNote) && bulkSelectionSummary.taskCount > 0
          }
          showConvertToTasks={
            Boolean(onConvertTaskToNote) && bulkSelectionSummary.noteCount > 0
          }
          showDelete={Boolean(onDeleteTask)}
          onConvertToNotes={handleBulkConvertToNotes}
          onConvertToTasks={handleBulkConvertToTasks}
          onDelete={handleBulkDelete}
          onDismiss={clearBulkSelection}
        />
      ) : null}

      {showEntityFilter ? (
        <div className="pointer-events-none absolute bottom-3 right-2 z-30">
          <TaskListEntityFilter
            value={entityScope}
            onChange={setEntityScope}
          />
        </div>
      ) : null}

      {pointerContextMenuPortal}

      <ConfirmModal
        open={pendingCompletedPermanentDelete !== null}
        title="Delete permanently?"
        message={
          pendingCompletedPermanentDelete
            ? `"${pendingCompletedPermanentDelete.name || "Untitled"}" will be removed forever and cannot be restored.`
            : ""
        }
        confirmLabel="Delete permanently"
        overlayClassName="z-[10020]"
        onConfirm={() => {
          const pending = pendingCompletedPermanentDelete;
          setPendingCompletedPermanentDelete(null);
          if (pending) {
            void onPermanentDeleteTask?.(pending.id);
          }
        }}
        onCancel={() => setPendingCompletedPermanentDelete(null)}
      />
    </section>
  );
}
