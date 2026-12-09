"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  convertTaskToNote as convertTaskToNoteInDb,
  convertNoteToTask as convertNoteToTaskInDb,
  createTask,
  duplicateTask as duplicateTaskInDb,
  createSubtask,
  createLabel as createLabelInDb,
  createListFolder,
  createTodoList,
  deleteListFolder,
  deleteTask as deleteTaskInDb,
  permanentlyDeleteOwnedTask,
  restoreArchivedTask,
  type ArchivedTaskItem,
  deleteLabel as deleteLabelInDb,
  deleteTodoList,
  getLabels,
  getTaskLabels,
  addTaskLabel as addTaskLabelInDb,
  renameLabel as renameLabelInDb,
  setTaskLabel as setTaskLabelInDb,
  updateLabelColor as updateLabelColorInDb,
  moveListToFolder as moveListToFolderInDb,
  moveTaskToList as moveTaskToListInDb,
  renameListFolder,
  renameTask as renameTaskInDb,
  renameTodoList,
  updateTodoList as updateTodoListInDb,
  reorderLabels as reorderLabelsInDb,
  reorderSidebarTopLevel as reorderSidebarTopLevelInDb,
  reorderTasks as reorderTasksInDb,
  toggleTask as toggleTaskInDb,
  updateTaskDueDate as updateTaskDueDateInDb,
  updateTaskDueTime as updateTaskDueTimeInDb,
  updateTaskDueDateAndTime as updateTaskDueDateAndTimeInDb,
  updateTaskPriority as updateTaskPriorityInDb,
  updateTaskCalendarColor as updateTaskCalendarColorInDb,
  updateTaskPinned as updateTaskPinnedInDb,
  updateTaskImportant as updateTaskImportantInDb,
  updateTaskDetails as updateTaskDetailsInDb,
  updateTaskRecurrence as updateTaskRecurrenceInDb,
} from "@/app/actions/todo";
import type { TaskParentUpdate } from "@/app/actions/todo";
import {
  implicitDueDateKeyWhenSchedulingTime,
  normalizeDueTimeZone,
  type TaskDueTime,
} from "@/lib/task-due-time";
import type { ToggleTaskOptions } from "@/lib/toggle-task-options";
import { dispatchArchivedTasksAdded } from "@/lib/archive-events";
import { markTaskRestoredForFade } from "@/lib/task-restore-fade";
import type { TaskRecurrenceRule } from "@/lib/task-recurrence";
import {
  addExcludedRecurrenceDateKey,
  copyRecurrenceSeriesCadence,
  excludeRecurringOccurrencesFromDateKey,
  getRecurrenceUndoMessage,
  parseRecurrenceRule,
  serializeRecurrenceRule,
  setRecurrenceOccurrenceOverride,
} from "@/lib/task-recurrence";
import {
  COMPACT_LAYOUT_MEDIA_QUERY,
  NARROW_DESKTOP_TASK_LIST_MEDIA_QUERY,
  useMediaQuery,
} from "@/lib/use-media-query";
import type { CalendarExternalDragTarget } from "@/lib/calendar-time-grid";
import type { SidebarListDragTarget } from "@/lib/sidebar-list-drag";
import {
  extractTaskDetailImageSrcs,
  isTaskTitleAndDetailsEmpty,
  taskDetailsHasContent,
} from "@/lib/task-details-content";
import { invalidateTaskDetailsFetchCache } from "@/lib/task-details-api";
import {
  buildTodoPath,
  clampListCalendarMultiDayCount,
  clampListCalendarMultiWeekCount,
  findListIdForTask,
  getRouteFromAppState,
  getTodoLocationKey,
  LIST_CALENDAR_MULTI_DAY_DEFAULT,
  LIST_CALENDAR_MULTI_WEEK_DEFAULT,
  parseTodoPath,
  routesEqual,
  type ListCalendarView,
  type TodoRoute,
} from "@/lib/todo-routes";
import { getInboxListId } from "@/lib/inbox-list";
import { getTodayDateKey } from "@/lib/task-due-date";
import { buildTodayViewSectionsFromLists } from "@/lib/today-view-tasks";
import {
  buildTaskMoveTargetLists,
  resolveTaskSourceListId,
} from "@/lib/task-move-lists";
import { useImportantEnabled } from "@/lib/important-settings";
import {
  compareByContentEditedDesc,
  isRecentEditCandidate,
} from "@/lib/recent-edits";
import { useListPreviewEnabled } from "@/lib/list-preview-settings";
import { useSubtasksEnabled } from "@/lib/subtasks-settings";
import type { CalendarViewTab } from "@/lib/calendar-view-settings";
import {
  readCalendarViewSession,
  resolveCalendarViewSession,
  patchCalendarViewSession,
  saveCalendarViewSession,
} from "@/lib/calendar-view-settings";
import {
  CALENDAR_DEFAULT_VIEW_PREFERENCE_CHANGE_EVENT,
  readCalendarDefaultViewPreferenceFromStorage,
} from "@/lib/calendar-default-view-settings";
import { resolveCalendarEntryActiveView } from "@/lib/resolve-calendar-entry-view";
import {
  readTaskListPanelWidthCustomizedFromStorage,
  readTaskListPanelWidthFromStorage,
  saveTaskListPanelWidth,
} from "@/lib/task-list-panel-width-settings";
import type { CalendarDateNavigationSnapshot } from "@/lib/calendar-date-navigation-undo";
import {
  useAppNavigationHistory,
  type AppNavigationCalendarPanelState,
  type AppNavigationSnapshot,
} from "@/lib/app-navigation-history";
import type { SettingsSection } from "./settings-modal";
import { Sidebar } from "./sidebar";
import { CalendarPanel, CalendarViewsPanel } from "./calendar-panel";
import {
  CalendarTaskModal,
  getCalendarTaskSnapshot,
} from "./calendar-task-modal";
import { CalendarTaskModalActionsProvider } from "./calendar-task-modal-actions";
import { CalendarShortcutModal } from "./calendar-shortcut-modal";
import { plainTextToTaskDetails } from "@/lib/task-details-content";
import { TaskDetailsPanel, type TaskDetailsSaveController } from "./task-details-panel";
import { PanelResizeHandle } from "./panel-resize-handle";
import {
  TaskListPanel,
  TASK_LIST_PANEL_AUTO_EXPAND_MAX_WIDTH,
  TASK_LIST_PANEL_DEFAULT_WIDTH,
  TASK_LIST_PANEL_MIN_WIDTH,
  TASK_LIST_PANEL_NARROW_DEFAULT_WIDTH,
  resolveTaskListPanelDefaultWidth,
} from "./task-list-panel";
import { ListKanbanPanel } from "./list-kanban-panel";
import { UpcomingPanel } from "./upcoming-panel";
import { ListCalendarOverlapShell } from "./list-calendar-overlap-shell";
import {
  createKanbanColumn,
  createKanbanTask,
  deleteKanbanColumn,
  getKanbanColumnsForList,
  moveKanbanTask as moveKanbanTaskInDb,
  renameKanbanColumn,
  type KanbanColumnRecord,
} from "@/app/actions/kanban";
import { SidebarFolderListsPreview } from "./sidebar-folder-lists-preview";
import {
  SidebarListTaskPreview,
  type SidebarListPreviewRect,
} from "./sidebar-list-task-preview";
import {
  computeSidebarTopLevelAfterInsertNewEntry,
  getListsForFolder,
} from "@/lib/sidebar-list-layout";
import {
  CHECKMARK_HIDE_FADE_MS,
  CHECKMARK_HIDE_MS,
  getCompletionAnimationMs,
  TASK_COMPLETE_ANIMATION_MS,
  clearCheckboxCheckStart,
} from "./task-completion-checkbox";
import { mergeReorderedPinnedTasks, mergeReorderedUnpinnedTasks } from "./task-reorder";
import {
  appendSubtasksForVisibleParents,
  buildVisibleTasks,
  saveSubtasksExpanded,
} from "@/lib/task-subtasks";
import { AppFontBootstrap } from "./app-font-switcher";
import { CalendarTaskDefaultColorBootstrap } from "./calendar-task-default-color-bootstrap";
import { TaskEditorDefaultsBootstrap } from "./task-editor-defaults-bootstrap";
import { TemplateOptionsDrawer } from "./template-options-drawer";
import { UndoButton } from "./undo-button";
import {
  TASK_DETAILS_FULLSCREEN_DETAILS_OVERLAP_PX,
  TASK_DETAILS_FULLSCREEN_MARGIN_TRANSITION_CLASS,
  TASK_DETAILS_FULLSCREEN_SIDEBAR_WIDTH_PX,
  TASK_DETAILS_FULLSCREEN_STRIP_WIDTH_PX,
  TASK_DETAILS_FULLSCREEN_TRANSITION_MS,
  TASK_DETAILS_FULLSCREEN_WIDTH_TRANSITION_CLASS,
} from "@/lib/task-details-fullscreen-layout";
import { LuMenu } from "react-icons/lu";

const MIN_PANEL_WIDTH = TASK_LIST_PANEL_MIN_WIDTH;
const RESIZE_HANDLE_WIDTH = 4;

export type TaskLabel = {
  id: string;
  label: string;
  color?: string | null;
};

export type Task = {
  id: string;
  name: string;
  completed: boolean;
  details: string;
  hasDetails: boolean;
  /** Stored image URLs found in the task content (for list row previews). */
  imageSrcs?: string[];
  dueDate: string | null;
  dueTimeMinutes: number | null;
  dueDurationMinutes: number | null;
  dueTimeZone: string;
  calendarColor: string | null;
  recurrenceRule: string | null;
  priority: number | null;
  pinned: boolean;
  important: boolean;
  isNote: boolean;
  parentId: string | null;
  kanbanColumnId?: string | null;
  labels: TaskLabel[];
  /** ISO timestamp from the server; used for completed-section grouping. */
  updatedAt?: string | null;
  /** ISO timestamp of the last title / content edit; orders the "All" view. */
  contentUpdatedAt?: string | null;
};

export type ListFolder = {
  id: string;
  name: string;
  position: number;
};

export type TodoList = {
  id: string;
  name: string;
  color?: string | null;
  folderId?: string | null;
  position?: number;
  viewMode?: "stack" | "kanban";
  defaultCreateAsNote?: boolean;
};

export type CompletedTask = Task & {
  listId: string;
  listName: string;
};

export type SearchTask = Task & {
  listId: string;
  listName: string;
  listColor?: string | null;
};

type PendingUndo = {
  taskId: string;
  listId: string;
  taskName: string;
  undoAnchor?: ToggleTaskOptions["undoAnchor"];
};

type PendingRecurrenceUndo = {
  taskId: string;
  listId: string;
  taskName: string;
  previousRecurrenceRule: string | null;
  message: string;
};

type PendingDeleteUndo = {
  taskId: string;
  listId: string;
  taskName: string;
  isNote?: boolean;
};

const UNDO_TASK_DISPLAY_NAME_MAX_LENGTH = 15;

function formatUndoTaskDisplayName(name: string) {
  const trimmed = name.trim();
  const display = trimmed || "Untitled task";
  const capitalized =
    display.charAt(0).toLocaleUpperCase() + display.slice(1);
  if (capitalized.length <= UNDO_TASK_DISPLAY_NAME_MAX_LENGTH) {
    return capitalized;
  }
  return `${capitalized.slice(0, UNDO_TASK_DISPLAY_NAME_MAX_LENGTH)}…`;
}

function formatUndoNoteDisplayName(name: string) {
  const trimmed = name.trim();
  const display = trimmed || "Untitled note";
  const capitalized =
    display.charAt(0).toLocaleUpperCase() + display.slice(1);
  if (capitalized.length <= UNDO_TASK_DISPLAY_NAME_MAX_LENGTH) {
    return capitalized;
  }
  return `${capitalized.slice(0, UNDO_TASK_DISPLAY_NAME_MAX_LENGTH)}…`;
}

type ListTasksSnapshot = {
  listId: string;
  tasks: Task[];
};

function cloneListTasks(tasks: Task[]): Task[] {
  return tasks.map((task) => ({
    ...task,
    labels: [...task.labels],
  }));
}

function collectParentUpdates(
  currentTasks: Task[],
  targetTasks: Task[],
): TaskParentUpdate[] {
  const targetById = new Map(
    targetTasks.map((task) => [task.id, task.parentId ?? null]),
  );
  const updates: TaskParentUpdate[] = [];
  const seen = new Set<string>();

  for (const task of currentTasks) {
    const targetParentId = targetById.get(task.id);
    if (targetParentId === undefined) continue;

    const currentParentId = task.parentId ?? null;
    if (currentParentId !== targetParentId && !seen.has(task.id)) {
      updates.push({ taskId: task.id, parentId: targetParentId });
      seen.add(task.id);
    }
  }

  return updates;
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;

  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.isContentEditable
  );
}

const DOUBLE_ALT_CALENDAR_MAX_GAP_MS = 400;

type TodoAppProps = {
  initialLists: TodoList[];
  initialFolders: ListFolder[];
  initialLabels: TaskLabel[];
  initialTasksByList: Record<string, Task[]>;
  initialKanbanColumnsByList?: Record<string, KanbanColumnRecord[]>;
  initialRoute?: TodoRoute;
};

function withPinnedDefaults(tasksByList: Record<string, Task[]>) {
  return Object.fromEntries(
    Object.entries(tasksByList).map(([listId, tasks]) => [
      listId,
      tasks.map((task) => ({
        ...task,
        hasDetails: task.hasDetails ?? false,
        pinned: Boolean(task.pinned),
        important: Boolean(task.important),
        isNote: Boolean(task.isNote),
        parentId: task.parentId ?? null,
        labels: task.labels ?? [],
      })),
    ]),
  ) as Record<string, Task[]>;
}

const UNDO_VISIBLE_MS = 7000;
const COMPLETION_UNDO_VISIBLE_MS = 6000;
const DELETE_UNDO_VISIBLE_MS = 6000;
const CHECKBOX_COMPLETE_ANIMATION_MS = 280;
const COMPLETION_TEXT_REMOVE_EARLY_MS = 1500;
const COMPLETION_REMOVE_MS = Math.max(
  CHECKMARK_HIDE_MS + CHECKMARK_HIDE_FADE_MS,
  TASK_COMPLETE_ANIMATION_MS,
);
const COMPLETION_DISPLAY_MS = Math.max(
  0,
  COMPLETION_REMOVE_MS -
    CHECKBOX_COMPLETE_ANIMATION_MS -
    COMPLETION_TEXT_REMOVE_EARLY_MS,
);

function startOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(12, 0, 0, 0);
  return next;
}

function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function getTodayDateValue() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function isDueToday(dueDate: string | null) {
  if (!dueDate) return false;

  const date = new Date(dueDate);
  if (Number.isNaN(date.getTime())) return false;

  return isSameDay(startOfDay(date), startOfDay(new Date()));
}

/*
function isDueInNext7Days(dueDate: string | null) {
  if (!dueDate) return false;

  const date = startOfDay(new Date(dueDate));
  if (Number.isNaN(date.getTime())) return false;

  const today = startOfDay(new Date());
  const end = startOfDay(new Date());
  end.setDate(end.getDate() + 7);

  return date.getTime() >= today.getTime() && date.getTime() < end.getTime();
}
*/

function getTasksByLabel(
  labelId: string,
  lists: TodoList[],
  tasksByList: Record<string, Task[]>,
): TaskListItem[] {
  return lists.flatMap((list) =>
    (tasksByList[list.id] ?? [])
      .filter(
        (task) =>
          !task.completed && task.labels.some((item) => item.id === labelId),
      )
      .map((task) => ({
        ...task,
        listId: list.id,
        listName: list.name,
      })),
  );
}

type ActiveView =
  | "today"
  | "upcoming"
  | "inbox"
  // | "next7days"
  | "all"
  | "important"
  | "calendar"
  | null;

export type TodoActiveView = ActiveView;

type AllViewOrderSnapshot = { key: string; ids: string[] };

/**
 * Keeps the "All" view from reshuffling while it is open: rows keep the order
 * they had when the view was entered, and items edited for the first time
 * since then appear at the top. A new `key` (re-entering the view) re-sorts.
 */
function keepAllViewOrderStable(
  snapshotRef: { current: AllViewOrderSnapshot | null },
  key: string,
  freshlySorted: TaskListItem[],
): TaskListItem[] {
  const snapshot = snapshotRef.current;
  if (!snapshot || snapshot.key !== key) {
    snapshotRef.current = { key, ids: freshlySorted.map((task) => task.id) };
    return freshlySorted;
  }

  const byId = new Map(freshlySorted.map((task) => [task.id, task]));
  const known = new Set(snapshot.ids);
  const added = freshlySorted.filter((task) => !known.has(task.id));
  const kept = snapshot.ids
    .map((id) => byId.get(id))
    .filter((task): task is TaskListItem => Boolean(task));
  const ordered = [...added, ...kept];
  snapshotRef.current = { key, ids: ordered.map((task) => task.id) };
  return ordered;
}

function getVisibleTasks(
  activeView: ActiveView,
  listId: string | null,
  selectedLabelId: string | null,
  lists: TodoList[],
  tasksByList: Record<string, Task[]>,
): TaskListItem[] {
  if (selectedLabelId) {
    return getTasksByLabel(selectedLabelId, lists, tasksByList);
  }

  if (activeView === "today") {
    return buildTodayViewSectionsFromLists(lists, tasksByList, (task, listId, listName) => ({
      ...task,
      listId,
      listName,
    })).today;
  }

  if (activeView === "inbox") {
    const inboxListId = getInboxListId(lists);
    if (!inboxListId) return [];

    return (tasksByList[inboxListId] ?? [])
      .filter((task) => !task.completed)
      .map((task) => ({
        ...task,
        listId: inboxListId,
        listName: lists.find((list) => list.id === inboxListId)?.name,
      }));
  }

  /*
  if (activeView === "next7days") {
    return lists
      .flatMap((list) =>
        (tasksByList[list.id] ?? [])
          .filter((task) => !task.completed && isDueInNext7Days(task.dueDate))
          .map((task) => ({
            ...task,
            listId: list.id,
            listName: list.name,
          })),
      )
      .sort((a, b) => {
        const aTime = new Date(a.dueDate!).getTime();
        const bTime = new Date(b.dueDate!).getTime();
        return aTime - bTime;
      });
  }
  */

  if (activeView === "all") {
    const now = Date.now();
    return lists
      .flatMap((list) =>
        (tasksByList[list.id] ?? [])
          .filter((task) => isRecentEditCandidate(task, now))
          .map((task) => ({
            ...task,
            listId: list.id,
            listName: list.name,
          })),
      )
      .sort(compareByContentEditedDesc);
  }

  if (activeView === "important") {
    return lists.flatMap((list) =>
      (tasksByList[list.id] ?? [])
        .filter((task) => !task.completed && task.important)
        .map((task) => ({
          ...task,
          listId: list.id,
          listName: list.name,
        })),
    );
  }

  if (activeView === "calendar") {
    return lists
      .flatMap((list) =>
        (tasksByList[list.id] ?? [])
          .filter((task) => !task.completed && task.dueDate)
          .map((task) => ({
            ...task,
            listId: list.id,
            listName: list.name,
          })),
      )
      .sort((a, b) => {
        const aTime = new Date(a.dueDate!).getTime();
        const bTime = new Date(b.dueDate!).getTime();
        return aTime - bTime;
      });
  }

  if (!listId) return [];

  return (tasksByList[listId] ?? [])
    .filter((task) => !task.completed)
    .map((task) => ({
      ...task,
      listId,
      listName: lists.find((list) => list.id === listId)?.name,
    }));
}

function getFirstVisibleTaskId(
  activeView: ActiveView,
  listId: string | null,
  selectedLabelId: string | null,
  lists: TodoList[],
  tasksByList: Record<string, Task[]>,
) {
  if (listId && !selectedLabelId && activeView === null) {
    const listTasks = (tasksByList[listId] ?? []).filter((task) => !task.completed);
    const pinnedTasks = buildVisibleTasks(listTasks, true);
    if (pinnedTasks.length > 0) {
      return pinnedTasks[0].id;
    }

    return buildVisibleTasks(listTasks, false)[0]?.id ?? null;
  }

  if (activeView === "inbox") {
    const inboxListId = getInboxListId(lists);
    if (!inboxListId) return null;

    return getFirstVisibleTaskId(null, inboxListId, null, lists, tasksByList);
  }

  if (activeView === "today") {
    const { overdue, today } = buildTodayViewSectionsFromLists(
      lists,
      tasksByList,
      (task, listId, listName) => ({
        ...task,
        listId,
        listName,
      }),
    );
    return today[0]?.id ?? overdue[0]?.id ?? null;
  }

  return getVisibleTasks(
    activeView,
    listId,
    selectedLabelId,
    lists,
    tasksByList,
  )[0]?.id ?? null;
}

function taskExistsInList(
  listId: string,
  taskId: string,
  tasksByList: Record<string, Task[]>,
) {
  return (tasksByList[listId] ?? []).some((task) => task.id === taskId);
}

function resolveStateFromRoute(
  route: TodoRoute,
  lists: TodoList[],
  labels: TaskLabel[],
  tasksByList: Record<string, Task[]>,
) {
  const firstListId = lists[0]?.id ?? null;
  const defaultGlobalCalendar = {
    calendarView: "days" as ListCalendarView,
    calendarMultiDayCount: LIST_CALENDAR_MULTI_DAY_DEFAULT,
    calendarMultiWeekCount: LIST_CALENDAR_MULTI_WEEK_DEFAULT,
  };
  const closedListCalendar = {
    isListCalendarOpen: false,
    listCalendarView: "days" as ListCalendarView,
    listCalendarMultiDayCount: LIST_CALENDAR_MULTI_DAY_DEFAULT,
    listCalendarMultiWeekCount: LIST_CALENDAR_MULTI_WEEK_DEFAULT,
  };
  const closedCalendar = {
    ...defaultGlobalCalendar,
    ...closedListCalendar,
  };

  switch (route.kind) {
    case "calendar":
      return {
        activeView: "calendar" as ActiveView,
        selectedListId: null,
        selectedTaskId: null,
        selectedLabelId: null,
        ...closedCalendar,
        calendarView: route.calendarView,
        calendarMultiDayCount: clampListCalendarMultiDayCount(
          route.multiDayCount,
        ),
        calendarMultiWeekCount: clampListCalendarMultiWeekCount(
          route.multiWeekCount,
        ),
      };
    case "today":
      return {
        activeView: "today" as ActiveView,
        selectedListId: null,
        selectedTaskId: getFirstVisibleTaskId(
          "today",
          null,
          null,
          lists,
          tasksByList,
        ),
        selectedLabelId: null,
        ...closedCalendar,
      };
    case "inbox":
      return {
        activeView: "inbox" as ActiveView,
        selectedListId: null,
        selectedTaskId: getFirstVisibleTaskId(
          "inbox",
          null,
          null,
          lists,
          tasksByList,
        ),
        selectedLabelId: null,
        ...closedCalendar,
      };
    case "all":
      return {
        activeView: "all" as ActiveView,
        selectedListId: null,
        selectedTaskId: getFirstVisibleTaskId(
          "all",
          null,
          null,
          lists,
          tasksByList,
        ),
        selectedLabelId: null,
        ...closedCalendar,
      };
    case "important":
      return {
        activeView: "important" as ActiveView,
        selectedListId: null,
        selectedTaskId: getFirstVisibleTaskId(
          "important",
          null,
          null,
          lists,
          tasksByList,
        ),
        selectedLabelId: null,
        ...closedCalendar,
      };
    case "upcoming":
      return {
        activeView: "upcoming" as ActiveView,
        selectedListId: null,
        selectedTaskId: null,
        selectedLabelId: null,
        ...closedCalendar,
      };
    case "label": {
      const labelExists = labels.some((label) => label.id === route.labelId);
      const labelId = labelExists ? route.labelId : null;

      return {
        activeView: null,
        selectedListId: null,
        selectedLabelId: labelId,
        selectedTaskId: labelId
          ? getFirstVisibleTaskId(null, null, labelId, lists, tasksByList)
          : null,
        ...closedCalendar,
      };
    }
    case "listCalendar": {
      const listId = lists.some((list) => list.id === route.listId)
        ? route.listId
        : firstListId;

      return {
        activeView: null,
        selectedLabelId: null,
        selectedListId: listId,
        selectedTaskId: listId
          ? getFirstVisibleTaskId(null, listId, null, lists, tasksByList)
          : null,
        ...defaultGlobalCalendar,
        isListCalendarOpen: Boolean(listId),
        listCalendarView: route.calendarView,
        listCalendarMultiDayCount: clampListCalendarMultiDayCount(
          route.multiDayCount,
        ),
        listCalendarMultiWeekCount: clampListCalendarMultiWeekCount(
          route.multiWeekCount,
        ),
      };
    }
    case "list": {
      const listId = lists.some((list) => list.id === route.listId)
        ? route.listId
        : firstListId;

      return {
        activeView: null,
        selectedLabelId: null,
        selectedListId: listId,
        selectedTaskId: listId
          ? getFirstVisibleTaskId(null, listId, null, lists, tasksByList)
          : null,
        ...closedCalendar,
      };
    }
    case "task": {
      const listId =
        findListIdForTask(route.taskId, tasksByList) ?? firstListId;
      const taskId =
        listId && taskExistsInList(listId, route.taskId, tasksByList)
          ? route.taskId
          : listId
            ? getFirstVisibleTaskId(null, listId, null, lists, tasksByList)
            : null;

      return {
        activeView: null,
        selectedLabelId: null,
        selectedListId: listId,
        selectedTaskId: taskId,
        ...closedCalendar,
      };
    }
    case "home":
    default:
      return {
        activeView: "inbox" as ActiveView,
        selectedLabelId: null,
        selectedListId: null,
        selectedTaskId: getFirstVisibleTaskId(
          "inbox",
          null,
          null,
          lists,
          tasksByList,
        ),
        ...closedCalendar,
      };
  }
}

function getNextTaskIdAfterRemove(
  visibleTasks: Array<{ id: string }>,
  removedTaskId: string,
) {
  const index = visibleTasks.findIndex((task) => task.id === removedTaskId);
  if (index < 0) {
    return visibleTasks.find((task) => task.id !== removedTaskId)?.id ?? null;
  }

  if (index < visibleTasks.length - 1) {
    return visibleTasks[index + 1]?.id ?? null;
  }

  if (index > 0) {
    return visibleTasks[index - 1]?.id ?? null;
  }

  return null;
}

export type TaskListItem = Task & {
  listId?: string;
  listName?: string;
};

function rebuildKanbanListTasks(
  listTasks: Task[],
  columns: KanbanColumnRecord[],
  movedTaskId: string,
  targetColumnId: string,
  targetIndex: number,
): Task[] {
  const movedTask = listTasks.find((task) => task.id === movedTaskId);
  if (!movedTask) return listTasks;

  const activeByColumn = new Map<string, Task[]>();
  for (const column of columns) {
    activeByColumn.set(column.id, []);
  }

  for (const task of listTasks) {
    if (task.completed || task.parentId || task.id === movedTaskId) continue;
    const columnId = task.kanbanColumnId;
    if (columnId && activeByColumn.has(columnId)) {
      activeByColumn.get(columnId)!.push(task);
    }
  }

  const targetTasks = activeByColumn.get(targetColumnId) ?? [];
  const clampedIndex = Math.max(0, Math.min(targetIndex, targetTasks.length));
  targetTasks.splice(clampedIndex, 0, {
    ...movedTask,
    kanbanColumnId: targetColumnId,
  });
  activeByColumn.set(targetColumnId, targetTasks);

  const activeOrdered = columns.flatMap(
    (column) => activeByColumn.get(column.id) ?? [],
  );
  const activeIds = new Set(activeOrdered.map((task) => task.id));
  const inactiveTasks = listTasks.filter(
    (task) => task.completed || task.parentId || !activeIds.has(task.id),
  );

  return [...inactiveTasks, ...activeOrdered];
}

export type AddTaskOptions = {
  dueDate?: string | null;
  dueTime?: TaskDueTime | null;
  /** Keep the list add field focused; selects the new task without focusing details. */
  keepFormOpen?: boolean;
  priority?: number | null;
  label?: string | null;
  recurrenceRule?: TaskRecurrenceRule | null;
  listId?: string;
  subtasks?: string[];
  isNote?: boolean;
};

export type SidebarHoverPreview =
  | {
      kind: "list";
      listId: string;
      anchorTop: number;
      anchorLeft: number;
      anchorWidth: number;
      anchorHeight: number;
    }
  | {
      kind: "folder";
      folderId: string;
      anchorTop: number;
      anchorLeft: number;
      anchorWidth: number;
      anchorHeight: number;
    };

export function TodoApp({
  initialLists,
  initialFolders,
  initialLabels,
  initialTasksByList,
  initialKanbanColumnsByList = {},
  initialRoute,
}: TodoAppProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsKey = searchParams.toString();
  const initialTasks = withPinnedDefaults(initialTasksByList);
  const bootRoute =
    initialRoute ??
    parseTodoPath(pathname, searchParams) ??
    ({ kind: "home" } as const);
  const bootState = resolveStateFromRoute(
    bootRoute,
    initialLists,
    initialLabels,
    initialTasks,
  );
  const [lists, setLists] = useState(initialLists);
  const [folders, setFolders] = useState(initialFolders);
  const [labels, setLabels] = useState(initialLabels);
  const [selectedListId, setSelectedListId] = useState<string | null>(
    bootState.selectedListId,
  );
  const [selectedLabelId, setSelectedLabelId] = useState<string | null>(
    bootState.selectedLabelId,
  );
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(
    bootState.selectedTaskId,
  );
  const [suppressListSelectionHighlightId, setSuppressListSelectionHighlightId] =
    useState<string | null>(null);
  const listSelectionHighlightTimerRef = useRef<number | null>(null);
  const [isCalendarShortcutModalOpen, setIsCalendarShortcutModalOpen] =
    useState(false);
  const [sidebarHoverPreview, setSidebarHoverPreview] =
    useState<SidebarHoverPreview | null>(null);
  const sidebarHoverPreviewRef = useRef<SidebarHoverPreview | null>(null);
  const clearSidebarHoverTimerRef = useRef<number | null>(null);
  const [focusNoteAtEndRequest, setFocusNoteAtEndRequest] = useState(0);
  const [focusTaskTitleRequest, setFocusTaskTitleRequest] = useState(0);
  const [scrollSelectedTaskIntoViewRequest, setScrollSelectedTaskIntoViewRequest] =
    useState(0);
  const suppressDetailsTitleFocusRef = useRef(false);
  const handleListTitleEditStart = useCallback(() => {
    suppressDetailsTitleFocusRef.current = true;
  }, []);
  const handleListTitleEditEnd = useCallback(() => {
    suppressDetailsTitleFocusRef.current = false;
  }, []);
  const [activeView, setActiveView] = useState<ActiveView>(bootState.activeView);
  const { importantEnabled } = useImportantEnabled();
  const { listPreviewEnabled } = useListPreviewEnabled();
  const { subtasksEnabled } = useSubtasksEnabled();
  const [tasksByList, setTasksByList] = useState(() => initialTasks);
  const [kanbanColumnsByList, setKanbanColumnsByList] = useState<
    Record<string, KanbanColumnRecord[]>
  >(initialKanbanColumnsByList);
  const [pendingUndo, setPendingUndo] = useState<PendingUndo | null>(null);
  const [pendingRecurrenceUndo, setPendingRecurrenceUndo] =
    useState<PendingRecurrenceUndo | null>(null);
  const [pendingDeleteUndo, setPendingDeleteUndo] =
    useState<PendingDeleteUndo | null>(null);
  const [completingTasks, setCompletingTasks] = useState<{
    ids: Set<string>;
    withoutBackgroundIds: Set<string>;
  }>({
    ids: new Set(),
    withoutBackgroundIds: new Set(),
  });
  const sessionCompletionCountRef = useRef(0);
  const [checkAnimatingTaskIds, setCheckAnimatingTaskIds] = useState<Set<string>>(
    () => new Set(),
  );
  const undoTimerRef = useRef<number | null>(null);
  const recurrenceUndoTimerRef = useRef<number | null>(null);
  const deleteUndoTimerRef = useRef<number | null>(null);
  const pendingUndoRef = useRef<PendingUndo | null>(null);
  const pendingRecurrenceUndoRef = useRef<PendingRecurrenceUndo | null>(null);
  const pendingDeleteUndoRef = useRef<PendingDeleteUndo | null>(null);
  pendingUndoRef.current = pendingUndo;
  pendingRecurrenceUndoRef.current = pendingRecurrenceUndo;
  pendingDeleteUndoRef.current = pendingDeleteUndo;
  const reorderUndoStackRef = useRef<ListTasksSnapshot[]>([]);
  const reorderRedoStackRef = useRef<ListTasksSnapshot[]>([]);
  const lastAltPressAtRef = useRef(0);
  const tasksByListRef = useRef(tasksByList);
  const detailsSaveControllerRef = useRef<TaskDetailsSaveController | null>(null);
  const registerDetailsSaveController = useCallback(
    (controller: TaskDetailsSaveController | null) => {
      detailsSaveControllerRef.current = controller;
    },
    [],
  );
  const selectTask = useCallback(
    async (taskId: string | null) => {
      if (taskId !== selectedTaskId) {
        await detailsSaveControllerRef.current?.flushSave();
      }

      setSelectedTaskId(taskId);
    },
    [selectedTaskId],
  );
  const isApplyingReorderHistoryRef = useRef(false);
  tasksByListRef.current = tasksByList;
  sidebarHoverPreviewRef.current = sidebarHoverPreview;
  const completionTimerRef = useRef<Record<string, number>>({});
  const completingTaskIds = completingTasks.ids;
  const completingWithoutBackgroundTaskIds = completingTasks.withoutBackgroundIds;
  const [isListCalendarOpen, setIsListCalendarOpen] = useState(
    bootState.isListCalendarOpen,
  );
  const [listCalendarShowingDetails, setListCalendarShowingDetails] =
    useState(false);
  const [taskDetailsFullscreen, setTaskDetailsFullscreen] = useState(false);
  const isCompactLayout = useMediaQuery(COMPACT_LAYOUT_MEDIA_QUERY);
  const isNarrowDesktop = useMediaQuery(NARROW_DESKTOP_TASK_LIST_MEDIA_QUERY);
  const taskListDefaultWidth = useMemo(
    () => resolveTaskListPanelDefaultWidth(isNarrowDesktop),
    [isNarrowDesktop],
  );
  const [sidebarDrawerOpen, setSidebarDrawerOpen] = useState(false);
  const [listCalendarView, setListCalendarView] = useState<ListCalendarView>(
    bootState.listCalendarView,
  );
  const [listCalendarMultiDayCount, setListCalendarMultiDayCount] = useState(
    bootState.listCalendarMultiDayCount,
  );
  const [listCalendarMultiWeekCount, setListCalendarMultiWeekCount] = useState(
    bootState.listCalendarMultiWeekCount,
  );
  const [listCalendarPanelView, setListCalendarPanelView] =
    useState<CalendarViewTab>(bootState.listCalendarView);
  const [calendarView, setCalendarView] = useState<ListCalendarView>(
    bootState.calendarView,
  );
  const [calendarMultiDayCount, setCalendarMultiDayCount] = useState(
    bootState.calendarMultiDayCount,
  );
  const [calendarMultiWeekCount, setCalendarMultiWeekCount] = useState(
    bootState.calendarMultiWeekCount,
  );
  const [calendarPanelView, setCalendarPanelView] = useState<CalendarViewTab>(
    bootState.calendarView,
  );
  const [isListCalendarPreview, setIsListCalendarPreview] = useState(false);
  const [isListCalendarOverlapLayout, setIsListCalendarOverlapLayout] =
    useState(false);
  const [calendarExternalDropTarget, setCalendarExternalDropTarget] =
    useState<CalendarExternalDragTarget | null>(null);
  const [sidebarListDropTarget, setSidebarListDropTarget] =
    useState<SidebarListDragTarget | null>(null);
  const handleCalendarDropTargetChange = useCallback(
    (target: CalendarExternalDragTarget | null) => {
      setCalendarExternalDropTarget((current) => {
        if (current === null && target === null) return current;

        if (
          current &&
          target &&
          current.dateKey === target.dateKey &&
          current.dueTimeMinutes === target.dueTimeMinutes &&
          current.taskId === target.taskId &&
          current.taskName === target.taskName
        ) {
          return current;
        }

        return target;
      });
    },
    [],
  );
  const handleSidebarListDropTargetChange = useCallback(
    (target: SidebarListDragTarget | null) => {
      setSidebarListDropTarget((current) => {
        if (current === null && target === null) return current;

        if (
          current &&
          target &&
          current.taskId === target.taskId &&
          current.listId === target.listId &&
          current.taskName === target.taskName
        ) {
          return current;
        }

        return target;
      });
    },
    [],
  );
  const listCalendarButtonRef = useRef<HTMLButtonElement>(null);
  const listCalendarReturnTaskIdRef = useRef<string | null>(null);
  const listCalendarPreviewCloseTimerRef = useRef<number | null>(null);
  const [taskListWidth, setTaskListWidth] = useState(() => {
    const stored = readTaskListPanelWidthFromStorage();
    return stored ?? TASK_LIST_PANEL_DEFAULT_WIDTH;
  });
  const [hasResizedTaskList, setHasResizedTaskList] = useState(() =>
    readTaskListPanelWidthCustomizedFromStorage(),
  );
  const [taskListWidthHydrated, setTaskListWidthHydrated] = useState(false);
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const taskListWidthRef = useRef(taskListWidth);
  const pendingPathRef = useRef<string | null>(null);
  const currentRouteRef = useRef<TodoRoute>(bootRoute);
  const isApplyingAppNavigationRef = useRef(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsModalSection, setSettingsModalSection] =
    useState<SettingsSection>("account");
  const [settingsModalNonce, setSettingsModalNonce] = useState(0);
  const [calendarAppNavigationPanelState, setCalendarAppNavigationPanelState] =
    useState<AppNavigationCalendarPanelState | null>(null);
  const [
    listCalendarAppNavigationPanelState,
    setListCalendarAppNavigationPanelState,
  ] = useState<AppNavigationCalendarPanelState | null>(null);
  const [
    calendarAppNavigationDateRestoreSnapshot,
    setCalendarAppNavigationDateRestoreSnapshot,
  ] = useState<CalendarDateNavigationSnapshot | null>(null);
  const [
    calendarAppNavigationDateRestoreRequestId,
    setCalendarAppNavigationDateRestoreRequestId,
  ] = useState(0);
  const [
    listCalendarAppNavigationDateRestoreSnapshot,
    setListCalendarAppNavigationDateRestoreSnapshot,
  ] = useState<CalendarDateNavigationSnapshot | null>(null);
  const [
    listCalendarAppNavigationDateRestoreRequestId,
    setListCalendarAppNavigationDateRestoreRequestId,
  ] = useState(0);
  taskListWidthRef.current = taskListWidth;

  const handleCalendarAppNavigationStateChange = useCallback(
    (state: AppNavigationCalendarPanelState) => {
      setCalendarAppNavigationPanelState(state);
    },
    [],
  );
  const handleRequestOpenSettingsModal = useCallback(
    (section: SettingsSection) => {
      setSettingsModalNonce((nonce) => nonce + 1);
      setSettingsModalSection(section);
      setSettingsModalOpen(true);
    },
    [],
  );

  const handleListCalendarAppNavigationStateChange = useCallback(
    (state: AppNavigationCalendarPanelState) => {
      setListCalendarAppNavigationPanelState(state);
    },
    [],
  );

  const selectTaskImmediate = useCallback(
    (taskId: string) => {
      if (taskId !== selectedTaskId) {
        void detailsSaveControllerRef.current?.flushSave();
      }

      const route = getRouteFromAppState({
        activeView,
        selectedListId,
        selectedTaskId: taskId,
        selectedLabelId,
        isListCalendarOpen,
        listCalendarView,
        listCalendarMultiDayCount,
        listCalendarMultiWeekCount,
        calendarView,
        calendarMultiDayCount,
        calendarMultiWeekCount,
      });
      pendingPathRef.current = buildTodoPath(route);
      currentRouteRef.current = route;

      setSelectedTaskId(taskId);
    },
    [
      activeView,
      calendarMultiDayCount,
      calendarMultiWeekCount,
      calendarView,
      isListCalendarOpen,
      listCalendarMultiDayCount,
      listCalendarMultiWeekCount,
      listCalendarView,
      selectedLabelId,
      selectedListId,
      selectedTaskId,
    ],
  );

  const clampTaskListWidth = useCallback((width: number) => {
    const container = splitContainerRef.current;
    if (!container) {
      return Math.max(MIN_PANEL_WIDTH, width);
    }

    const containerWidth = container.getBoundingClientRect().width;
    const maxWidth = containerWidth - MIN_PANEL_WIDTH - RESIZE_HANDLE_WIDTH;
    return Math.min(maxWidth, Math.max(MIN_PANEL_WIDTH, width));
  }, []);

  const handleTaskListResizeStart = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      const startX = event.clientX;
      const startWidth = taskListWidthRef.current;
      const pointerId = event.pointerId;
      const handle = event.currentTarget;
      handle.setPointerCapture(pointerId);
      setHasResizedTaskList(true);

      const onPointerMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        setTaskListWidth(
          clampTaskListWidth(startWidth + (moveEvent.clientX - startX)),
        );
      };

      const onPointerUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return;
        handle.releasePointerCapture(pointerId);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
      };

      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
    },
    [clampTaskListWidth],
  );

  const handleTaskListAutoExpandWidth = useCallback(
    (width: number) => {
      if (hasResizedTaskList) return;

      setTaskListWidth((currentWidth) => {
        const nextWidth = clampTaskListWidth(
          Math.min(
            TASK_LIST_PANEL_AUTO_EXPAND_MAX_WIDTH,
            Math.max(taskListDefaultWidth, width),
          ),
        );
        return nextWidth <= currentWidth ? currentWidth : nextWidth;
      });
    },
    [clampTaskListWidth, hasResizedTaskList, taskListDefaultWidth],
  );

  useEffect(() => {
    const container = splitContainerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      setTaskListWidth((currentWidth) => clampTaskListWidth(currentWidth));
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [clampTaskListWidth]);

  useEffect(() => {
    const stored = readTaskListPanelWidthFromStorage();
    const customized = readTaskListPanelWidthCustomizedFromStorage();
    if (stored !== null) {
      setTaskListWidth((currentWidth) =>
        clampTaskListWidth(stored ?? currentWidth),
      );
    }
    if (customized) {
      setHasResizedTaskList(true);
    }
    setTaskListWidthHydrated(true);
  }, [clampTaskListWidth]);

  useEffect(() => {
    if (!taskListWidthHydrated || !hasResizedTaskList) return;
    saveTaskListPanelWidth(taskListWidth, true);
  }, [hasResizedTaskList, taskListWidth, taskListWidthHydrated]);

  const displayedListId = selectedListId;
  const displayedActiveView: ActiveView = activeView;
  const displayedLabelId = selectedLabelId;
  const displayedLabel =
    displayedLabelId !== null
      ? (labels.find((item) => item.id === displayedLabelId) ?? null)
      : null;

  useEffect(() => {
    if (hasResizedTaskList) return;
    setTaskListWidth(clampTaskListWidth(taskListDefaultWidth));
  }, [clampTaskListWidth, hasResizedTaskList, isNarrowDesktop, taskListDefaultWidth]);

  const listHoverPreview =
    listPreviewEnabled &&
    sidebarHoverPreview?.kind === "list" &&
    !isCompactLayout &&
    (sidebarHoverPreview.listId !== selectedListId ||
      activeView !== null ||
      selectedLabelId !== null)
      ? sidebarHoverPreview
      : null;

  const folderHoverPreview =
    listPreviewEnabled &&
    sidebarHoverPreview?.kind === "folder" &&
    !isCompactLayout
      ? sidebarHoverPreview
      : null;

  const FOLDER_LIST_PREVIEW_WIDTH_PX = 252;
  const FOLDER_LIST_PREVIEW_GAP_PX = 10;
  const listHoverPreviewList =
    listHoverPreview !== null
      ? (lists.find((list) => list.id === listHoverPreview.listId) ?? null)
      : null;

  const showingCalendarMonth = displayedActiveView === "calendar";
  const showingUpcoming = displayedActiveView === "upcoming";

  const selectedList = lists.find((list) => list.id === selectedListId) ?? null;
  const showKanbanListView =
    displayedListId !== null &&
    displayedLabelId === null &&
    displayedActiveView === null &&
    selectedList?.viewMode === "kanban";
  const selectedLabel =
    labels.find((item) => item.id === selectedLabelId) ?? null;
  const inboxListId = useMemo(() => getInboxListId(lists), [lists]);
  const taskMoveTargetLists = useMemo(
    () => buildTaskMoveTargetLists(lists),
    [lists],
  );
  const taskListPanelListId =
    displayedListId ??
    (displayedActiveView === "inbox" ? inboxListId : null);

  const calendarTasks: TaskListItem[] = getVisibleTasks(
    "calendar",
    null,
    null,
    lists,
    tasksByList,
  );

  const upcomingTasks: TaskListItem[] = useMemo(
    () => getVisibleTasks("calendar", null, null, lists, tasksByList),
    [lists, tasksByList],
  );

  const taskListTitle = selectedLabel
    ? selectedLabel.label
    : activeView === "today"
      ? "Today"
      : activeView === "inbox"
        ? "Inbox"
        : activeView === "all"
          ? "All"
        : activeView === "important"
          ? "Important"
          : activeView === "calendar"
            ? "Calendar"
            : (selectedList?.name ?? null);

  const taskListTitleIconKind = useMemo(() => {
    if (selectedLabel) return "label" as const;
    if (activeView === "today") return "today" as const;
    if (activeView === "inbox") return "inbox" as const;
    if (activeView === "all") return "all" as const;
    if (activeView === "important") return "important" as const;
    if (activeView === "calendar") return null;
    if (selectedList) return "list" as const;
    return null;
  }, [selectedLabel, activeView, selectedList]);

  const allViewOrderRef = useRef<AllViewOrderSnapshot | null>(null);
  const [allViewRefreshNonce, setAllViewRefreshNonce] = useState(0);

  const taskListViewResetKey = [
    displayedListId ?? "",
    displayedLabelId ?? "",
    displayedActiveView ?? "",
  ].join(":");

  const taskListItems: TaskListItem[] = useMemo(() => {
    const visibleTasks = getVisibleTasks(
      displayedActiveView,
      displayedListId,
      displayedLabelId,
      lists,
      tasksByList,
    );

    if (displayedActiveView === "all") {
      return keepAllViewOrderStable(
        allViewOrderRef,
        `${taskListViewResetKey}:${allViewRefreshNonce}`,
        visibleTasks,
      );
    }

    if (!subtasksEnabled) return visibleTasks;

    return appendSubtasksForVisibleParents(visibleTasks, tasksByList);
  }, [
    allViewRefreshNonce,
    displayedActiveView,
    displayedListId,
    displayedLabelId,
    lists,
    subtasksEnabled,
    taskListViewResetKey,
    tasksByList,
  ]);

  const todayOverdueTaskItems: TaskListItem[] = useMemo(() => {
    if (displayedActiveView !== "today") return [];

    const { overdue } = buildTodayViewSectionsFromLists(
      lists,
      tasksByList,
      (task, listId, listName) => ({
        ...task,
        listId,
        listName,
      }),
    );

    if (!subtasksEnabled) return overdue;

    return appendSubtasksForVisibleParents(overdue, tasksByList);
  }, [displayedActiveView, lists, subtasksEnabled, tasksByList]);

  const listCompletedTasks: TaskListItem[] = useMemo(() => {
    if (!taskListPanelListId) return [];

    const list = lists.find((item) => item.id === taskListPanelListId);

    return (tasksByList[taskListPanelListId] ?? [])
      .filter((task) => task.completed && !task.parentId)
      .map((task) => ({
        ...task,
        listId: taskListPanelListId,
        listName: list?.name,
      }));
  }, [taskListPanelListId, lists, tasksByList]);

  const listHoverPreviewTasks: TaskListItem[] = useMemo(() => {
    if (!listHoverPreview) return [];

    const visibleTasks = getVisibleTasks(
      null,
      listHoverPreview.listId,
      null,
      lists,
      tasksByList,
    );

    if (!subtasksEnabled) return visibleTasks;

    return appendSubtasksForVisibleParents(visibleTasks, tasksByList);
  }, [listHoverPreview, lists, subtasksEnabled, tasksByList]);

  const listHoverPreviewCompletedTasks: TaskListItem[] = useMemo(() => {
    if (!listHoverPreview) return [];

    const list = lists.find((item) => item.id === listHoverPreview.listId);

    return (tasksByList[listHoverPreview.listId] ?? [])
      .filter((task) => task.completed && !task.parentId)
      .map((task) => ({
        ...task,
        listId: listHoverPreview.listId,
        listName: list?.name,
      }));
  }, [listHoverPreview, lists, tasksByList]);

  const taskListPanelRef = useRef<HTMLDivElement>(null);
  const [listHoverPreviewPanelRect, setListHoverPreviewPanelRect] =
    useState<SidebarListPreviewRect | null>(null);
  const [folderHoverPreviewPanelRect, setFolderHoverPreviewPanelRect] =
    useState<SidebarListPreviewRect | null>(null);

  useLayoutEffect(() => {
    if (!listHoverPreview) {
      setListHoverPreviewPanelRect(null);
      return;
    }

    const updateRect = () => {
      const node = taskListPanelRef.current;
      if (!node) return;

      const rect = node.getBoundingClientRect();
      setListHoverPreviewPanelRect({
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      });
    };

    updateRect();
    window.addEventListener("resize", updateRect);
    window.addEventListener("scroll", updateRect, true);

    return () => {
      window.removeEventListener("resize", updateRect);
      window.removeEventListener("scroll", updateRect, true);
    };
  }, [listHoverPreview, taskListWidth]);

  const folderHoverPreviewMeta = useMemo(() => {
    if (!folderHoverPreview) return null;

    const folder = folders.find((item) => item.id === folderHoverPreview.folderId);
    if (!folder) return null;

    return {
      folder,
      listsInFolder: getListsForFolder(lists, folder.id),
    };
  }, [folderHoverPreview, folders, lists]);

  useLayoutEffect(() => {
    if (!folderHoverPreview) {
      setFolderHoverPreviewPanelRect(null);
      return;
    }

    const folderId = folderHoverPreview.folderId;

    const updateRect = () => {
      const node = document.querySelector<HTMLElement>(
        `[data-folder-id="${folderId}"]`,
      );
      if (!node) return;

      const rect = node.getBoundingClientRect();
      const width = FOLDER_LIST_PREVIEW_WIDTH_PX;
      const left = rect.left - width - FOLDER_LIST_PREVIEW_GAP_PX;

      setFolderHoverPreviewPanelRect({
        top: rect.top,
        left,
        width,
        height: rect.height,
      });
    };

    updateRect();
    window.addEventListener("resize", updateRect);
    window.addEventListener("scroll", updateRect, true);

    return () => {
      window.removeEventListener("resize", updateRect);
      window.removeEventListener("scroll", updateRect, true);
    };
  }, [folderHoverPreview]);

  const completedTasks: CompletedTask[] = useMemo(
    () =>
      lists.flatMap((list) =>
        (tasksByList[list.id] ?? [])
          .filter(
            (task) =>
              task.completed &&
              !isTaskTitleAndDetailsEmpty(task.name, task.details),
          )
          .map((task) => ({
            ...task,
            listId: list.id,
            listName: list.name,
          })),
      ),
    [lists, tasksByList],
  );

  const removeTasksFromAllLists = useCallback((taskIds: string[]) => {
    if (taskIds.length === 0) return;

    const removed = new Set(taskIds);
    setTasksByList((current) => {
      const next = { ...current };
      for (const listId of Object.keys(next)) {
        next[listId] = next[listId].filter((task) => !removed.has(task.id));
      }
      return next;
    });

    if (selectedTaskId && removed.has(selectedTaskId)) {
      setSelectedTaskId(null);
    }
  }, [selectedTaskId]);

  const searchTasks: SearchTask[] = useMemo(
    () =>
      lists.flatMap((list) =>
        (tasksByList[list.id] ?? []).map((task) => ({
          ...task,
          listId: list.id,
          listName: list.name,
          listColor: list.color ?? null,
        })),
      ),
    [lists, tasksByList],
  );

  const taskCountByListId = useMemo(
    () =>
      Object.fromEntries(
        lists.map((list) => [
          list.id,
          (tasksByList[list.id] ?? []).filter((task) => !task.completed).length,
        ]),
      ),
    [lists, tasksByList],
  );

  const taskCountByLabelId = useMemo(() => {
    const counts: Record<string, number> = {};

    for (const list of lists) {
      for (const task of tasksByList[list.id] ?? []) {
        if (task.completed) continue;

        for (const label of task.labels) {
          counts[label.id] = (counts[label.id] ?? 0) + 1;
        }
      }
    }

    return counts;
  }, [lists, tasksByList]);

  const navTaskCounts = useMemo(() => {
    const inboxListId = getInboxListId(lists);
    let todayCount = 0;
    let inboxCount = 0;
    let importantCount = 0;

    for (const list of lists) {
      for (const task of tasksByList[list.id] ?? []) {
        if (task.completed) continue;

        if (task.important) {
          importantCount += 1;
        }

        if (isDueToday(task.dueDate)) {
          todayCount += 1;
        }

        if (list.id === inboxListId) {
          inboxCount += 1;
        }
      }
    }

    return {
      today: todayCount,
      inbox: inboxCount,
      important: importantCount,
    };
  }, [lists, tasksByList]);

  const clearUndoTimer = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
  }, []);

  const clearRecurrenceUndoTimer = useCallback(() => {
    if (recurrenceUndoTimerRef.current !== null) {
      window.clearTimeout(recurrenceUndoTimerRef.current);
      recurrenceUndoTimerRef.current = null;
    }
  }, []);

  const clearDeleteUndoTimer = useCallback(() => {
    if (deleteUndoTimerRef.current !== null) {
      window.clearTimeout(deleteUndoTimerRef.current);
      deleteUndoTimerRef.current = null;
    }
  }, []);

  const dismissRecurrenceUndo = useCallback(() => {
    clearRecurrenceUndoTimer();
    setPendingRecurrenceUndo(null);
  }, [clearRecurrenceUndoTimer]);

  const dismissDeleteUndo = useCallback(() => {
    clearDeleteUndoTimer();
    setPendingDeleteUndo(null);
  }, [clearDeleteUndoTimer]);

  const dismissUndo = useCallback(() => {
    clearUndoTimer();
    setPendingUndo(null);
  }, [clearUndoTimer]);

  const scheduleRecurrenceUndo = useCallback(
    (undo: PendingRecurrenceUndo) => {
      clearRecurrenceUndoTimer();
      dismissUndo();
      dismissDeleteUndo();
      setPendingRecurrenceUndo(undo);

      recurrenceUndoTimerRef.current = window.setTimeout(() => {
        setPendingRecurrenceUndo(null);
        recurrenceUndoTimerRef.current = null;
      }, UNDO_VISIBLE_MS);
    },
    [clearRecurrenceUndoTimer, dismissDeleteUndo, dismissUndo],
  );

  const scheduleDeleteUndo = useCallback(
    (undo: PendingDeleteUndo) => {
      clearDeleteUndoTimer();
      dismissUndo();
      dismissRecurrenceUndo();
      setPendingDeleteUndo(undo);

      deleteUndoTimerRef.current = window.setTimeout(() => {
        setPendingDeleteUndo(null);
        deleteUndoTimerRef.current = null;
      }, DELETE_UNDO_VISIBLE_MS);
    },
    [clearDeleteUndoTimer, dismissRecurrenceUndo, dismissUndo],
  );

  const scheduleUndo = useCallback(
    (undo: PendingUndo, visibleMs: number = COMPLETION_UNDO_VISIBLE_MS) => {
      clearUndoTimer();
      dismissRecurrenceUndo();
      dismissDeleteUndo();
      setPendingUndo(undo);

      undoTimerRef.current = window.setTimeout(() => {
        setPendingUndo(null);
        undoTimerRef.current = null;
      }, visibleMs);
    },
    [clearUndoTimer, dismissDeleteUndo, dismissRecurrenceUndo],
  );

  const applyListSnapshot = useCallback(async (snapshot: ListTasksSnapshot) => {
    const { listId, tasks } = snapshot;
    const currentTasks = tasksByListRef.current[listId] ?? [];
    const parentUpdates = collectParentUpdates(currentTasks, tasks);
    const taskIds = tasks.map((task) => task.id);

    setTasksByList((current) => ({
      ...current,
      [listId]: cloneListTasks(tasks),
    }));

    await reorderTasksInDb(listId, taskIds, parentUpdates);
  }, []);

  const handleReorderUndo = useCallback(async () => {
    if (isApplyingReorderHistoryRef.current) return;

    const undoStack = reorderUndoStackRef.current;
    if (undoStack.length === 0) return;

    isApplyingReorderHistoryRef.current = true;

    try {
      const snapshot = undoStack[undoStack.length - 1];
      reorderUndoStackRef.current = undoStack.slice(0, -1);

      const currentTasks = tasksByListRef.current[snapshot.listId] ?? [];
      reorderRedoStackRef.current = [
        ...reorderRedoStackRef.current,
        {
          listId: snapshot.listId,
          tasks: cloneListTasks(currentTasks),
        },
      ];

      await applyListSnapshot(snapshot);
    } finally {
      isApplyingReorderHistoryRef.current = false;
    }
  }, [applyListSnapshot]);

  const handleReorderRedo = useCallback(async () => {
    if (isApplyingReorderHistoryRef.current) return;

    const redoStack = reorderRedoStackRef.current;
    if (redoStack.length === 0) return;

    isApplyingReorderHistoryRef.current = true;

    try {
      const snapshot = redoStack[redoStack.length - 1];
      reorderRedoStackRef.current = redoStack.slice(0, -1);

      const currentTasks = tasksByListRef.current[snapshot.listId] ?? [];
      reorderUndoStackRef.current = [
        ...reorderUndoStackRef.current,
        {
          listId: snapshot.listId,
          tasks: cloneListTasks(currentTasks),
        },
      ];

      await applyListSnapshot(snapshot);
    } finally {
      isApplyingReorderHistoryRef.current = false;
    }
  }, [applyListSnapshot]);

  useEffect(() => {
    return () => {
      clearUndoTimer();
      clearRecurrenceUndoTimer();
      clearDeleteUndoTimer();
      for (const timer of Object.values(completionTimerRef.current)) {
        window.clearTimeout(timer);
      }
    };
  }, [clearDeleteUndoTimer, clearRecurrenceUndoTimer, clearUndoTimer]);

  const clearCompletionTimer = useCallback((taskId: string) => {
    const timer = completionTimerRef.current[taskId];
    if (timer !== undefined) {
      window.clearTimeout(timer);
      delete completionTimerRef.current[taskId];
    }
  }, []);

  const removeCompletingTask = useCallback((taskId: string) => {
    clearCheckboxCheckStart(taskId);
    setCompletingTasks((current) => {
      if (!current.ids.has(taskId)) return current;

      const ids = new Set(current.ids);
      ids.delete(taskId);

      if (!current.withoutBackgroundIds.has(taskId)) {
        return { ...current, ids };
      }

      const withoutBackgroundIds = new Set(current.withoutBackgroundIds);
      withoutBackgroundIds.delete(taskId);
      return { ids, withoutBackgroundIds };
    });
    setCheckAnimatingTaskIds((current) => {
      if (!current.has(taskId)) return current;

      const next = new Set(current);
      next.delete(taskId);
      return next;
    });
  }, []);

  const handleUndoCompletion = useCallback(async () => {
    const undo = pendingUndoRef.current;
    if (!undo) return;

    const { taskId, listId } = undo;
    const task = (tasksByListRef.current[listId] ?? []).find(
      (item) => item.id === taskId,
    );

    clearCompletionTimer(taskId);
    removeCompletingTask(taskId);

    if (task?.completed) {
      await toggleTaskInDb(taskId, false);

      markTaskRestoredForFade(taskId);
      setTasksByList((current) => ({
        ...current,
        [listId]: (current[listId] ?? []).map((item) =>
          item.id === taskId ? { ...item, completed: false } : item,
        ),
      }));
    }

    dismissUndo();
  }, [clearCompletionTimer, dismissUndo, removeCompletingTask]);

  const finalizeTaskCompletion = useCallback(
    async (taskId: string, listId: string) => {
      clearCompletionTimer(taskId);
      removeCompletingTask(taskId);

      const completedTask = (tasksByList[listId] ?? []).find(
        (item) => item.id === taskId,
      );
      const result = await toggleTaskInDb(taskId, true);

      if ("deleted" in result && result.deleted) {
        removeTasksFromAllLists([taskId]);
        return;
      }

      setTasksByList((current) => {
        const listTasks = current[listId] ?? [];
        const completedAt = new Date().toISOString();
        const updatedList = listTasks.map((item) =>
          item.id === taskId
            ? { ...item, completed: true, updatedAt: completedAt }
            : item,
        );

        if (result.spawnedTask && completedTask) {
          const spawned: Task = {
            id: result.spawnedTask.id,
            name: result.spawnedTask.name,
            completed: false,
            details: completedTask.details,
            hasDetails: completedTask.hasDetails,
            dueDate: result.spawnedTask.dueDate,
            dueTimeMinutes: result.spawnedTask.dueTimeMinutes,
            dueDurationMinutes: result.spawnedTask.dueDurationMinutes,
            dueTimeZone: result.spawnedTask.dueTimeZone,
            calendarColor: result.spawnedTask.calendarColor,
            recurrenceRule: result.spawnedTask.recurrenceRule,
            priority: completedTask.priority,
            pinned: result.spawnedTask.pinned,
            important: result.spawnedTask.important,
            isNote: completedTask.isNote,
            parentId: result.spawnedTask.parentId,
            labels: [...completedTask.labels],
          };

          return {
            ...current,
            [listId]: [spawned, ...updatedList],
          };
        }

        return {
          ...current,
          [listId]: updatedList,
        };
      });
    },
    [clearCompletionTimer, removeCompletingTask, removeTasksFromAllLists, tasksByList],
  );

  const refreshLabels = useCallback(() => {
    void getLabels().then(setLabels);
  }, []);

  useEffect(() => {
    const currentLocation = getTodoLocationKey(pathname, searchParams);
    if (pendingPathRef.current === currentLocation) {
      pendingPathRef.current = null;
      return;
    }

    // Ignore stale URL reads while a client-side navigation is in flight.
    if (pendingPathRef.current) {
      return;
    }

    const route = parseTodoPath(pathname, searchParams);
    if (!route || routesEqual(route, currentRouteRef.current)) {
      return;
    }

    currentRouteRef.current = route;
    const nextState = resolveStateFromRoute(
      route,
      lists,
      labels,
      tasksByListRef.current,
    );
    setActiveView(nextState.activeView);
    setSelectedListId(nextState.selectedListId);
    setSelectedLabelId(nextState.selectedLabelId);
    setSelectedTaskId(nextState.selectedTaskId);
    setIsListCalendarOpen(nextState.isListCalendarOpen);
    if (route.kind === "calendar") {
      setCalendarView(nextState.calendarView);
      setCalendarMultiDayCount(nextState.calendarMultiDayCount);
      setCalendarMultiWeekCount(nextState.calendarMultiWeekCount);
      setCalendarPanelView(nextState.calendarView);
    } else if (route.kind === "listCalendar") {
      setListCalendarView(nextState.listCalendarView);
      setListCalendarMultiDayCount(nextState.listCalendarMultiDayCount);
      setListCalendarMultiWeekCount(nextState.listCalendarMultiWeekCount);
      setListCalendarPanelView(nextState.listCalendarView);
    }
  }, [pathname, searchParamsKey, lists, labels]);

  useEffect(() => {
    const route = getRouteFromAppState({
      activeView,
      selectedListId,
      selectedTaskId,
      selectedLabelId,
      isListCalendarOpen,
      listCalendarView,
      listCalendarMultiDayCount,
      listCalendarMultiWeekCount,
      calendarView,
      calendarMultiDayCount,
      calendarMultiWeekCount,
    });
    const path = buildTodoPath(route);
    const currentLocation = getTodoLocationKey(pathname, searchParams);

    if (path === currentLocation) {
      currentRouteRef.current = route;
      return;
    }

    currentRouteRef.current = route;
    pendingPathRef.current = path;
    // Use the History API directly instead of router.push(). This route's
    // dynamic segments (e.g. /tasks/[taskId]) have no loading.tsx or
    // generateStaticParams, so router.push() triggers a full server
    // round-trip (re-running getTodoData()) on every task/list selection,
    // which is what caused the visible flicker/rerender on the first click
    // after switching tasks. pushState only updates the URL bar and syncs
    // usePathname()/useSearchParams(), with no server request.
    window.history.pushState(null, "", path);
  }, [
    activeView,
    selectedListId,
    selectedTaskId,
    selectedLabelId,
    isListCalendarOpen,
    listCalendarView,
    listCalendarMultiDayCount,
    listCalendarMultiWeekCount,
    calendarView,
    calendarMultiDayCount,
    calendarMultiWeekCount,
    pathname,
    searchParamsKey,
  ]);

  const handleListCalendarViewChange = useCallback((view: CalendarViewTab) => {
    setListCalendarPanelView(view);
    if (
      view === "day" ||
      view === "week" ||
      view === "month" ||
      view === "days" ||
      view === "weeks"
    ) {
      setListCalendarView(view);
    }
  }, []);

  const handleListCalendarMultiDayCountChange = useCallback((count: number) => {
    setListCalendarMultiDayCount(clampListCalendarMultiDayCount(count));
  }, []);

  const handleListCalendarMultiWeekCountChange = useCallback(
    (count: number) => {
      setListCalendarMultiWeekCount(clampListCalendarMultiWeekCount(count));
    },
    [],
  );

  const handleCalendarViewChange = useCallback((view: CalendarViewTab) => {
    setCalendarPanelView(view);
    if (
      view === "day" ||
      view === "week" ||
      view === "month" ||
      view === "days" ||
      view === "weeks"
    ) {
      setCalendarView(view);
    }
  }, []);

  const handleCalendarMultiDayCountChange = useCallback((count: number) => {
    setCalendarMultiDayCount(clampListCalendarMultiDayCount(count));
  }, []);

  const handleCalendarMultiWeekCountChange = useCallback(
    (count: number) => {
      setCalendarMultiWeekCount(clampListCalendarMultiWeekCount(count));
    },
    [],
  );

  const applyCalendarViewSession = useCallback((session: ReturnType<typeof resolveCalendarViewSession>) => {
    setCalendarView(session.activeView);
    setCalendarPanelView(session.activeView);
    setListCalendarView(session.activeView);
    setListCalendarPanelView(session.activeView);
    setCalendarMultiDayCount(session.multiDayCount);
    setListCalendarMultiDayCount(session.multiDayCount);
    setCalendarMultiWeekCount(session.multiWeekCount);
    setListCalendarMultiWeekCount(session.multiWeekCount);
  }, []);

  const resolveCalendarSessionForEntry = useCallback(
    (session: ReturnType<typeof resolveCalendarViewSession>) => {
      const activeView = resolveCalendarEntryActiveView(
        readCalendarDefaultViewPreferenceFromStorage(),
        calendarTasks,
        session,
      );
      return { ...session, activeView };
    },
    [calendarTasks],
  );

  const openCalendarShortcutModal = useCallback(() => {
    setSidebarHoverPreview(null);
    setIsCalendarShortcutModalOpen(true);
  }, []);

  const closeCalendarShortcutModal = useCallback(() => {
    setIsCalendarShortcutModalOpen(false);
  }, []);

  const expandCalendarShortcutModal = useCallback(
    (session: ReturnType<typeof resolveCalendarViewSession>) => {
      applyCalendarViewSession(resolveCalendarSessionForEntry(session));
      setIsCalendarShortcutModalOpen(false);
      setIsListCalendarOpen(false);
      setIsListCalendarPreview(false);
      setSidebarHoverPreview(null);
      setActiveView("calendar");
      setSelectedLabelId(null);
      setSelectedListId(null);
      setSelectedTaskId(null);
    },
    [applyCalendarViewSession, resolveCalendarSessionForEntry],
  );

  const openCalendarWithLastView = useCallback(() => {
    setIsListCalendarOpen(false);
    setIsListCalendarPreview(false);
    setSidebarHoverPreview(null);
    applyCalendarViewSession(
      resolveCalendarSessionForEntry(
        resolveCalendarViewSession(readCalendarViewSession()),
      ),
    );
    setActiveView("calendar");
    setSelectedLabelId(null);
    setSelectedListId(null);
    setSelectedTaskId(null);
  }, [applyCalendarViewSession, resolveCalendarSessionForEntry]);

  useEffect(() => {
    const route = parseTodoPath(pathname, searchParams);
    if (route?.kind === "calendar" || route?.kind === "listCalendar") {
      return;
    }

    applyCalendarViewSession(
      resolveCalendarViewSession(readCalendarViewSession()),
    );
  }, [applyCalendarViewSession, pathname, searchParamsKey]);

  useEffect(() => {
    function handleDefaultViewPreferenceChange() {
      if (activeView !== "calendar" && !isListCalendarOpen) return;
      applyCalendarViewSession(
        resolveCalendarSessionForEntry(
          resolveCalendarViewSession(readCalendarViewSession()),
        ),
      );
    }

    window.addEventListener(
      CALENDAR_DEFAULT_VIEW_PREFERENCE_CHANGE_EVENT,
      handleDefaultViewPreferenceChange,
    );
    return () =>
      window.removeEventListener(
        CALENDAR_DEFAULT_VIEW_PREFERENCE_CHANGE_EVENT,
        handleDefaultViewPreferenceChange,
      );
  }, [
    activeView,
    applyCalendarViewSession,
    isListCalendarOpen,
    resolveCalendarSessionForEntry,
  ]);

  useEffect(() => {
    if (activeView === "calendar") {
      patchCalendarViewSession({
        activeView: calendarPanelView,
        multiDayCount: calendarMultiDayCount,
        multiWeekCount: calendarMultiWeekCount,
      });
      return;
    }

    if (isListCalendarOpen) {
      patchCalendarViewSession({
        activeView: listCalendarPanelView,
        multiDayCount: listCalendarMultiDayCount,
        multiWeekCount: listCalendarMultiWeekCount,
      });
    }
  }, [
    activeView,
    calendarMultiDayCount,
    calendarMultiWeekCount,
    calendarPanelView,
    isListCalendarOpen,
    listCalendarMultiDayCount,
    listCalendarMultiWeekCount,
    listCalendarPanelView,
  ]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (isTypingTarget(event.target)) return;

      if (event.key === "Alt" && !event.repeat) {
        const now = Date.now();
        if (now - lastAltPressAtRef.current <= DOUBLE_ALT_CALENDAR_MAX_GAP_MS) {
          event.preventDefault();
          lastAltPressAtRef.current = 0;
          openCalendarShortcutModal();
          return;
        }

        lastAltPressAtRef.current = now;
        return;
      }

      const isMod = event.metaKey || event.ctrlKey;
      if (!isMod) return;

      const key = event.key.toLowerCase();

      if (key === "z" && event.shiftKey) {
        if (reorderRedoStackRef.current.length === 0) return;
        event.preventDefault();
        void handleReorderRedo();
        return;
      }

      if (key === "z" && !event.shiftKey) {
        if (pendingUndoRef.current) {
          event.preventDefault();
          void handleUndoCompletion();
          return;
        }

        if (reorderUndoStackRef.current.length === 0) return;
        event.preventDefault();
        void handleReorderUndo();
        return;
      }

      if (key === "y" && event.ctrlKey && !event.metaKey) {
        if (reorderRedoStackRef.current.length === 0) return;
        event.preventDefault();
        void handleReorderRedo();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    handleReorderRedo,
    handleReorderUndo,
    handleUndoCompletion,
    openCalendarShortcutModal,
  ]);

  function clearListSelectionHighlightDelay() {
    if (listSelectionHighlightTimerRef.current !== null) {
      window.clearTimeout(listSelectionHighlightTimerRef.current);
      listSelectionHighlightTimerRef.current = null;
    }
    setSuppressListSelectionHighlightId(null);
  }

  function selectList(listId: string) {
    clearListSelectionHighlightDelay();
    setIsListCalendarOpen(false);
    setIsListCalendarPreview(false);
    setActiveView(null);
    setSelectedLabelId(null);
    setSelectedListId(listId);
    setSelectedTaskId(
      getFirstVisibleTaskId(null, listId, null, lists, tasksByList),
    );
  }

  const cancelSidebarHoverClear = useCallback(() => {
    if (clearSidebarHoverTimerRef.current !== null) {
      window.clearTimeout(clearSidebarHoverTimerRef.current);
      clearSidebarHoverTimerRef.current = null;
    }
  }, []);

  const handleSidebarHoverStart = useCallback(
    (preview: SidebarHoverPreview) => {
      if (
        !listPreviewEnabled ||
        activeView === "calendar" ||
        activeView === "upcoming" ||
        isListCalendarOpen ||
        isListCalendarPreview ||
        isCalendarShortcutModalOpen
      ) {
        return;
      }

      cancelSidebarHoverClear();
      setSidebarHoverPreview(preview);
    },
    [
      activeView,
      cancelSidebarHoverClear,
      isCalendarShortcutModalOpen,
      isListCalendarOpen,
      isListCalendarPreview,
      listPreviewEnabled,
    ],
  );

  useEffect(() => {
    if (listPreviewEnabled) return;
    setSidebarHoverPreview(null);
  }, [listPreviewEnabled]);

  const handleSidebarHoverEnd = useCallback(() => {
    cancelSidebarHoverClear();
    setSidebarHoverPreview(null);
  }, [cancelSidebarHoverClear]);

  function commitSidebarHoverSelection() {
    cancelSidebarHoverClear();
    if (!sidebarHoverPreviewRef.current) return;
    setSidebarHoverPreview(null);
  }

  function selectToday() {
    setActiveView("today");
    setSelectedLabelId(null);
    setSelectedListId(null);
    setSelectedTaskId(
      getFirstVisibleTaskId("today", null, null, lists, tasksByList),
    );
  }

  function selectUpcoming() {
    setActiveView("upcoming");
    setSelectedLabelId(null);
    setSelectedListId(null);
    setSelectedTaskId(null);
  }

  function selectInbox() {
    setActiveView("inbox");
    setSelectedLabelId(null);
    setSelectedListId(null);
    setSelectedTaskId(
      getFirstVisibleTaskId("inbox", null, null, lists, tasksByList),
    );
  }

  /*
  function selectNext7Days() {
    setActiveView("next7days");
    setSelectedLabelId(null);
    setSelectedListId(null);
    setSelectedTaskId(
      getFirstVisibleTaskId("next7days", null, null, lists, tasksByList),
    );
  }
  */

  function selectAll() {
    setAllViewRefreshNonce((current) => current + 1);
    setActiveView("all");
    setSelectedLabelId(null);
    setSelectedListId(null);
    setSelectedTaskId(
      getFirstVisibleTaskId("all", null, null, lists, tasksByList),
    );
  }

  function selectImportant() {
    setActiveView("important");
    setSelectedLabelId(null);
    setSelectedListId(null);
    setSelectedTaskId(
      getFirstVisibleTaskId("important", null, null, lists, tasksByList),
    );
  }

  useEffect(() => {
    if (importantEnabled || activeView !== "important") return;

    setActiveView("all");
    setSelectedLabelId(null);
    setSelectedListId(null);
    setSelectedTaskId(
      getFirstVisibleTaskId("all", null, null, lists, tasksByList),
    );
  }, [importantEnabled, activeView, lists, tasksByList]);

  function selectCalendar() {
    openCalendarWithLastView();
  }

  function selectLabel(labelId: string) {
    setActiveView(null);
    setSelectedListId(null);
    setSelectedLabelId(labelId);
    setSelectedTaskId(
      getFirstVisibleTaskId(null, null, labelId, lists, tasksByList),
    );
  }

  async function selectCompletedTask(taskId: string, listId: string) {
    listCalendarReturnTaskIdRef.current = null;
    setIsListCalendarOpen(false);
    setIsListCalendarPreview(false);
    setListCalendarShowingDetails(false);
    setCalendarExternalDropTarget(null);
    setSidebarHoverPreview(null);
    setActiveView(null);
    setSelectedLabelId(null);
    setSelectedListId(listId);
    await selectTask(taskId);
  }

  async function selectSearchTask(taskId: string, listId: string) {
    await selectCompletedTask(taskId, listId);

    const task =
      tasksByList[listId]?.find((item) => item.id === taskId) ??
      Object.values(tasksByList)
        .flat()
        .find((item) => item.id === taskId) ??
      null;

    if (task?.isNote) {
      setFocusNoteAtEndRequest((current) => current + 1);
    } else {
      setFocusTaskTitleRequest((current) => current + 1);
    }

    setScrollSelectedTaskIntoViewRequest((current) => current + 1);
  }

  async function convertTaskToNote(taskId: string) {
    const updated = await convertTaskToNoteInDb(taskId);
    invalidateTaskDetailsFetchCache(taskId);

    setTasksByList((current) => {
      let changed = false;
      const next = { ...current };

      for (const listId of Object.keys(next)) {
        next[listId] = next[listId].map((task) => {
          if (task.id !== taskId) return task;

          changed = true;
          return {
            ...task,
            isNote: updated.isNote,
            completed: updated.completed,
            details: updated.details,
            hasDetails: taskDetailsHasContent(updated.details),
          };
        });
      }

      return changed ? next : current;
    });

    await selectTask(taskId);
    setFocusNoteAtEndRequest((current) => current + 1);
  }

  async function convertNoteToTask(taskId: string) {
    const updated = await convertNoteToTaskInDb(taskId);
    invalidateTaskDetailsFetchCache(taskId);

    setTasksByList((current) => {
      let changed = false;
      const next = { ...current };

      for (const listId of Object.keys(next)) {
        next[listId] = next[listId].map((task) => {
          if (task.id !== taskId) return task;

          changed = true;
          return {
            ...task,
            isNote: updated.isNote,
            completed: updated.completed,
            details: updated.details,
            hasDetails: taskDetailsHasContent(updated.details),
          };
        });
      }

      return changed ? next : current;
    });

    await selectTask(taskId);
  }

  async function toggleTaskNoteType(taskId: string) {
    let isNote = false;

    for (const tasks of Object.values(tasksByListRef.current)) {
      const task = tasks.find((entry) => entry.id === taskId);
      if (task) {
        isNote = task.isNote;
        break;
      }
    }

    if (isNote) {
      await convertNoteToTask(taskId);
      return;
    }

    await convertTaskToNote(taskId);
  }

  async function selectNewTaskAndFocusDetails(taskId: string) {
    listCalendarReturnTaskIdRef.current = null;
    setIsListCalendarOpen(false);
    setIsListCalendarPreview(false);
    await selectTask(taskId);
    setFocusNoteAtEndRequest((current) => current + 1);
  }

  function selectNewTaskInList(taskId: string) {
    listCalendarReturnTaskIdRef.current = null;
    setIsListCalendarOpen(false);
    setIsListCalendarPreview(false);
    if (taskId !== selectedTaskId) {
      void detailsSaveControllerRef.current?.flushSave();
    }
    setSelectedTaskId(taskId);
  }

  async function addFolder(
    name: string,
    options?: { topLevelIndex?: number },
  ) {
    if (!name.trim()) return;

    const folder = await createListFolder(name.trim());
    const newFolder = { id: folder.id, name: folder.name, position: folder.position };

    if (options?.topLevelIndex === undefined) {
      setFolders((current) => [...current, newFolder]);
      return;
    }

    const nextFolders = [...folders, newFolder];
    const inboxListId = getInboxListId(lists);
    const { lists: nextLists, folders: reorderedFolders, changed } =
      computeSidebarTopLevelAfterInsertNewEntry(
        nextFolders,
        lists,
        inboxListId,
        `folder:${folder.id}`,
        options.topLevelIndex,
      );

    if (changed) {
      await reorderLists({ lists: nextLists, folders: reorderedFolders });
      return;
    }

    setFolders((current) => [...current, newFolder]);
  }

  async function renameFolder(folderId: string, name: string) {
    const folder = await renameListFolder(folderId, name);
    setFolders((current) =>
      current.map((item) =>
        item.id === folderId ? { ...item, name: folder.name } : item,
      ),
    );
  }

  async function removeFolder(folderId: string) {
    await deleteListFolder(folderId);
    setFolders((current) => current.filter((item) => item.id !== folderId));
    setLists((current) =>
      current.map((item) =>
        item.folderId === folderId ? { ...item, folderId: null } : item,
      ),
    );
  }

  async function moveListToFolder(listId: string, folderId: string | null) {
    await moveListToFolderInDb(listId, folderId);
    setLists((current) =>
      current.map((item) =>
        item.id === listId ? { ...item, folderId } : item,
      ),
    );
  }

  async function addList(name: string, options?: { topLevelIndex?: number }) {
    if (!name.trim()) return;

    const list = await createTodoList(name.trim());
    const newList = {
      id: list.id,
      name: list.name,
      color: list.color,
      folderId: list.folderId,
      position: list.position,
      defaultCreateAsNote: false,
    };

    if (options?.topLevelIndex === undefined) {
      setLists((current) => [...current, newList]);
    } else {
      const nextLists = [...lists, newList];
      const inboxListId = getInboxListId(nextLists);
      const { lists: reorderedLists, folders: reorderedFolders, changed } =
        computeSidebarTopLevelAfterInsertNewEntry(
          folders,
          nextLists,
          inboxListId,
          `list:${list.id}`,
          options.topLevelIndex,
        );

      if (changed) {
        await reorderLists({ lists: reorderedLists, folders: reorderedFolders });
      } else {
        setLists((current) => [...current, newList]);
      }
    }

    setTasksByList((current) => ({ ...current, [list.id]: [] }));
    setActiveView(null);
    setSelectedLabelId(null);
    setSelectedListId(list.id);
    setSelectedTaskId(null);
    setSuppressListSelectionHighlightId(list.id);

    if (listSelectionHighlightTimerRef.current !== null) {
      window.clearTimeout(listSelectionHighlightTimerRef.current);
    }
    listSelectionHighlightTimerRef.current = window.setTimeout(() => {
      listSelectionHighlightTimerRef.current = null;
      setSuppressListSelectionHighlightId((current) =>
        current === list.id ? null : current,
      );
    }, 150);
  }

  async function renameList(listId: string, name: string) {
    const list = await renameTodoList(listId, name);
    setLists((current) =>
      current.map((item) =>
        item.id === listId ? { ...item, name: list.name } : item,
      ),
    );
  }

  async function updateList(
    listId: string,
    input: {
      name: string;
      folderId: string | null;
      color: string | null;
      viewMode?: "stack" | "kanban";
      defaultCreateAsNote?: boolean;
    },
  ) {
    await updateTodoListInDb(listId, input);
    setLists((current) =>
      current.map((item) =>
        item.id === listId
          ? {
              ...item,
              name: input.name,
              folderId: input.folderId,
              color: input.color,
              viewMode: input.viewMode ?? item.viewMode ?? "stack",
              defaultCreateAsNote:
                input.defaultCreateAsNote !== undefined
                  ? input.defaultCreateAsNote
                  : (item.defaultCreateAsNote ?? false),
            }
          : item,
      ),
    );

    if (input.viewMode === "kanban") {
      const columns = await getKanbanColumnsForList(listId);
      setKanbanColumnsByList((current) => ({
        ...current,
        [listId]: columns,
      }));

      const notAssignedColumn = columns.find(
        (column) => column.name === "Not assigned",
      );
      if (notAssignedColumn) {
        setTasksByList((current) => ({
          ...current,
          [listId]:
            current[listId]?.map((task) =>
              !task.parentId && !task.kanbanColumnId
                ? { ...task, kanbanColumnId: notAssignedColumn.id }
                : task,
            ) ?? [],
        }));
      }

      if (selectedListId === listId) {
        setSelectedTaskId(null);
        setIsListCalendarOpen(false);
        setIsListCalendarPreview(false);
        setListCalendarShowingDetails(false);
      }
    }
  }

  const addKanbanColumn = useCallback(
    async (name: string) => {
      if (!selectedListId) return;

      const column = await createKanbanColumn(selectedListId, name);
      setKanbanColumnsByList((current) => ({
        ...current,
        [selectedListId]: [...(current[selectedListId] ?? []), column],
      }));
    },
    [selectedListId],
  );

  const addKanbanTask = useCallback(
    async (columnId: string, name: string) => {
      if (!selectedListId) return;

      const created = await createKanbanTask(selectedListId, columnId, name);
      const newTask: Task = {
        id: created.id,
        name: created.name,
        completed: created.completed,
        details: "",
        hasDetails: false,
        dueDate: created.dueDate ? created.dueDate.toISOString() : null,
        dueTimeMinutes: created.dueTimeMinutes,
        dueDurationMinutes: created.dueDurationMinutes,
        dueTimeZone: normalizeDueTimeZone(created.dueTimeZone),
        calendarColor: created.calendarColor ?? null,
        recurrenceRule: created.recurrenceRule ?? null,
        priority: null,
        pinned: Boolean(created.pinned),
        important: Boolean(created.important),
        isNote: Boolean(created.isNote),
        parentId: created.parentId ?? null,
        kanbanColumnId: columnId,
        labels: [],
      };

      const columns = kanbanColumnsByList[selectedListId] ?? [];
      setTasksByList((current) => {
        const listTasks = current[selectedListId] ?? [];
        const targetIndex = listTasks.filter(
          (task) =>
            !task.completed &&
            !task.parentId &&
            task.kanbanColumnId === columnId,
        ).length;

        return {
          ...current,
          [selectedListId]: rebuildKanbanListTasks(
            [...listTasks, newTask],
            columns,
            newTask.id,
            columnId,
            targetIndex,
          ),
        };
      });
    },
    [kanbanColumnsByList, selectedListId],
  );

  const moveKanbanTask = useCallback(
    async (taskId: string, targetColumnId: string, targetIndex: number) => {
      if (!selectedListId) return;

      const columns = kanbanColumnsByList[selectedListId] ?? [];
      setTasksByList((current) => {
        const listTasks = current[selectedListId] ?? [];
        const nextTasks = rebuildKanbanListTasks(
          listTasks,
          columns,
          taskId,
          targetColumnId,
          targetIndex,
        );

        if (nextTasks === listTasks) return current;

        return {
          ...current,
          [selectedListId]: nextTasks,
        };
      });

      await moveKanbanTaskInDb(
        selectedListId,
        taskId,
        targetColumnId,
        targetIndex,
      );
    },
    [kanbanColumnsByList, selectedListId],
  );

  const removeKanbanColumn = useCallback(
    async (columnId: string) => {
      if (!selectedListId) return;

      await deleteKanbanColumn(selectedListId, columnId);
      setKanbanColumnsByList((current) => ({
        ...current,
        [selectedListId]: (current[selectedListId] ?? []).filter(
          (column) => column.id !== columnId,
        ),
      }));
    },
    [selectedListId],
  );

  const renameKanbanColumnById = useCallback(
    async (columnId: string, name: string) => {
      if (!selectedListId) return;

      const trimmedName = name.trim();
      if (!trimmedName) return;

      await renameKanbanColumn(selectedListId, columnId, trimmedName);
      setKanbanColumnsByList((current) => ({
        ...current,
        [selectedListId]: (current[selectedListId] ?? []).map((column) =>
          column.id === columnId ? { ...column, name: trimmedName } : column,
        ),
      }));
    },
    [selectedListId],
  );

  const [kanbanModalTaskId, setKanbanModalTaskId] = useState<string | null>(
    null,
  );

  const kanbanModalTasks = useMemo(() => {
    if (activeView === "upcoming") {
      return lists.flatMap((list) =>
        (tasksByList[list.id] ?? []).map((task) => ({
          ...task,
          listId: list.id,
          listName: list.name,
        })),
      );
    }

    if (!selectedListId) return [];

    const list = lists.find((item) => item.id === selectedListId);
    return (tasksByList[selectedListId] ?? []).map((task) => ({
      ...task,
      listId: selectedListId,
      listName: list?.name ?? "",
    }));
  }, [activeView, lists, selectedListId, tasksByList]);

  const kanbanModalActions = useMemo(
    () => ({
      tasks: kanbanModalTasks,
      lists: taskMoveTargetLists,
      labels,
      onSetTaskPriority: setTaskPriority,
      onToggleTaskLabel: toggleTaskLabel,
      onLabelsChanged: refreshLabels,
      onMoveTaskToList: moveTaskToList,
      onDeleteTask: deleteTaskById,
    }),
    [
      deleteTaskById,
      kanbanModalTasks,
      labels,
      moveTaskToList,
      refreshLabels,
      setTaskPriority,
      taskMoveTargetLists,
      toggleTaskLabel,
    ],
  );

  const kanbanModalTaskSnapshot = useMemo(
    () =>
      kanbanModalTaskId
        ? getCalendarTaskSnapshot(kanbanModalTaskId, kanbanModalTasks)
        : null,
    [kanbanModalTaskId, kanbanModalTasks],
  );

  useEffect(() => {
    if (isApplyingAppNavigationRef.current) return;
    setKanbanModalTaskId(null);
  }, [activeView, selectedListId, showKanbanListView]);

  const duplicateKanbanTaskById = useCallback(
    async (taskId: string) => {
      if (!selectedListId) return;

      const listTasks = tasksByList[selectedListId] ?? [];
      const source = listTasks.find((task) => task.id === taskId);
      if (!source?.kanbanColumnId) {
        await duplicateTaskById(taskId);
        return;
      }

      const columnId = source.kanbanColumnId;
      const columnTasks = listTasks.filter(
        (task) =>
          !task.completed &&
          !task.parentId &&
          task.kanbanColumnId === columnId,
      );
      const sourceIndex = columnTasks.findIndex((task) => task.id === taskId);
      const targetIndex =
        sourceIndex >= 0 ? sourceIndex + 1 : columnTasks.length;

      const duplicated = await duplicateTaskInDb(taskId);
      const newTask: Task = {
        id: duplicated.id,
        name: duplicated.name,
        completed: duplicated.completed,
        details: duplicated.details,
        hasDetails: taskDetailsHasContent(duplicated.details),
        dueDate: duplicated.dueDate,
        dueTimeMinutes: duplicated.dueTimeMinutes,
        dueDurationMinutes: duplicated.dueDurationMinutes,
        dueTimeZone: duplicated.dueTimeZone,
        calendarColor: duplicated.calendarColor,
        recurrenceRule: duplicated.recurrenceRule,
        priority: duplicated.priority,
        pinned: duplicated.pinned,
        important: duplicated.important,
        isNote: duplicated.isNote,
        parentId: duplicated.parentId,
        kanbanColumnId: columnId,
        labels: duplicated.labels,
      };

      setTasksByList((current) => ({
        ...current,
        [selectedListId]: rebuildKanbanListTasks(
          [...(current[selectedListId] ?? []), newTask],
          kanbanColumnsByList[selectedListId] ?? [],
          newTask.id,
          columnId,
          targetIndex,
        ),
      }));

      await moveKanbanTaskInDb(
        selectedListId,
        newTask.id,
        columnId,
        targetIndex,
      );
    },
    [duplicateTaskInDb, kanbanColumnsByList, selectedListId, tasksByList],
  );

  async function reorderLists(payload: {
    lists: TodoList[];
    folders: ListFolder[];
  }) {
    const inboxListId = getInboxListId(payload.lists);

    setLists(payload.lists);
    setFolders(payload.folders);

    const topLevelListIds = new Set(
      payload.lists
        .filter((list) => list.id !== inboxListId && !list.folderId)
        .map((list) => list.id),
    );

    await reorderSidebarTopLevelInDb(
      payload.lists
        .filter((list) => topLevelListIds.has(list.id))
        .map((list) => ({ id: list.id, position: list.position ?? 0 })),
      payload.folders.map((folder) => ({
        id: folder.id,
        position: folder.position,
      })),
    );
  }

  async function reorderLabels(labelIds: string[]) {
    setLabels((current) => {
      const labelMap = new Map(current.map((label) => [label.id, label]));
      return labelIds
        .map((id) => labelMap.get(id))
        .filter((label): label is TaskLabel => label !== undefined);
    });

    await reorderLabelsInDb(labelIds);
  }

  async function removeList(listId: string) {
    const removedTasks = tasksByList[listId] ?? [];

    await deleteTodoList(listId);

    setLists((current) => current.filter((item) => item.id !== listId));
    setTasksByList((current) => {
      const next = { ...current };
      delete next[listId];
      return next;
    });

    if (selectedListId === listId) {
      setSelectedListId(null);
    }

    if (selectedTaskId && removedTasks.some((task) => task.id === selectedTaskId)) {
      setSelectedTaskId(null);
    }
  }

  function updateLabelInTasks(
    labelId: string,
    updater: (label: TaskLabel) => TaskLabel,
  ) {
    setTasksByList((current) =>
      Object.fromEntries(
        Object.entries(current).map(([listId, tasks]) => [
          listId,
          tasks.map((task) => ({
            ...task,
            labels: task.labels.map((item) =>
              item.id === labelId ? updater(item) : item,
            ),
          })),
        ]),
      ),
    );
  }

  function removeLabelFromTasks(labelId: string) {
    setTasksByList((current) =>
      Object.fromEntries(
        Object.entries(current).map(([listId, tasks]) => [
          listId,
          tasks.map((task) => ({
            ...task,
            labels: task.labels.filter((item) => item.id !== labelId),
          })),
        ]),
      ),
    );
  }

  async function renameLabel(labelId: string, name: string) {
    const label = await renameLabelInDb(labelId, name);
    setLabels((current) =>
      current.map((item) =>
        item.id === labelId
          ? { ...item, label: label.label, color: label.color }
          : item,
      ),
    );
    updateLabelInTasks(labelId, (item) => ({
      ...item,
      label: label.label,
      color: label.color,
    }));
  }

  async function addLabel(name: string, color: string) {
    const label = await createLabelInDb(name, color);
    setLabels((current) => [...current, label]);
  }

  async function removeLabel(labelId: string) {
    await deleteLabelInDb(labelId);
    setLabels((current) => current.filter((item) => item.id !== labelId));
    removeLabelFromTasks(labelId);

    if (selectedLabelId === labelId) {
      setSelectedLabelId(null);
    }
  }

  async function updateLabelColor(labelId: string, color: string) {
    const label = await updateLabelColorInDb(labelId, color);
    setLabels((current) =>
      current.map((item) =>
        item.id === labelId
          ? { ...item, label: label.label, color: label.color }
          : item,
      ),
    );
    updateLabelInTasks(labelId, (item) => ({
      ...item,
      label: label.label,
      color: label.color,
    }));
  }

  async function addTask(name: string, options?: AddTaskOptions) {
    if (!name.trim()) return;

    const targetListId =
      options?.listId ??
      displayedListId ??
      (displayedActiveView === "inbox" ? inboxListId : null) ??
      (displayedLabelId ||
      displayedActiveView === "today" ||
      displayedActiveView === "all" ||
      displayedActiveView === "important"
        ? inboxListId
        : null);
    if (!targetListId) return;

    const targetList = lists.find((item) => item.id === targetListId);
    const createAsNote = options?.isNote ?? Boolean(targetList?.defaultCreateAsNote);

    const dueDateValue =
      options?.dueDate !== undefined
        ? options.dueDate
        : displayedListId || displayedLabelId || displayedActiveView !== "today"
          ? null
          : getTodayDateValue();
    const markImportant = displayedActiveView === "important";
    const task = await createTask(targetListId, name.trim(), dueDateValue, {
      isNote: createAsNote,
    });

    if (markImportant) {
      await updateTaskImportantInDb(task.id, true);
    }

    let resolvedDueTimeMinutes: number | null = null;
    let resolvedDueDurationMinutes: number | null = null;
    let resolvedDueTimeZone: TaskDueTime["dueTimeZone"] = "floating";

    if (options?.dueTime) {
      const updated = await updateTaskDueTimeInDb(task.id, options.dueTime);
      resolvedDueTimeMinutes = updated.dueTimeMinutes;
      resolvedDueDurationMinutes = updated.dueDurationMinutes;
      resolvedDueTimeZone = updated.dueTimeZone;
    }

    let resolvedPriority: number | null = null;
    if (options?.priority !== undefined && options.priority !== null) {
      const updated = await updateTaskPriorityInDb(task.id, options.priority);
      resolvedPriority = updated.priority;
    }

    let resolvedRecurrenceRule: string | null = null;
    if (options?.recurrenceRule !== undefined) {
      const updated = await updateTaskRecurrenceInDb(
        task.id,
        options.recurrenceRule,
      );
      resolvedRecurrenceRule = updated.recurrenceRule;
    }

    let resolvedLabels: TaskLabel[] = [];
    if (options?.label?.trim()) {
      await addTaskLabelInDb(task.id, options.label.trim());
      resolvedLabels = await getTaskLabels(task.id);
      refreshLabels();
    }

    const createdSubtasks: Task[] = [];
    if (subtasksEnabled && options?.subtasks?.length && !createAsNote) {
      for (const subtaskName of options.subtasks) {
        const subtask = await createSubtask(task.id, subtaskName);
        createdSubtasks.push({
          id: subtask.id,
          name: subtask.name,
          completed: false,
          details: "",
          hasDetails: false,
          dueDate: null,
          dueTimeMinutes: null,
          dueDurationMinutes: null,
          dueTimeZone: "floating",
          calendarColor: null,
          recurrenceRule: null,
          priority: null,
          pinned: false,
          important: false,
          isNote: false,
          parentId: subtask.parentId,
          labels: [],
        });
      }
    }

    const newTask: Task = {
      id: task.id,
      name: task.name,
      completed: task.completed,
      details: task.details,
      hasDetails: taskDetailsHasContent(task.details),
      dueDate: task.dueDate ? new Date(task.dueDate).toISOString() : null,
      dueTimeMinutes: resolvedDueTimeMinutes,
      dueDurationMinutes: resolvedDueDurationMinutes,
      dueTimeZone: resolvedDueTimeZone,
      calendarColor: null,
      recurrenceRule: resolvedRecurrenceRule,
      priority: resolvedPriority,
      pinned: false,
      important: markImportant,
      isNote: createAsNote,
      parentId: null,
      labels: resolvedLabels,
    };

    setTasksByList((current) => ({
      ...current,
      [targetListId]: [
        newTask,
        ...createdSubtasks,
        ...(current[targetListId] ?? []),
      ],
    }));

    if (options?.keepFormOpen) {
      selectNewTaskInList(task.id);
      return;
    }

    await selectNewTaskAndFocusDetails(task.id);
  }

  async function addCalendarTask(payload: {
    name: string;
    dueDate: string;
    details: string;
    listId: string;
    dueTimeMinutes?: number | null;
  }) {
    const { name, dueDate, details, listId, dueTimeMinutes = null } = payload;
    if (!name.trim() || !listId) return;

    const list = lists.find((item) => item.id === listId);
    const createAsNote = Boolean(list?.defaultCreateAsNote);
    const task = await createTask(listId, name.trim(), dueDate, {
      isNote: createAsNote,
    });
    const detailsHtml = plainTextToTaskDetails(details);

    if (detailsHtml) {
      await updateTaskDetailsInDb(task.id, detailsHtml);
    }

    let resolvedDueTimeMinutes: number | null = null;
    let resolvedDueDurationMinutes: number | null = null;
    let resolvedDueTimeZone: TaskDueTime["dueTimeZone"] = "floating";

    if (dueTimeMinutes !== null && dueTimeMinutes !== undefined) {
      const updated = await updateTaskDueTimeInDb(task.id, {
        dueTimeMinutes,
        dueDurationMinutes: null,
        dueTimeZone: "floating",
      });
      resolvedDueTimeMinutes = updated.dueTimeMinutes;
      resolvedDueDurationMinutes = updated.dueDurationMinutes;
      resolvedDueTimeZone = updated.dueTimeZone;
    }

    const newTask: Task = {
      id: task.id,
      name: task.name,
      completed: task.completed,
      details: detailsHtml,
      hasDetails: taskDetailsHasContent(detailsHtml),
      dueDate: task.dueDate ? new Date(task.dueDate).toISOString() : null,
      dueTimeMinutes: resolvedDueTimeMinutes,
      dueDurationMinutes: resolvedDueDurationMinutes,
      dueTimeZone: resolvedDueTimeZone,
      calendarColor: null,
      recurrenceRule: null,
      priority: null,
      pinned: false,
      important: false,
      isNote: createAsNote,
      parentId: null,
      labels: [],
    };

    setTasksByList((current) => ({
      ...current,
      [listId]: [newTask, ...(current[listId] ?? [])],
    }));

    if (
      activeView === "calendar" ||
      activeView === "upcoming" ||
      isListCalendarOpen
    ) {
      return;
    }

    selectNewTaskAndFocusDetails(task.id);
  }

  async function startCalendarTask(payload: {
    dueDate: string;
    listId: string;
    dueTimeMinutes?: number | null;
    dueDurationMinutes?: number | null;
  }): Promise<string | null> {
    const {
      dueDate,
      listId,
      dueTimeMinutes = null,
      dueDurationMinutes = null,
    } = payload;
    if (!listId) return null;

    const list = lists.find((item) => item.id === listId);
    const createAsNote = Boolean(list?.defaultCreateAsNote);
    const task = await createTask(listId, "", dueDate, {
      isNote: createAsNote,
      allowEmptyName: true,
    });

    let resolvedDueTimeMinutes: number | null = null;
    let resolvedDueDurationMinutes: number | null = null;
    let resolvedDueTimeZone: TaskDueTime["dueTimeZone"] = "floating";

    if (dueTimeMinutes !== null && dueTimeMinutes !== undefined) {
      const updated = await updateTaskDueTimeInDb(task.id, {
        dueTimeMinutes,
        dueDurationMinutes,
        dueTimeZone: "floating",
      });
      resolvedDueTimeMinutes = updated.dueTimeMinutes;
      resolvedDueDurationMinutes = updated.dueDurationMinutes;
      resolvedDueTimeZone = updated.dueTimeZone;
    }

    const newTask: Task = {
      id: task.id,
      name: task.name,
      completed: task.completed,
      details: "",
      hasDetails: false,
      dueDate: task.dueDate ? new Date(task.dueDate).toISOString() : null,
      dueTimeMinutes: resolvedDueTimeMinutes,
      dueDurationMinutes: resolvedDueDurationMinutes,
      dueTimeZone: resolvedDueTimeZone,
      calendarColor: null,
      recurrenceRule: null,
      priority: null,
      pinned: false,
      important: false,
      isNote: Boolean(task.isNote),
      parentId: null,
      labels: [],
    };

    setTasksByList((current) => ({
      ...current,
      [listId]: [newTask, ...(current[listId] ?? [])],
    }));

    return task.id;
  }

  async function toggleTask(taskId: string, options?: ToggleTaskOptions) {
    let listId = selectedListId;

    if (!listId) {
      for (const [id, listTasks] of Object.entries(tasksByList)) {
        if (listTasks.some((item) => item.id === taskId)) {
          listId = id;
          break;
        }
      }
    }

    if (!listId) return;

    const task = (tasksByList[listId] ?? []).find((item) => item.id === taskId);
    if (!task) return;

    const completed = !task.completed;

    if (completed) {
      if (isTaskTitleAndDetailsEmpty(task.name, task.details)) {
        const result = await toggleTaskInDb(taskId, true);
        if ("deleted" in result && result.deleted) {
          removeTasksFromAllLists([taskId]);
        }
        if (selectedTaskId === taskId) {
          setSelectedTaskId(null);
        }
        return;
      }

      if (completingTaskIds.has(taskId) || checkAnimatingTaskIds.has(taskId)) {
        return;
      }

      setCheckAnimatingTaskIds((current) => new Set(current).add(taskId));

      const useAcceleratedCompletion = sessionCompletionCountRef.current >= 1;
      sessionCompletionCountRef.current += 1;
      const checkboxAnimationMs = getCompletionAnimationMs(
        CHECKBOX_COMPLETE_ANIMATION_MS,
        useAcceleratedCompletion,
      );
      const completionDisplayMs = getCompletionAnimationMs(
        COMPLETION_DISPLAY_MS,
        useAcceleratedCompletion,
      );
      setCompletingTasks((current) => {
        const ids = new Set(current.ids).add(taskId);
        if (!useAcceleratedCompletion) {
          return { ...current, ids };
        }

        return {
          ids,
          withoutBackgroundIds: new Set(current.withoutBackgroundIds).add(taskId),
        };
      });

      if (selectedTaskId === taskId) {
        const nextTaskId =
          getVisibleTasks(
            activeView,
            selectedListId ?? listId,
            selectedLabelId,
            lists,
            tasksByList,
          ).find((item) => item.id !== taskId)?.id ?? null;
        setSelectedTaskId(nextTaskId);
      }

      clearCompletionTimer(taskId);
      completionTimerRef.current[taskId] = window.setTimeout(() => {
        setCheckAnimatingTaskIds((current) => {
          if (!current.has(taskId)) return current;
          const next = new Set(current);
          next.delete(taskId);
          return next;
        });
        scheduleUndo(
          {
            taskId,
            listId,
            taskName: task.name,
            undoAnchor: options?.undoAnchor,
          },
          options?.undoVisibleMs,
        );

        completionTimerRef.current[taskId] = window.setTimeout(() => {
          void finalizeTaskCompletion(taskId, listId);
        }, completionDisplayMs);
      }, checkboxAnimationMs);
      return;
    }

    dismissUndo();
    clearCompletionTimer(taskId);
    removeCompletingTask(taskId);

    await toggleTaskInDb(taskId, false);

    setTasksByList((current) => ({
      ...current,
      [listId]: (current[listId] ?? []).map((item) =>
        item.id === taskId
          ? { ...item, completed: false, updatedAt: new Date().toISOString() }
          : item,
      ),
    }));
  }

  const uncompleteTaskFromStorage = useCallback(
    async (taskId: string) => {
      for (const listTasks of Object.values(tasksByList)) {
        if (listTasks.some((item) => item.id === taskId && item.completed)) {
          await toggleTask(taskId);
          return;
        }
      }

      await toggleTaskInDb(taskId, false);
    },
    [tasksByList],
  );

  const permanentlyDeleteTaskFromStorage = useCallback(
    async (taskId: string) => {
      const removedIds = new Set<string>([taskId]);

      for (const listTasks of Object.values(tasksByList)) {
        for (const item of listTasks) {
          if (item.parentId === taskId) {
            removedIds.add(item.id);
          }
        }
      }

      if (selectedTaskId && removedIds.has(selectedTaskId)) {
        await detailsSaveControllerRef.current?.flushSave();
      }

      const deletedIds = await permanentlyDeleteOwnedTask(taskId);
      removeTasksFromAllLists(deletedIds);
    },
    [removeTasksFromAllLists, selectedTaskId, tasksByList],
  );

  const handleDetailsSaved = useCallback((taskId: string, details: string) => {
    const hasDetails = taskDetailsHasContent(details);
    const imageSrcs = extractTaskDetailImageSrcs(details);
    setTasksByList((current) => {
      const next = { ...current };

      for (const listId of Object.keys(next)) {
        next[listId] = next[listId].map((task) =>
          task.id === taskId
            ? {
                ...task,
                details,
                hasDetails,
                imageSrcs,
                contentUpdatedAt:
                  task.details === details
                    ? task.contentUpdatedAt
                    : new Date().toISOString(),
              }
            : task,
        );
      }

      return next;
    });
  }, []);

  const handleTaskHasDetailsKnown = useCallback(
    (taskId: string, hasDetails: boolean) => {
      setTasksByList((current) => {
        let changed = false;
        const next = { ...current };

        for (const listId of Object.keys(next)) {
          next[listId] = next[listId].map((task) => {
            if (task.id !== taskId || task.hasDetails === hasDetails) {
              return task;
            }

            changed = true;
            return { ...task, hasDetails };
          });
        }

        return changed ? next : current;
      });
    },
    [],
  );

  const handleTaskRenamed = useCallback((taskId: string, name: string) => {
    if (!name.trim()) return;

    setTasksByList((current) => {
      const next = { ...current };

      for (const listId of Object.keys(next)) {
        next[listId] = next[listId].map((task) =>
          task.id === taskId && task.name !== name
            ? { ...task, name, contentUpdatedAt: new Date().toISOString() }
            : task,
        );
      }

      return next;
    });
  }, []);

  const handleDueDateUpdated = useCallback(
    (
      taskId: string,
      dueDate: string | null,
      dueTime?: {
        dueTimeMinutes: number | null;
        dueDurationMinutes: number | null;
        dueTimeZone: string;
      },
    ) => {
      setTasksByList((current) => {
        const next = { ...current };

        for (const listId of Object.keys(next)) {
          next[listId] = next[listId].map((task) =>
            task.id === taskId
              ? {
                  ...task,
                  dueDate,
                  ...(dueTime ?? {}),
                }
              : task,
          );
        }

        return next;
      });
    },
    [],
  );

  const handleRecurrenceUpdated = useCallback(
    (taskId: string, recurrenceRule: string | null) => {
      setTasksByList((current) => {
        const next = { ...current };

        for (const listId of Object.keys(next)) {
          next[listId] = next[listId].map((task) =>
            task.id === taskId ? { ...task, recurrenceRule } : task,
          );
        }

        return next;
      });
    },
    [],
  );

  const handleUndoRecurrence = useCallback(async () => {
    const undo = pendingRecurrenceUndoRef.current;
    if (!undo) return;

    const previousRule = parseRecurrenceRule(undo.previousRecurrenceRule);
    const updated = await updateTaskRecurrenceInDb(undo.taskId, previousRule);
    handleRecurrenceUpdated(undo.taskId, updated.recurrenceRule);
    dismissRecurrenceUndo();
  }, [dismissRecurrenceUndo, handleRecurrenceUpdated]);

  const handlePriorityUpdated = useCallback(
    (taskId: string, priority: number | null) => {
      setTasksByList((current) => {
        const next = { ...current };

        for (const listId of Object.keys(next)) {
          next[listId] = next[listId].map((task) =>
            task.id === taskId ? { ...task, priority } : task,
          );
        }

        return next;
      });
    },
    [],
  );

  const handleCalendarColorUpdated = useCallback(
    (taskId: string, calendarColor: string | null) => {
      setTasksByList((current) => {
        const next = { ...current };

        for (const listId of Object.keys(next)) {
          next[listId] = next[listId].map((task) =>
            task.id === taskId ? { ...task, calendarColor } : task,
          );
        }

        return next;
      });
    },
    [],
  );

  const handlePinnedUpdated = useCallback((taskId: string, pinned: boolean) => {
    setTasksByList((current) => {
      const next = { ...current };

      for (const listId of Object.keys(next)) {
        next[listId] = next[listId].map((task) =>
          task.id === taskId ? { ...task, pinned } : task,
        );
      }

      return next;
    });
  }, []);

  const handleImportantUpdated = useCallback(
    (taskId: string, important: boolean) => {
      setTasksByList((current) => {
        const next = { ...current };

        for (const listId of Object.keys(next)) {
          next[listId] = next[listId].map((task) =>
            task.id === taskId ? { ...task, important } : task,
          );
        }

        return next;
      });
    },
    [],
  );

  const handleTaskLabelsUpdated = useCallback(
    (taskId: string, nextLabels: TaskLabel[]) => {
      setTasksByList((current) => {
        const next = { ...current };

        for (const listId of Object.keys(next)) {
          next[listId] = next[listId].map((task) =>
            task.id === taskId ? { ...task, labels: nextLabels } : task,
          );
        }

        return next;
      });
    },
    [],
  );

  async function renameTask(taskId: string, name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;

    const updatedTask = await renameTaskInDb(taskId, trimmed);
    handleTaskRenamed(taskId, updatedTask.name);
  }

  const handleDueTimeUpdated = useCallback(
    (taskId: string, dueTime: TaskDueTime) => {
      setTasksByList((current) => {
        const next = { ...current };

        for (const listId of Object.keys(next)) {
          next[listId] = next[listId].map((task) =>
            task.id === taskId
              ? {
                  ...task,
                  dueTimeMinutes: dueTime.dueTimeMinutes,
                  dueDurationMinutes: dueTime.dueDurationMinutes,
                  dueTimeZone: dueTime.dueTimeZone,
                }
              : task,
          );
        }

        return next;
      });
    },
    [],
  );

  async function setTaskDueTime(taskId: string, dueTime: TaskDueTime) {
    const currentTask = Object.values(tasksByListRef.current)
      .flat()
      .find((item) => item.id === taskId);
    const implicitDateKey = implicitDueDateKeyWhenSchedulingTime(
      currentTask?.dueDate ?? null,
      dueTime.dueTimeMinutes,
    );

    if (implicitDateKey) {
      await setTaskDueDateAndTime(taskId, implicitDateKey, dueTime);
      return;
    }

    handleDueTimeUpdated(taskId, dueTime);

    const updated = await updateTaskDueTimeInDb(taskId, dueTime);
    handleDueTimeUpdated(taskId, {
      dueTimeMinutes: updated.dueTimeMinutes,
      dueDurationMinutes: updated.dueDurationMinutes,
      dueTimeZone: updated.dueTimeZone,
    });
  }

  async function setTaskDueDate(taskId: string, dateValue: string | null) {
    const normalizedDateValue = dateValue ?? null;
    const optimisticDueDate = normalizedDateValue
      ? new Date(`${normalizedDateValue}T00:00:00`).toISOString()
      : null;
    handleDueDateUpdated(taskId, optimisticDueDate);

    const updated = await updateTaskDueDateInDb(taskId, normalizedDateValue);
    const dueDate = updated.dueDate
      ? new Date(updated.dueDate).toISOString()
      : null;

    handleDueDateUpdated(taskId, dueDate, {
      dueTimeMinutes: updated.dueTimeMinutes,
      dueDurationMinutes: updated.dueDurationMinutes,
      dueTimeZone: updated.dueTimeZone,
    });
  }

  // Updates both the due date and due time in a single optimistic update and
  // a single server round trip. Used when a calendar drag moves a task to a
  // different day AND a different time slot at once — issuing separate
  // setTaskDueDate/setTaskDueTime calls in that case can race on the server
  // (the date-change request resets time fields) and cause the task to
  // briefly flash back to its old position before settling.
  async function setTaskDueDateAndTime(
    taskId: string,
    dateValue: string | null,
    dueTime: TaskDueTime,
  ) {
    const normalizedDateValue = dateValue ?? null;
    const optimisticDueDate = normalizedDateValue
      ? new Date(`${normalizedDateValue}T00:00:00`).toISOString()
      : null;
    handleDueDateUpdated(taskId, optimisticDueDate, {
      dueTimeMinutes: dueTime.dueTimeMinutes,
      dueDurationMinutes: dueTime.dueDurationMinutes,
      dueTimeZone: dueTime.dueTimeZone,
    });

    const updated = await updateTaskDueDateAndTimeInDb(
      taskId,
      normalizedDateValue,
      dueTime,
    );
    const dueDate = updated.dueDate
      ? new Date(updated.dueDate).toISOString()
      : null;

    handleDueDateUpdated(taskId, dueDate, {
      dueTimeMinutes: updated.dueTimeMinutes,
      dueDurationMinutes: updated.dueDurationMinutes,
      dueTimeZone: updated.dueTimeZone,
    });
  }

  async function moveUpcomingTaskToDate(taskId: string, dateKey: string) {
    const task = Object.values(tasksByListRef.current)
      .flat()
      .find((item) => item.id === taskId);
    if (!task) return;

    if (task.dueTimeMinutes === null) {
      await setTaskDueDate(taskId, dateKey);
      return;
    }

    await setTaskDueDateAndTime(taskId, dateKey, {
      dueTimeMinutes: task.dueTimeMinutes,
      dueDurationMinutes: task.dueDurationMinutes,
      dueTimeZone: normalizeDueTimeZone(task.dueTimeZone),
    });
  }

  async function addUpcomingTask(dateKey: string, name: string) {
    if (!inboxListId) return;

    await addCalendarTask({
      name,
      dueDate: dateKey,
      details: "",
      listId: inboxListId,
    });
  }

  async function skipRecurringOccurrence(
    taskId: string,
    occurrenceDateKey: string,
  ) {
    const task = Object.values(tasksByListRef.current)
      .flat()
      .find((item) => item.id === taskId);
    if (!task) return;

    const rule = parseRecurrenceRule(task.recurrenceRule);
    if (!rule) return;

    const nextRule = addExcludedRecurrenceDateKey(rule, occurrenceDateKey);
    await setTaskRecurrence(taskId, nextRule);
  }

  async function deleteRecurringOccurrence(
    taskId: string,
    occurrenceDateKey: string,
  ) {
    const task = Object.values(tasksByListRef.current)
      .flat()
      .find((item) => item.id === taskId);
    if (!task) return;

    const rule = parseRecurrenceRule(task.recurrenceRule);
    if (!rule) {
      await deleteTaskById(taskId);
      return;
    }

    await skipRecurringOccurrence(taskId, occurrenceDateKey);
  }

  async function completeRecurringOccurrence(
    taskId: string,
    occurrenceDateKey: string,
  ) {
    await skipRecurringOccurrence(taskId, occurrenceDateKey);
  }

  async function appendSplitRecurringTaskToList(
    duplicated: Awaited<ReturnType<typeof duplicateTaskInDb>>,
    targetDateKey: string,
    nextDueTime: TaskDueTime | null,
  ) {
    const newTask: Task = {
      id: duplicated.id,
      name: duplicated.name,
      completed: duplicated.completed,
      details: duplicated.details,
      hasDetails: taskDetailsHasContent(duplicated.details),
      dueDate: new Date(`${targetDateKey}T00:00:00`).toISOString(),
      dueTimeMinutes: nextDueTime?.dueTimeMinutes ?? duplicated.dueTimeMinutes,
      dueDurationMinutes:
        nextDueTime?.dueDurationMinutes ?? duplicated.dueDurationMinutes,
      dueTimeZone: nextDueTime?.dueTimeZone ?? duplicated.dueTimeZone,
      calendarColor: duplicated.calendarColor,
      recurrenceRule: duplicated.recurrenceRule,
      priority: duplicated.priority,
      pinned: duplicated.pinned,
      important: duplicated.important,
      isNote: duplicated.isNote,
      parentId: duplicated.parentId,
      kanbanColumnId: duplicated.kanbanColumnId ?? null,
      labels: duplicated.labels,
    };

    setTasksByList((current) => ({
      ...current,
      [duplicated.listId]: [newTask, ...(current[duplicated.listId] ?? [])],
    }));
  }

  function getRecurringSeriesAnchorDateKey(
    taskId: string,
    fallbackDateKey: string,
  ) {
    for (const listTasks of Object.values(tasksByListRef.current)) {
      const masterTask = listTasks.find((item) => item.id === taskId);
      if (masterTask?.dueDate) {
        return masterTask.dueDate.slice(0, 10);
      }
    }

    return fallbackDateKey;
  }

  async function applyRecurringScheduleChangeFollowing(
    request: import("@/lib/calendar-recurring-schedule-change").CalendarRecurringScheduleChangeRequest,
  ) {
    const { task, sourceDateKey, targetSlot, nextDueTime } = request;
    const rule = parseRecurrenceRule(task.recurrenceRule);
    const seriesAnchorDateKey = getRecurringSeriesAnchorDateKey(
      task.id,
      sourceDateKey,
    );

    if (!rule) {
      if (nextDueTime) {
        await setTaskDueDateAndTime(task.id, targetSlot.dateKey, nextDueTime);
      } else {
        await setTaskDueDate(task.id, targetSlot.dateKey);
      }
      return;
    }

    const isEditingSeriesAnchor = sourceDateKey === seriesAnchorDateKey;

    if (isEditingSeriesAnchor) {
      if (nextDueTime) {
        if (targetSlot.dateKey === seriesAnchorDateKey) {
          await setTaskDueTime(task.id, nextDueTime);
        } else {
          await setTaskDueDateAndTime(task.id, targetSlot.dateKey, nextDueTime);
        }
      } else {
        await setTaskDueDate(task.id, targetSlot.dateKey);
      }
      return;
    }

    const truncatedRule = excludeRecurringOccurrencesFromDateKey(
      seriesAnchorDateKey,
      rule,
      sourceDateKey,
    );
    await setTaskRecurrence(task.id, truncatedRule);

    const duplicated = await duplicateTaskInDb(task.id);
    const nextSeriesRule = copyRecurrenceSeriesCadence(rule);
    await updateTaskRecurrenceInDb(duplicated.id, nextSeriesRule);
    if (nextDueTime) {
      await updateTaskDueDateAndTimeInDb(
        duplicated.id,
        targetSlot.dateKey,
        nextDueTime,
      );
    } else {
      await updateTaskDueDateInDb(duplicated.id, targetSlot.dateKey);
    }

    duplicated.recurrenceRule =
      serializeRecurrenceRule(nextSeriesRule) ?? duplicated.recurrenceRule;

    await appendSplitRecurringTaskToList(
      duplicated,
      targetSlot.dateKey,
      nextDueTime,
    );
    handleRecurrenceUpdated(
      task.id,
      serializeRecurrenceRule(truncatedRule),
    );
  }

  async function applyRecurringScheduleChangeThisOnly(
    request: import("@/lib/calendar-recurring-schedule-change").CalendarRecurringScheduleChangeRequest,
  ) {
    const { task, sourceDateKey, targetSlot, nextDueTime } = request;
    const rule = parseRecurrenceRule(task.recurrenceRule);
    if (!rule) return;

    if (
      sourceDateKey === targetSlot.dateKey &&
      nextDueTime &&
      nextDueTime.dueTimeMinutes !== null
    ) {
      const nextRule = setRecurrenceOccurrenceOverride(rule, sourceDateKey, {
        dueTimeMinutes: nextDueTime.dueTimeMinutes,
        dueDurationMinutes: nextDueTime.dueDurationMinutes,
        dueTimeZone: nextDueTime.dueTimeZone,
      });
      await setTaskRecurrence(task.id, nextRule);
      return;
    }

    const nextRule = addExcludedRecurrenceDateKey(rule, sourceDateKey);
    await setTaskRecurrence(task.id, nextRule);

    const duplicated = await duplicateTaskInDb(task.id);
    await updateTaskRecurrenceInDb(duplicated.id, null);
    if (nextDueTime) {
      await updateTaskDueDateAndTimeInDb(
        duplicated.id,
        targetSlot.dateKey,
        nextDueTime,
      );
    } else {
      await updateTaskDueDateInDb(duplicated.id, targetSlot.dateKey);
    }

    const newTask: Task = {
      id: duplicated.id,
      name: duplicated.name,
      completed: duplicated.completed,
      details: duplicated.details,
      hasDetails: taskDetailsHasContent(duplicated.details),
      dueDate: new Date(`${targetSlot.dateKey}T00:00:00`).toISOString(),
      dueTimeMinutes: nextDueTime?.dueTimeMinutes ?? null,
      dueDurationMinutes: nextDueTime?.dueDurationMinutes ?? null,
      dueTimeZone: nextDueTime?.dueTimeZone ?? duplicated.dueTimeZone,
      calendarColor: duplicated.calendarColor,
      recurrenceRule: null,
      priority: duplicated.priority,
      pinned: duplicated.pinned,
      important: duplicated.important,
      isNote: duplicated.isNote,
      parentId: duplicated.parentId,
      kanbanColumnId: duplicated.kanbanColumnId ?? null,
      labels: duplicated.labels,
    };

    setTasksByList((current) => ({
      ...current,
      [duplicated.listId]: [newTask, ...(current[duplicated.listId] ?? [])],
    }));
  }

  async function setTaskRecurrence(
    taskId: string,
    rule: TaskRecurrenceRule | null,
  ) {
    let previousRecurrenceRule: string | null = null;
    let taskName = "";
    let listId = "";

    for (const [currentListId, listTasks] of Object.entries(
      tasksByListRef.current,
    )) {
      const task = listTasks.find((item) => item.id === taskId);
      if (!task) continue;

      previousRecurrenceRule = task.recurrenceRule;
      taskName = task.name;
      listId = currentListId;
      break;
    }

    const updated = await updateTaskRecurrenceInDb(taskId, rule);
    handleRecurrenceUpdated(taskId, updated.recurrenceRule);

    if (previousRecurrenceRule !== updated.recurrenceRule) {
      scheduleRecurrenceUndo({
        taskId,
        listId,
        taskName,
        previousRecurrenceRule,
        message: getRecurrenceUndoMessage(rule),
      });
    }
  }

  async function setTaskPriority(taskId: string, priority: number | null) {
    const updated = await updateTaskPriorityInDb(taskId, priority);
    handlePriorityUpdated(taskId, updated.priority);
  }

  async function setTaskCalendarColor(
    taskId: string,
    calendarColor: string | null,
  ) {
    let previousColor: string | null = null;
    for (const listTasks of Object.values(tasksByList)) {
      const match = listTasks.find((task) => task.id === taskId);
      if (match) {
        previousColor = match.calendarColor;
        break;
      }
    }

    handleCalendarColorUpdated(taskId, calendarColor);

    try {
      const updated = await updateTaskCalendarColorInDb(taskId, calendarColor);
      handleCalendarColorUpdated(taskId, updated.calendarColor);
    } catch {
      handleCalendarColorUpdated(taskId, previousColor);
    }
  }

  async function setTaskPinned(taskId: string, pinned: boolean) {
    handlePinnedUpdated(taskId, pinned);

    try {
      await updateTaskPinnedInDb(taskId, pinned);
    } catch {
      handlePinnedUpdated(taskId, !pinned);
    }
  }

  async function setTaskImportant(taskId: string, important: boolean) {
    handleImportantUpdated(taskId, important);

    try {
      await updateTaskImportantInDb(taskId, important);
    } catch {
      handleImportantUpdated(taskId, !important);
    }
  }

  async function toggleTaskLabel(
    taskId: string,
    labelId: string,
    assigned: boolean,
  ) {
    const updatedLabels = await setTaskLabelInDb(taskId, labelId, assigned);
    handleTaskLabelsUpdated(taskId, updatedLabels);
    refreshLabels();
    return updatedLabels;
  }

  function findTaskListId(taskId: string) {
    return resolveTaskSourceListId(taskId, tasksByList);
  }

  function getSubtaskInsertIndex(tasks: Task[], parentId: string) {
    const parentIndex = tasks.findIndex((item) => item.id === parentId);
    if (parentIndex < 0) return tasks.length;

    let insertIndex = parentIndex + 1;
    while (
      insertIndex < tasks.length &&
      tasks[insertIndex]?.parentId === parentId
    ) {
      insertIndex += 1;
    }

    return insertIndex;
  }

  async function addSubtask(parentId: string): Promise<TaskListItem | null> {
    const parentListId = findTaskListId(parentId);
    if (!parentListId) return null;

    const parentTask = (tasksByList[parentListId] ?? []).find(
      (item) => item.id === parentId,
    );
    if (!parentTask || parentTask.parentId || parentTask.isNote) {
      return null;
    }

    try {
      const subtask = await createSubtask(parentId, "");
      const newTask: TaskListItem = {
        id: subtask.id,
        name: subtask.name,
        completed: false,
        details: "",
        hasDetails: false,
        dueDate: null,
        dueTimeMinutes: null,
        dueDurationMinutes: null,
        dueTimeZone: "floating",
        calendarColor: null,
        recurrenceRule: null,
        priority: null,
        pinned: false,
        important: false,
        isNote: false,
        parentId: subtask.parentId,
        labels: [],
        listId: parentListId,
        listName: lists.find((list) => list.id === parentListId)?.name,
      };

      setTasksByList((current) => {
        const listTasks = current[parentListId] ?? [];
        const insertIndex = getSubtaskInsertIndex(listTasks, parentId);

        return {
          ...current,
          [parentListId]: [
            ...listTasks.slice(0, insertIndex),
            newTask,
            ...listTasks.slice(insertIndex),
          ],
        };
      });

      saveSubtasksExpanded(parentId, true);

      return newTask;
    } catch {
      return null;
    }
  }

  function restoreArchivedTasks(
    restoredTasks: import("@/app/actions/todo").RestoredTaskItem[],
  ) {
    if (restoredTasks.length === 0) return;

    setTasksByList((current) => {
      const next = { ...current };

      for (const task of restoredTasks) {
        const listTasks = next[task.listId] ?? [];
        if (listTasks.some((item) => item.id === task.id)) continue;

        next[task.listId] = [...listTasks, task];
      }

      return next;
    });
  }

  const handleUndoDelete = useCallback(async () => {
    const undo = pendingDeleteUndoRef.current;
    if (!undo) return;

    dismissDeleteUndo();

    try {
      const restoredTasks = await restoreArchivedTask(undo.taskId);
      restoreArchivedTasks(restoredTasks);
    } catch {
      // Delete undo window expired or task was already permanently removed.
    }
  }, [dismissDeleteUndo]);

  async function duplicateTaskById(
    taskId: string,
    options?: { insertAfterTaskId?: string | null },
  ) {
    const sourceListId = findTaskListId(taskId);
    if (!sourceListId) return;

    const duplicated = await duplicateTaskInDb(taskId);
    const newTask: Task = {
      id: duplicated.id,
      name: duplicated.name,
      completed: duplicated.completed,
      details: duplicated.details,
      hasDetails: taskDetailsHasContent(duplicated.details),
      dueDate: duplicated.dueDate,
      dueTimeMinutes: duplicated.dueTimeMinutes,
      dueDurationMinutes: duplicated.dueDurationMinutes,
      dueTimeZone: duplicated.dueTimeZone,
      calendarColor: duplicated.calendarColor,
      recurrenceRule: duplicated.recurrenceRule,
      priority: duplicated.priority,
      pinned: duplicated.pinned,
      important: duplicated.important,
      isNote: duplicated.isNote,
      parentId: duplicated.parentId,
      kanbanColumnId: duplicated.kanbanColumnId ?? null,
      labels: duplicated.labels,
    };

    const listId = duplicated.listId;
    let nextTaskIds: string[] | null = null;

    setTasksByList((current) => {
      const tasks = [...(current[listId] ?? [])];
      const afterId = options?.insertAfterTaskId;

      if (afterId) {
        const index = tasks.findIndex((task) => task.id === afterId);
        if (index >= 0) {
          tasks.splice(index + 1, 0, newTask);
          nextTaskIds = tasks.map((task) => task.id);
          return { ...current, [listId]: tasks };
        }
      }

      return { ...current, [listId]: [newTask, ...tasks] };
    });

    if (nextTaskIds) {
      await reorderTasksInDb(listId, nextTaskIds);
    }

    await selectNewTaskAndFocusDetails(newTask.id);
  }

  async function deleteTaskById(
    taskId: string,
    options?: { scheduleUndo?: boolean },
  ) {
    let deleteUndoSnapshot: PendingDeleteUndo | null = null;
    let shouldScheduleDeleteUndo = Boolean(options?.scheduleUndo);

    for (const [listId, listTasks] of Object.entries(tasksByList)) {
      const task = listTasks.find((item) => item.id === taskId);
      if (!task) continue;

      if (task.isNote) {
        shouldScheduleDeleteUndo = true;
      }

      if (shouldScheduleDeleteUndo) {
        deleteUndoSnapshot = {
          taskId,
          listId,
          taskName: task.name,
          isNote: task.isNote,
        };
      }
      break;
    }

    const removedIds = new Set<string>([taskId]);

    for (const listTasks of Object.values(tasksByList)) {
      for (const item of listTasks) {
        if (item.parentId === taskId) {
          removedIds.add(item.id);
        }
      }
    }

    if (selectedTaskId && removedIds.has(selectedTaskId)) {
      await detailsSaveControllerRef.current?.flushSave();
    }

    let archivedItems: ArchivedTaskItem[] = [];
    try {
      archivedItems = await deleteTaskInDb(taskId);
    } catch {
      return;
    }

    if (archivedItems.length > 0) {
      dispatchArchivedTasksAdded(archivedItems);
    }

    setTasksByList((current) => {
      const next = { ...current };

      for (const currentListId of Object.keys(next)) {
        next[currentListId] = next[currentListId].filter(
          (item) => !removedIds.has(item.id),
        );
      }

      return next;
    });

    if (selectedTaskId && removedIds.has(selectedTaskId)) {
      setSelectedTaskId(null);
    }

    if (shouldScheduleDeleteUndo && deleteUndoSnapshot && archivedItems.length > 0) {
      scheduleDeleteUndo(deleteUndoSnapshot);
    }
  }

  async function deleteTaskFromCalendarView(taskId: string) {
    await deleteTaskById(taskId, { scheduleUndo: true });
  }

  async function moveTaskToList(
    taskId: string,
    sourceListId: string,
    targetListId: string,
  ) {
    const resolvedSourceListId =
      resolveTaskSourceListId(taskId, tasksByList, sourceListId) ??
      sourceListId;
    if (!resolvedSourceListId || resolvedSourceListId === targetListId) return;

    const sourceTasks = tasksByList[resolvedSourceListId] ?? [];
    const task = sourceTasks.find((item) => item.id === taskId);
    if (!task) return;

    const childIds = sourceTasks
      .filter((item) => item.parentId === taskId)
      .map((item) => item.id);
    const movingIds = new Set([taskId, ...childIds]);
    const removedSelectionId =
      selectedTaskId && movingIds.has(selectedTaskId) ? selectedTaskId : null;
    const shouldReselect = removedSelectionId !== null;
    const nextTaskId = shouldReselect
      ? getNextTaskIdAfterRemove(
          getVisibleTasks(
            activeView,
            selectedListId ?? resolvedSourceListId,
            selectedLabelId,
            lists,
            tasksByList,
          ),
          removedSelectionId,
        )
      : null;

    if (removedSelectionId) {
      await detailsSaveControllerRef.current?.flushSave();
    }

    await moveTaskToListInDb(taskId, targetListId);

    setTasksByList((current) => {
      const sourceList = current[sourceListId] ?? [];
      const nextSource = sourceList.filter((item) => !movingIds.has(item.id));
      const movedTasks = sourceList
        .filter((item) => movingIds.has(item.id))
        .map((item) => ({
          ...item,
          ...(item.id === taskId && item.parentId ? { parentId: null } : {}),
        }));
      const nextTarget = [...movedTasks, ...(current[targetListId] ?? [])];

      return {
        ...current,
        [resolvedSourceListId]: nextSource,
        [targetListId]: nextTarget,
      };
    });

    if (shouldReselect) {
      await selectTask(nextTaskId);
    }
  }

  async function reorderTasks(
    listId: string,
    activeTaskIds: string[],
    section: "pinned" | "unpinned",
    parentUpdates: Array<{ taskId: string; parentId: string | null }> = [],
  ) {
    let mergedTaskIds: string[] | null = null;
    let previousSnapshot: ListTasksSnapshot | null = null;

    setTasksByList((current) => {
      const currentTasks = current[listId] ?? [];
      const expectedActiveCount =
        section === "pinned"
          ? currentTasks.filter((task) => !task.completed && task.pinned).length
          : currentTasks.filter((task) => !task.completed && !task.pinned)
              .length;

      if (activeTaskIds.length !== expectedActiveCount) {
        return current;
      }

      let mergedTasks =
        section === "pinned"
          ? mergeReorderedPinnedTasks(currentTasks, activeTaskIds)
          : mergeReorderedUnpinnedTasks(currentTasks, activeTaskIds);

      if (parentUpdates.length > 0) {
        const parentByTaskId = new Map(
          parentUpdates.map((update) => [update.taskId, update.parentId]),
        );
        mergedTasks = mergedTasks.map((task) =>
          parentByTaskId.has(task.id)
            ? { ...task, parentId: parentByTaskId.get(task.id)! }
            : task,
        );
      }

      mergedTaskIds = mergedTasks.map((task) => task.id);

      const previousIds = currentTasks.map((task) => task.id);
      const orderChanged = mergedTaskIds.join(",") !== previousIds.join(",");
      const parentChanged = parentUpdates.some((update) => {
        const task = currentTasks.find((item) => item.id === update.taskId);
        return task && (task.parentId ?? null) !== update.parentId;
      });

      if (!orderChanged && !parentChanged) {
        mergedTaskIds = null;
        return current;
      }

      previousSnapshot = {
        listId,
        tasks: cloneListTasks(currentTasks),
      };

      return {
        ...current,
        [listId]: mergedTasks,
      };
    });

    if (!mergedTaskIds || !previousSnapshot) return;

    reorderUndoStackRef.current = [
      ...reorderUndoStackRef.current,
      previousSnapshot,
    ];
    reorderRedoStackRef.current = [];

    await reorderTasksInDb(listId, mergedTaskIds, parentUpdates);
  }

  const closeListCalendar = useCallback(() => {
    setIsListCalendarOpen(false);
    setIsListCalendarPreview(false);
    setListCalendarShowingDetails(false);
    setCalendarExternalDropTarget(null);
    listCalendarReturnTaskIdRef.current = null;

    if (!selectedListId) return;

    setSelectedTaskId(
      getFirstVisibleTaskId(null, selectedListId, null, lists, tasksByList),
    );
  }, [lists, selectedListId, tasksByList]);

  const cancelListCalendarPreviewClose = useCallback(() => {
    if (listCalendarPreviewCloseTimerRef.current !== null) {
      window.clearTimeout(listCalendarPreviewCloseTimerRef.current);
      listCalendarPreviewCloseTimerRef.current = null;
    }
  }, []);

  const openListCalendarPreview = useCallback(() => {
    if (!selectedListId || isListCalendarOpen) return;

    cancelListCalendarPreviewClose();
    setIsListCalendarPreview(true);
  }, [cancelListCalendarPreviewClose, isListCalendarOpen, selectedListId]);

  const scheduleListCalendarPreviewClose = useCallback(() => {
    if (isListCalendarOpen) return;

    cancelListCalendarPreviewClose();
    listCalendarPreviewCloseTimerRef.current = window.setTimeout(() => {
      listCalendarPreviewCloseTimerRef.current = null;
      setIsListCalendarPreview(false);
    }, 150);
  }, [cancelListCalendarPreviewClose, isListCalendarOpen]);

  const toggleListCalendar = useCallback(() => {
    if (!selectedListId) return;

    cancelListCalendarPreviewClose();
    setIsListCalendarPreview(false);

    if (isListCalendarOpen) {
      if (listCalendarShowingDetails) {
        setListCalendarShowingDetails(false);
        return;
      }
      closeListCalendar();
      if (isNarrowDesktop && !hasResizedTaskList) {
        setTaskListWidth(
          clampTaskListWidth(TASK_LIST_PANEL_NARROW_DEFAULT_WIDTH),
        );
      }
      return;
    }

    setIsListCalendarOpen(true);
    setListCalendarShowingDetails(false);
    const listCalendarEntrySession = resolveCalendarSessionForEntry(
      resolveCalendarViewSession(readCalendarViewSession()),
    );
    setListCalendarPanelView(listCalendarEntrySession.activeView);
    setListCalendarView(listCalendarEntrySession.activeView);
    setListCalendarMultiDayCount(listCalendarEntrySession.multiDayCount);
    setListCalendarMultiWeekCount(listCalendarEntrySession.multiWeekCount);

    if (isNarrowDesktop && !hasResizedTaskList) {
      setTaskListWidth(
        clampTaskListWidth(TASK_LIST_PANEL_NARROW_DEFAULT_WIDTH),
      );
    }
  }, [
    cancelListCalendarPreviewClose,
    clampTaskListWidth,
    closeListCalendar,
    resolveCalendarSessionForEntry,
    hasResizedTaskList,
    isListCalendarOpen,
    isNarrowDesktop,
    listCalendarShowingDetails,
    selectedListId,
  ]);

  const handleTaskListSelect = useCallback(
    async (taskId: string) => {
      if (isListCalendarOpen) {
        listCalendarReturnTaskIdRef.current = null;
        setListCalendarShowingDetails(true);
        await selectTask(taskId);
        return;
      }
      await selectTask(taskId);
      setFocusTaskTitleRequest((current) => current + 1);
    },
    [isListCalendarOpen, selectTask],
  );

  const handleEditSubtaskFromDetails = useCallback(
    async (subtaskId: string) => {
      await selectTask(subtaskId);
    },
    [selectTask],
  );

  const handleListCalendarTaskSelect = useCallback(
    async (taskId: string) => {
      await selectTask(taskId);
    },
    [selectTask],
  );

  const expandCalendarTaskFromModal = useCallback(
    async (taskId: string) => {
      await detailsSaveControllerRef.current?.flushSave();

      const listId =
        findListIdForTask(taskId, tasksByList) ??
        calendarTasks.find((task) => task.id === taskId)?.listId ??
        (isListCalendarOpen || isListCalendarPreview ? selectedListId : null);

      const openingFromCalendar =
        activeView === "calendar" ||
        isListCalendarOpen ||
        isListCalendarPreview;

      if (openingFromCalendar && listId) {
        cancelListCalendarPreviewClose();
        setSidebarHoverPreview(null);
        setIsListCalendarPreview(false);
        setActiveView(null);
        setSelectedLabelId(null);
        setSelectedListId(listId);
        setIsListCalendarOpen(false);
        setListCalendarShowingDetails(false);
        listCalendarReturnTaskIdRef.current = null;

        if (activeView === "calendar" && isNarrowDesktop && !hasResizedTaskList) {
          setTaskListWidth(
            clampTaskListWidth(TASK_LIST_PANEL_NARROW_DEFAULT_WIDTH),
          );
        }

        await selectTask(taskId);
        return;
      }

      await selectTask(taskId);
    },
    [
      activeView,
      calendarTasks,
      cancelListCalendarPreviewClose,
      clampTaskListWidth,
      hasResizedTaskList,
      isListCalendarOpen,
      isListCalendarPreview,
      isNarrowDesktop,
      selectTask,
      selectedListId,
      tasksByList,
    ],
  );

  const handleKanbanModalExpandToTaskPanel = useCallback(
    async (taskId: string) => {
      await expandCalendarTaskFromModal(taskId);
      setKanbanModalTaskId(null);
    },
    [expandCalendarTaskFromModal],
  );

  useEffect(() => {
    const route = parseTodoPath(pathname, searchParams);
    if (
      route?.kind === "listCalendar" &&
      route.listId === selectedListId
    ) {
      return;
    }

    setIsListCalendarOpen(false);
    setIsListCalendarPreview(false);
    setListCalendarShowingDetails(false);
    listCalendarReturnTaskIdRef.current = null;
    setCalendarExternalDropTarget(null);
  }, [selectedListId, pathname]);

  useEffect(() => {
    setSidebarHoverPreview(null);
  }, [selectedListId, selectedLabelId, activeView]);

  useEffect(() => {
    if (isListCalendarOpen || isListCalendarPreview) return;
    if (activeView !== null || selectedLabelId !== null) return;
    if (!selectedListId || selectedTaskId) return;

    const firstTaskId = getFirstVisibleTaskId(
      null,
      selectedListId,
      null,
      lists,
      tasksByList,
    );
    if (firstTaskId) {
      setSelectedTaskId(firstTaskId);
    }
  }, [
    activeView,
    isListCalendarOpen,
    isListCalendarPreview,
    lists,
    selectedLabelId,
    selectedListId,
    selectedTaskId,
    tasksByList,
  ]);

  useEffect(() => {
    if (
      activeView !== "calendar" &&
      !isListCalendarOpen &&
      !isListCalendarPreview
    ) {
      return;
    }

    setSidebarHoverPreview(null);
  }, [activeView, isListCalendarOpen, isListCalendarPreview]);

  useEffect(() => {
    return () => {
      cancelSidebarHoverClear();
      cancelListCalendarPreviewClose();
      if (listSelectionHighlightTimerRef.current !== null) {
        window.clearTimeout(listSelectionHighlightTimerRef.current);
      }
    };
  }, [cancelListCalendarPreviewClose, cancelSidebarHoverClear]);

  useEffect(() => {
    if (!showKanbanListView) return;

    setSelectedTaskId(null);
    setIsListCalendarOpen(false);
    setIsListCalendarPreview(false);
    setListCalendarShowingDetails(false);
  }, [showKanbanListView]);

  const useFixedWidthTaskListPanel =
    !showKanbanListView &&
    (displayedListId !== null ||
      displayedLabelId !== null ||
      displayedActiveView === "today" ||
      displayedActiveView === "inbox" ||
      displayedActiveView === "all" ||
      displayedActiveView === "important");
  const showListCalendar = isListCalendarOpen || isListCalendarPreview;
  const showTaskDetails =
    selectedTaskId !== null &&
    (!showListCalendar || (isListCalendarOpen && listCalendarShowingDetails));
  const taskDetailsFullscreenLayout =
    taskDetailsFullscreen && !isCompactLayout && showTaskDetails;
  const showListCalendarPanel =
    showListCalendar &&
    !(isListCalendarOpen && listCalendarShowingDetails) &&
    !taskDetailsFullscreenLayout;
  /** List-calendar dock-over-task-list (chevron + 40px gap); all views, not only month */
  const listCalendarOverlapEnabled = showListCalendarPanel && !isCompactLayout;
  const showRightPanel =
    selectedTaskId !== null || showListCalendar || useFixedWidthTaskListPanel;
  const compactDetailView =
    isCompactLayout && (selectedTaskId !== null || showListCalendar);
  const compactShowTaskList = !isCompactLayout || !compactDetailView;

  const handleCompactBack = useCallback(() => {
    if (isListCalendarOpen && listCalendarShowingDetails) {
      setListCalendarShowingDetails(false);
      return;
    }
    if (isListCalendarOpen) {
      setIsListCalendarOpen(false);
      setListCalendarShowingDetails(false);
      return;
    }
    setSelectedTaskId(null);
  }, [isListCalendarOpen, listCalendarShowingDetails]);

  const handleEnterTaskDetailsFullscreen = useCallback(() => {
    setTaskDetailsFullscreen(true);
  }, []);

  const handleExitTaskDetailsFullscreen = useCallback(() => {
    setTaskDetailsFullscreen(false);
  }, []);

  useEffect(() => {
    if (!selectedTaskId || isCompactLayout) {
      setTaskDetailsFullscreen(false);
    }
  }, [isCompactLayout, selectedTaskId]);

  useEffect(() => {
    if (isCompactLayout || !showTaskDetails) return;

    const timer = window.setTimeout(() => {
      window.dispatchEvent(new Event("resize"));
    }, TASK_DETAILS_FULLSCREEN_TRANSITION_MS);

    return () => window.clearTimeout(timer);
  }, [isCompactLayout, showTaskDetails, taskDetailsFullscreen]);

  const taskDetailsPanelLayoutProps = {
    ...(!isCompactLayout
      ? {
          detailsFullscreen: taskDetailsFullscreenLayout,
          onEnterDetailsFullscreen: handleEnterTaskDetailsFullscreen,
          onExitDetailsFullscreen: handleExitTaskDetailsFullscreen,
        }
      : {}),
    calendarMarkCompleteIcon:
      activeView === "calendar" || isListCalendarOpen,
  };

  const selectedTaskSnapshot = useMemo(() => {
    if (!selectedTaskId) return null;

    for (const listTasks of Object.values(tasksByList)) {
      const task = listTasks.find((item) => item.id === selectedTaskId);
      if (!task) continue;

      return {
        name: task.name,
        completed: task.completed,
        dueDate: task.dueDate,
        dueTimeMinutes: task.dueTimeMinutes,
        dueDurationMinutes: task.dueDurationMinutes,
        dueTimeZone: task.dueTimeZone,
        recurrenceRule: task.recurrenceRule,
        isNote: task.isNote,
      };
    }

    return null;
  }, [selectedTaskId, tasksByList]);

  const selectedTaskListItem = useMemo(() => {
    if (!selectedTaskId) return null;

    for (const listTasks of Object.values(tasksByList)) {
      const task = listTasks.find((item) => item.id === selectedTaskId);
      if (task) return task;
    }

    return null;
  }, [selectedTaskId, tasksByList]);

  const noteDetailsMenu = useMemo(() => {
    if (!selectedTaskListItem?.isNote) return null;

    const noteTask = selectedTaskListItem;
    const sourceListId = findTaskListId(noteTask.id);

    return {
      task: noteTask,
      lists,
      currentListId: sourceListId,
      availableLabels: labels,
      hasMoveActions: lists.length > 1,
      onSelectTaskPriority: (priority: number) =>
        setTaskPriority(noteTask.id, priority),
      onClearTaskPriority: () => setTaskPriority(noteTask.id, null),
      onToggleTaskLabel: (labelId: string, assigned: boolean) =>
        toggleTaskLabel(noteTask.id, labelId, assigned),
      onCreateLabel: async (label: string, color: string) => {
        const trimmed = label.trim();
        if (!trimmed) return;

        const tag = await createLabelInDb(trimmed, color);
        setLabels((current) => {
          if (current.some((item) => item.id === tag.id)) {
            return current;
          }

          return [...current, tag].sort((a, b) =>
            a.label.localeCompare(b.label, undefined, { sensitivity: "base" }),
          );
        });
        await toggleTaskLabel(noteTask.id, tag.id, true);
        refreshLabels();
      },
      onMoveTaskToList: (targetListId: string) => {
        if (!sourceListId) return;
        void moveTaskToList(noteTask.id, sourceListId, targetListId);
      },
      onDuplicateTask: () => void duplicateTaskById(noteTask.id),
      onDeleteTask: () => void deleteTaskById(noteTask.id),
    };
  }, [
    deleteTaskById,
    duplicateTaskById,
    labels,
    lists,
    moveTaskToList,
    refreshLabels,
    selectedTaskListItem,
    setTaskPriority,
    toggleTaskLabel,
  ]);

  const selectedTaskSubtasksContext = useMemo(() => {
    if (!selectedTaskId) {
      return { subtasks: [], canManageSubtasks: false };
    }

    for (const listTasks of Object.values(tasksByList)) {
      const task = listTasks.find((item) => item.id === selectedTaskId);
      if (!task) continue;

      return {
        subtasks: listTasks
          .filter((item) => item.parentId === selectedTaskId)
          .map((item) => ({
            id: item.id,
            name: item.name,
            completed: item.completed,
          })),
        canManageSubtasks:
          subtasksEnabled && !task.parentId && !task.isNote,
      };
    }

    return { subtasks: [], canManageSubtasks: false };
  }, [selectedTaskId, tasksByList, subtasksEnabled]);

  const handleAddSubtaskFromDetails = useCallback(
    async (parentTaskId: string) => {
      const subtask = await addSubtask(parentTaskId);
      if (!subtask) return null;

      return {
        id: subtask.id,
        name: subtask.name,
        completed: subtask.completed,
      };
    },
    [addSubtask],
  );

  const getAppNavigationSnapshot = useCallback((): AppNavigationSnapshot => {
    const mainCalendar = calendarAppNavigationPanelState;
    const listCalendar = listCalendarAppNavigationPanelState;

    return {
      activeView,
      selectedListId,
      selectedTaskId,
      selectedLabelId,
      isListCalendarOpen,
      isListCalendarPreview,
      listCalendarShowingDetails,
      listCalendarView:
        isListCalendarOpen || isListCalendarPreview
          ? (listCalendar?.viewTab ?? listCalendarView)
          : listCalendarView,
      listCalendarMultiDayCount:
        isListCalendarOpen || isListCalendarPreview
          ? (listCalendar?.multiDayCount ?? listCalendarMultiDayCount)
          : listCalendarMultiDayCount,
      listCalendarMultiWeekCount:
        isListCalendarOpen || isListCalendarPreview
          ? (listCalendar?.multiWeekCount ?? listCalendarMultiWeekCount)
          : listCalendarMultiWeekCount,
      calendarView:
        activeView === "calendar"
          ? (mainCalendar?.viewTab ?? calendarView)
          : calendarView,
      calendarMultiDayCount:
        activeView === "calendar"
          ? (mainCalendar?.multiDayCount ?? calendarMultiDayCount)
          : calendarMultiDayCount,
      calendarMultiWeekCount:
        activeView === "calendar"
          ? (mainCalendar?.multiWeekCount ?? calendarMultiWeekCount)
          : calendarMultiWeekCount,
      kanbanModalTaskId,
      taskDetailsFullscreen,
      calendarDateNavigation:
        activeView === "calendar"
          ? (mainCalendar?.dateNavigation ?? null)
          : null,
      listCalendarDateNavigation:
        isListCalendarOpen || isListCalendarPreview
          ? (listCalendar?.dateNavigation ?? null)
          : null,
      settingsModalOpen,
      settingsModalSection,
    };
  }, [
    activeView,
    calendarAppNavigationPanelState,
    calendarMultiDayCount,
    calendarMultiWeekCount,
    calendarView,
    isListCalendarOpen,
    isListCalendarPreview,
    kanbanModalTaskId,
    listCalendarAppNavigationPanelState,
    listCalendarMultiDayCount,
    listCalendarMultiWeekCount,
    listCalendarShowingDetails,
    listCalendarView,
    selectedLabelId,
    selectedListId,
    selectedTaskId,
    taskDetailsFullscreen,
    settingsModalOpen,
    settingsModalSection,
  ]);

  const applyAppNavigationSnapshot = useCallback(
    (snapshot: AppNavigationSnapshot) => {
      isApplyingAppNavigationRef.current = true;

      setIsCalendarShortcutModalOpen(false);
      setSidebarHoverPreview(null);

      setSettingsModalOpen(snapshot.settingsModalOpen);
      setSettingsModalSection(snapshot.settingsModalSection);
      if (snapshot.settingsModalOpen) {
        setSettingsModalNonce((nonce) => nonce + 1);
      }

      setActiveView(snapshot.activeView);
      setSelectedListId(snapshot.selectedListId);
      setSelectedLabelId(snapshot.selectedLabelId);
      setSelectedTaskId(snapshot.selectedTaskId);
      setIsListCalendarOpen(snapshot.isListCalendarOpen);
      setIsListCalendarPreview(snapshot.isListCalendarPreview);
      setListCalendarShowingDetails(snapshot.listCalendarShowingDetails);
      setListCalendarView(snapshot.listCalendarView);
      setListCalendarMultiDayCount(snapshot.listCalendarMultiDayCount);
      setListCalendarMultiWeekCount(snapshot.listCalendarMultiWeekCount);
      setCalendarView(snapshot.calendarView);
      setCalendarMultiDayCount(snapshot.calendarMultiDayCount);
      setCalendarMultiWeekCount(snapshot.calendarMultiWeekCount);
      setCalendarPanelView(snapshot.calendarView);
      setListCalendarPanelView(snapshot.listCalendarView);
      setKanbanModalTaskId(snapshot.kanbanModalTaskId);
      setTaskDetailsFullscreen(snapshot.taskDetailsFullscreen);

      if (snapshot.activeView === "calendar") {
        setCalendarAppNavigationPanelState({
          viewTab: snapshot.calendarView,
          multiDayCount: snapshot.calendarMultiDayCount,
          multiWeekCount: snapshot.calendarMultiWeekCount,
          dateNavigation: snapshot.calendarDateNavigation,
        });
      }

      if (snapshot.isListCalendarOpen || snapshot.isListCalendarPreview) {
        setListCalendarAppNavigationPanelState({
          viewTab: snapshot.listCalendarView,
          multiDayCount: snapshot.listCalendarMultiDayCount,
          multiWeekCount: snapshot.listCalendarMultiWeekCount,
          dateNavigation: snapshot.listCalendarDateNavigation,
        });
      }

      if (snapshot.calendarDateNavigation) {
        setCalendarAppNavigationDateRestoreSnapshot(
          snapshot.calendarDateNavigation,
        );
        setCalendarAppNavigationDateRestoreRequestId((requestId) => requestId + 1);
      }

      if (snapshot.listCalendarDateNavigation) {
        setListCalendarAppNavigationDateRestoreSnapshot(
          snapshot.listCalendarDateNavigation,
        );
        setListCalendarAppNavigationDateRestoreRequestId(
          (requestId) => requestId + 1,
        );
      }

      const route = getRouteFromAppState({
        activeView: snapshot.activeView,
        selectedListId: snapshot.selectedListId,
        selectedTaskId: snapshot.selectedTaskId,
        selectedLabelId: snapshot.selectedLabelId,
        isListCalendarOpen: snapshot.isListCalendarOpen,
        listCalendarView: snapshot.listCalendarView,
        listCalendarMultiDayCount: snapshot.listCalendarMultiDayCount,
        listCalendarMultiWeekCount: snapshot.listCalendarMultiWeekCount,
        calendarView: snapshot.calendarView,
        calendarMultiDayCount: snapshot.calendarMultiDayCount,
        calendarMultiWeekCount: snapshot.calendarMultiWeekCount,
      });
      const path = buildTodoPath(route);
      pendingPathRef.current = path;
      currentRouteRef.current = route;
      window.history.replaceState(null, "", path);
    },
    [],
  );

  const isCalendarShortcutModalOpenRef = useRef(isCalendarShortcutModalOpen);
  isCalendarShortcutModalOpenRef.current = isCalendarShortcutModalOpen;

  const appNavigation = useAppNavigationHistory({
    getCurrentSnapshot: getAppNavigationSnapshot,
    applySnapshot: applyAppNavigationSnapshot,
    isApplyingRef: isApplyingAppNavigationRef,
    shouldSkipRecording: () => isCalendarShortcutModalOpenRef.current,
  });

  const clearCalendarSelectedTask = useCallback(() => {
    return selectTask(null);
  }, [selectTask]);

  const calendarPanelSharedProps = {
    tasks: calendarTasks,
    searchTasks,
    lists,
    completingTaskIds,
    completingWithoutBackgroundTaskIds,
    checkAnimatingTaskIds,
    selectedTaskId,
    onToggleTask: toggleTask,
    onSelectTask: selectTask,
    onClearSelectedTask: clearCalendarSelectedTask,
    onRenameTask: renameTask,
  onSetTaskDueDate: setTaskDueDate,
  onSetTaskDueTime: setTaskDueTime,
  onSetTaskDueDateAndTime: setTaskDueDateAndTime,
  onSetTaskPriority: setTaskPriority,
    onSetTaskCalendarColor: setTaskCalendarColor,
    onToggleTaskLabel: toggleTaskLabel,
    onLabelsChanged: refreshLabels,
    onMoveTaskToList: moveTaskToList,
    onDetailsSaved: handleDetailsSaved,
    onTaskHasDetailsKnown: handleTaskHasDetailsKnown,
    onTaskRenamed: handleTaskRenamed,
    onDueDateUpdated: handleDueDateUpdated,
    onRecurrenceUpdated: handleRecurrenceUpdated,
    onSaveTaskRecurrence: setTaskRecurrence,
    onStartCalendarTask: startCalendarTask,
    labels,
    onDeleteTask: deleteTaskFromCalendarView,
    onDeleteRecurringOccurrence: deleteRecurringOccurrence,
    onCompleteRecurringOccurrence: completeRecurringOccurrence,
    onApplyRecurringScheduleChangeThisOnly: applyRecurringScheduleChangeThisOnly,
    onApplyRecurringScheduleChangeFollowing: applyRecurringScheduleChangeFollowing,
    defaultListId: inboxListId,
    onExpandCalendarTaskToPanel: expandCalendarTaskFromModal,
  } as const;

  const kanbanTaskModal = kanbanModalTaskId ? (
    <CalendarTaskModal
      taskId={kanbanModalTaskId}
      taskSnapshot={kanbanModalTaskSnapshot}
      onClose={() => setKanbanModalTaskId(null)}
      onExpandToTaskPanel={handleKanbanModalExpandToTaskPanel}
      onDetailsSaved={handleDetailsSaved}
      onTaskHasDetailsKnown={handleTaskHasDetailsKnown}
      onTaskRenamed={handleTaskRenamed}
      onDueDateUpdated={handleDueDateUpdated}
      onRecurrenceUpdated={handleRecurrenceUpdated}
      onSaveTaskRecurrence={setTaskRecurrence}
      onToggleTask={toggleTask}
    />
  ) : null;

  return (
    <>
      <div className="flex h-dvh overflow-hidden">
        {isCompactLayout ? (
        <Sidebar
          lists={lists}
          labels={labels}
          taskCountByListId={taskCountByListId}
          taskCountByLabelId={taskCountByLabelId}
          navTaskCounts={navTaskCounts}
          completedTasks={completedTasks}
          searchTasks={searchTasks}
          completingTaskIds={completingTaskIds}
          checkAnimatingTaskIds={checkAnimatingTaskIds}
          calendarTasks={calendarTasks}
          selectedListId={selectedListId}
          suppressListSelectionHighlightId={suppressListSelectionHighlightId}
          selectedLabelId={selectedLabelId}
          isTodaySelected={activeView === "today"}
          isUpcomingSelected={activeView === "upcoming"}
          isInboxSelected={activeView === "inbox"}
          // isNext7DaysSelected={activeView === "next7days"}
          isAllSelected={activeView === "all"}
          isImportantSelected={activeView === "important"}
          isCalendarSelected={activeView === "calendar"}
          selectedTaskId={selectedTaskId}
          onSelectList={selectList}
          onSelectLabel={selectLabel}
          onSelectToday={selectToday}
          onSelectUpcoming={selectUpcoming}
          onSelectInbox={selectInbox}
          // onSelectNext7Days={selectNext7Days}
          onSelectAll={selectAll}
          onSelectImportant={selectImportant}
          onSelectCalendar={selectCalendar}
          onSelectCompletedTask={selectCompletedTask}
          onSelectSearchTask={selectSearchTask}
          onToggleTask={toggleTask}
          onArchiveTask={deleteTaskById}
          folders={folders}
          onAddList={addList}
          onAddFolder={addFolder}
          onAddLabel={addLabel}
          onRenameList={renameList}
          onUpdateList={updateList}
          onRenameFolder={renameFolder}
          onRemoveList={removeList}
          onRemoveFolder={removeFolder}
          onMoveListToFolder={moveListToFolder}
          onRenameLabel={renameLabel}
          onRemoveLabel={removeLabel}
          onUpdateLabelColor={updateLabelColor}
          onReorderLists={reorderLists}
          onReorderLabels={reorderLabels}
          onArchivedTasksRestored={restoreArchivedTasks}
          onPurgeEmptyTasks={removeTasksFromAllLists}
          onPermanentDeleteTaskFromStorage={permanentlyDeleteTaskFromStorage}
          onUncompleteTaskFromStorage={uncompleteTaskFromStorage}
          onSidebarHoverStart={handleSidebarHoverStart}
          onSidebarHoverEnd={handleSidebarHoverEnd}
          sidebarHoverPreview={sidebarHoverPreview}
          compactDrawer={isCompactLayout}
          drawerOpen={sidebarDrawerOpen}
          onDrawerClose={() => setSidebarDrawerOpen(false)}
          taskDropHighlightListId={sidebarListDropTarget?.listId ?? null}
          canNavigateBack={appNavigation.canGoBack}
          canNavigateForward={appNavigation.canGoForward}
          onNavigateBack={appNavigation.goBack}
          onNavigateForward={appNavigation.goForward}
          settingsModalOpen={settingsModalOpen}
          settingsModalSection={settingsModalSection}
          settingsModalNonce={settingsModalNonce}
          onSettingsModalOpenChange={setSettingsModalOpen}
          onRequestOpenSettingsModal={handleRequestOpenSettingsModal}
        />
        ) : (
          <div
            className={`shrink-0 overflow-hidden ${TASK_DETAILS_FULLSCREEN_WIDTH_TRANSITION_CLASS}${
              taskDetailsFullscreenLayout ? " pointer-events-none" : ""
            }`}
            style={{
              width: taskDetailsFullscreenLayout
                ? 0
                : TASK_DETAILS_FULLSCREEN_SIDEBAR_WIDTH_PX,
            }}
            aria-hidden={taskDetailsFullscreenLayout || undefined}
          >
            <Sidebar
              lists={lists}
              labels={labels}
              taskCountByListId={taskCountByListId}
              taskCountByLabelId={taskCountByLabelId}
              navTaskCounts={navTaskCounts}
              completedTasks={completedTasks}
              searchTasks={searchTasks}
              completingTaskIds={completingTaskIds}
              checkAnimatingTaskIds={checkAnimatingTaskIds}
              calendarTasks={calendarTasks}
              selectedListId={selectedListId}
              suppressListSelectionHighlightId={suppressListSelectionHighlightId}
              selectedLabelId={selectedLabelId}
              isTodaySelected={activeView === "today"}
              isUpcomingSelected={activeView === "upcoming"}
              isInboxSelected={activeView === "inbox"}
              isAllSelected={activeView === "all"}
              isImportantSelected={activeView === "important"}
              isCalendarSelected={activeView === "calendar"}
              selectedTaskId={selectedTaskId}
              onSelectList={selectList}
              onSelectLabel={selectLabel}
              onSelectToday={selectToday}
              onSelectUpcoming={selectUpcoming}
              onSelectInbox={selectInbox}
              onSelectAll={selectAll}
              onSelectImportant={selectImportant}
              onSelectCalendar={selectCalendar}
              onSelectCompletedTask={selectCompletedTask}
              onSelectSearchTask={selectSearchTask}
              onToggleTask={toggleTask}
              onArchiveTask={deleteTaskById}
              folders={folders}
              onAddList={addList}
              onAddFolder={addFolder}
              onAddLabel={addLabel}
              onRenameList={renameList}
              onUpdateList={updateList}
              onRenameFolder={renameFolder}
              onRemoveList={removeList}
              onRemoveFolder={removeFolder}
              onMoveListToFolder={moveListToFolder}
              onRenameLabel={renameLabel}
              onRemoveLabel={removeLabel}
              onUpdateLabelColor={updateLabelColor}
              onReorderLists={reorderLists}
              onReorderLabels={reorderLabels}
              onArchivedTasksRestored={restoreArchivedTasks}
              onPurgeEmptyTasks={removeTasksFromAllLists}
              onPermanentDeleteTaskFromStorage={permanentlyDeleteTaskFromStorage}
              onUncompleteTaskFromStorage={uncompleteTaskFromStorage}
              onSidebarHoverStart={handleSidebarHoverStart}
              onSidebarHoverEnd={handleSidebarHoverEnd}
              sidebarHoverPreview={sidebarHoverPreview}
              compactDrawer={false}
              drawerOpen={sidebarDrawerOpen}
              onDrawerClose={() => setSidebarDrawerOpen(false)}
              taskDropHighlightListId={sidebarListDropTarget?.listId ?? null}
              canNavigateBack={appNavigation.canGoBack}
              canNavigateForward={appNavigation.canGoForward}
              onNavigateBack={appNavigation.goBack}
              onNavigateForward={appNavigation.goForward}
              settingsModalOpen={settingsModalOpen}
              settingsModalSection={settingsModalSection}
              settingsModalNonce={settingsModalNonce}
              onSettingsModalOpenChange={setSettingsModalOpen}
              onRequestOpenSettingsModal={handleRequestOpenSettingsModal}
            />
          </div>
        )}
        {showingCalendarMonth ? (
          <div
            className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
            onMouseEnter={commitSidebarHoverSelection}
          >
            {isCompactLayout ? (
              <div className="flex shrink-0 items-center border-b border-zinc-200 px-3 py-2 dark:border-zinc-800 lg:hidden">
                <button
                  type="button"
                  aria-label="Open menu"
                  className="flex size-9 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  onClick={() => setSidebarDrawerOpen(true)}
                >
                  <LuMenu className="size-5" aria-hidden="true" />
                </button>
                <span className="ml-2 text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                  Calendar
                </span>
              </div>
            ) : null}
            <CalendarPanel
              {...calendarPanelSharedProps}
              view={calendarPanelView}
              onViewChange={handleCalendarViewChange}
              multiDayCount={calendarMultiDayCount}
              multiWeekCount={calendarMultiWeekCount}
              onMultiDayCountChange={handleCalendarMultiDayCountChange}
              onMultiWeekCountChange={handleCalendarMultiWeekCountChange}
              persistViewSession={false}
              onAppNavigationCalendarStateChange={
                handleCalendarAppNavigationStateChange
              }
              appNavigationDateRestoreSnapshot={
                calendarAppNavigationDateRestoreSnapshot
              }
              appNavigationDateRestoreRequestId={
                calendarAppNavigationDateRestoreRequestId
              }
            />
          </div>
        ) : showingUpcoming ? (
          <CalendarTaskModalActionsProvider value={kanbanModalActions}>
            <div
              className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
              onMouseEnter={commitSidebarHoverSelection}
            >
              <UpcomingPanel
                lists={lists}
                tasks={upcomingTasks}
                completingTaskIds={completingTaskIds}
                completingWithoutBackgroundTaskIds={
                  completingWithoutBackgroundTaskIds
                }
                checkAnimatingTaskIds={checkAnimatingTaskIds}
                onToggleTask={toggleTask}
                onOpenTask={setKanbanModalTaskId}
                onSetTaskDueDate={setTaskDueDate}
                onSetTaskDueTime={setTaskDueTime}
                onSetTaskRecurrence={setTaskRecurrence}
                onSetTaskPriority={setTaskPriority}
                onToggleTaskLabel={toggleTaskLabel}
                onLabelsChanged={refreshLabels}
                onDuplicateTask={duplicateTaskById}
                onDeleteTask={async (taskId) => {
                  await deleteTaskById(taskId);
                  setKanbanModalTaskId((current) =>
                    current === taskId ? null : current,
                  );
                }}
                onAddTask={addUpcomingTask}
                onMoveTaskToDate={moveUpcomingTaskToDate}
                showSidebarMenu={isCompactLayout}
                onOpenSidebar={() => setSidebarDrawerOpen(true)}
              />
            </div>
            {kanbanTaskModal}
          </CalendarTaskModalActionsProvider>
        ) : showKanbanListView && selectedList ? (
          <CalendarTaskModalActionsProvider value={kanbanModalActions}>
            <div
              className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
              onMouseEnter={commitSidebarHoverSelection}
            >
              <ListKanbanPanel
                list={selectedList}
                lists={lists}
                columns={kanbanColumnsByList[selectedList.id] ?? []}
                tasks={tasksByList[selectedList.id] ?? []}
                completingTaskIds={completingTaskIds}
                completingWithoutBackgroundTaskIds={
                  completingWithoutBackgroundTaskIds
                }
                checkAnimatingTaskIds={checkAnimatingTaskIds}
                onToggleTask={toggleTask}
                onOpenTask={(taskId) => {
                  selectTask(taskId);
                  setKanbanModalTaskId(taskId);
                }}
                onSetTaskDueDate={setTaskDueDate}
                onSetTaskDueTime={setTaskDueTime}
                onSetTaskRecurrence={setTaskRecurrence}
                onSetTaskPriority={setTaskPriority}
                onToggleTaskLabel={toggleTaskLabel}
                onLabelsChanged={refreshLabels}
                onDuplicateTask={duplicateKanbanTaskById}
                onDeleteTask={async (taskId) => {
                  await deleteTaskById(taskId);
                  setKanbanModalTaskId((current) =>
                    current === taskId ? null : current,
                  );
                }}
                onAddColumn={addKanbanColumn}
                onAddTask={addKanbanTask}
                onMoveTask={moveKanbanTask}
                onRemoveColumn={removeKanbanColumn}
                onRenameColumn={renameKanbanColumnById}
                showSidebarMenu={isCompactLayout}
                onOpenSidebar={() => setSidebarDrawerOpen(true)}
              />
            </div>
            {kanbanTaskModal}
          </CalendarTaskModalActionsProvider>
        ) : showRightPanel ? (
          <div
            ref={splitContainerRef}
            className={`flex min-h-0 min-w-0 flex-1 ${
              isListCalendarOverlapLayout ? "overflow-visible" : "overflow-hidden"
            }`}
          >
            {compactShowTaskList ? (
              <div
                className={`relative flex min-h-0 shrink-0 overflow-hidden${
                  taskDetailsFullscreenLayout ? " z-0" : ""
                }${
                  !isCompactLayout
                    ? ` ${TASK_DETAILS_FULLSCREEN_WIDTH_TRANSITION_CLASS}`
                    : ""
                }`}
                style={
                  isCompactLayout
                    ? undefined
                    : {
                        width: taskDetailsFullscreenLayout
                          ? TASK_DETAILS_FULLSCREEN_STRIP_WIDTH_PX
                          : taskListWidth,
                      }
                }
              >
                <div
                  ref={taskListPanelRef}
                  inert={taskDetailsFullscreenLayout}
                  aria-hidden={taskDetailsFullscreenLayout || undefined}
                  className={`flex min-h-0 shrink-0 rounded-l-xl! self-stretch ${
                    isListCalendarOverlapLayout ? "relative z-0" : ""
                  }${taskDetailsFullscreenLayout ? " pointer-events-none" : ""}`}
                  onMouseEnter={commitSidebarHoverSelection}
                >
                <TaskListPanel
                  recentEditsView={displayedActiveView === "all"}
                  showSortButton={displayedActiveView !== "all"}
                  title={taskListTitle}
                  titleIconKind={taskListTitleIconKind}
                  viewResetKey={taskListViewResetKey}
                  tasks={taskListItems}
                  overdueTasks={todayOverdueTaskItems}
                  completedTasks={listCompletedTasks}
                  lists={lists}
                  moveTargetLists={taskMoveTargetLists}
                  getTaskSourceListId={(taskId, fallbackListId) =>
                    resolveTaskSourceListId(taskId, tasksByList, fallbackListId)
                  }
                  completingTaskIds={completingTaskIds}
                  completingWithoutBackgroundTaskIds={
                    completingWithoutBackgroundTaskIds
                  }
                  checkAnimatingTaskIds={checkAnimatingTaskIds}
                  selectedTaskId={selectedTaskId}
                  scrollSelectedTaskIntoViewRequest={
                    scrollSelectedTaskIntoViewRequest
                  }
                  panelWidth={isCompactLayout ? undefined : taskListWidth}
                  defaultPanelWidth={taskListDefaultWidth}
                  panelMaxWidth={
                    isCompactLayout
                      ? undefined
                      : hasResizedTaskList
                        ? undefined
                        : TASK_LIST_PANEL_AUTO_EXPAND_MAX_WIDTH
                  }
                  autoExpandMaxWidth={TASK_LIST_PANEL_AUTO_EXPAND_MAX_WIDTH}
                  onAutoExpandWidth={handleTaskListAutoExpandWidth}
                  expanded={isCompactLayout}
                  showAddTask={
                    displayedListId !== null ||
                    displayedLabelId !== null ||
                    displayedActiveView === "inbox" ||
                    ((displayedActiveView === "today" ||
                      displayedActiveView === "important") &&
                      lists.length > 0)
                  }
                  isLabelFilter={displayedLabelId !== null}
                  preselectedLabelId={displayedLabelId}
                  preselectedLabelName={displayedLabel?.label ?? null}
                  listId={taskListPanelListId}
                  defaultCreateAsNote={Boolean(selectedList?.defaultCreateAsNote)}
                  onAddTask={addTask}
                  onToggleTask={toggleTask}
                  onSelectTask={handleTaskListSelect}
                  onSelectTaskQuiet={selectTask}
                  onSelectTaskImmediate={selectTaskImmediate}
                  onListTitleEditStart={handleListTitleEditStart}
                  onListTitleEditEnd={handleListTitleEditEnd}
                  onRenameTask={renameTask}
                  onTaskNameChange={handleTaskRenamed}
                  onReorderTasks={reorderTasks}
                  onSetTaskDueDate={setTaskDueDate}
                  onRescheduleTaskToToday={(taskId) =>
                    void moveUpcomingTaskToDate(taskId, getTodayDateKey())
                  }
                  onSetTaskDueTime={setTaskDueTime}
                  onSetTaskRecurrence={setTaskRecurrence}
                  onSetTaskPriority={setTaskPriority}
                  onSetTaskPinned={setTaskPinned}
                  onSetTaskImportant={
                    importantEnabled ? setTaskImportant : undefined
                  }
                  onConvertTaskToNote={toggleTaskNoteType}
                  onAddSubtask={subtasksEnabled ? addSubtask : undefined}
                  onDuplicateTask={duplicateTaskById}
                  onDeleteTask={deleteTaskById}
                  onPermanentDeleteTask={permanentlyDeleteTaskFromStorage}
                  onToggleTaskLabel={toggleTaskLabel}
                  onLabelsChanged={refreshLabels}
                  onMoveTaskToList={moveTaskToList}
                  showListCalendarButton={displayedListId !== null}
                  isListCalendarOpen={isListCalendarOpen}
                  isListCalendarPreview={isListCalendarPreview}
                  listCalendarShowingDetails={listCalendarShowingDetails}
                  listCalendarButtonRef={listCalendarButtonRef}
                  onListCalendarClick={toggleListCalendar}
                  onListCalendarHoverStart={openListCalendarPreview}
                  onListCalendarHoverEnd={scheduleListCalendarPreviewClose}
                  enableCalendarDragDrop={isListCalendarOpen}
                  onCalendarDropTargetChange={handleCalendarDropTargetChange}
                  onSidebarListDropTargetChange={handleSidebarListDropTargetChange}
                  showSidebarMenu={isCompactLayout}
                  onOpenSidebar={() => setSidebarDrawerOpen(true)}
                  subtasksEnabled={subtasksEnabled}
                />
                </div>
                {!isCompactLayout && !taskDetailsFullscreenLayout ? (
                  <PanelResizeHandle onPointerDown={handleTaskListResizeStart} />
                ) : null}
                {taskDetailsFullscreenLayout ? (
                  <button
                    type="button"
                    aria-label="Exit full width task details"
                    title="Click or press Esc to return to the 3-panel layout"
                    tabIndex={-1}
                    className="absolute inset-0 z-10 cursor-pointer border-0 bg-transparent p-0"
                    onClick={handleExitTaskDetailsFullscreen}
                  />
                ) : null}
              </div>
            ) : null}
            {!isCompactLayout || compactDetailView ? (
            <div
              className={`flex min-h-0 flex-1 flex-col ${
                isListCalendarOverlapLayout ? "overflow-visible" : "overflow-hidden"
              } ${
                isCompactLayout || taskDetailsFullscreenLayout
                  ? "min-w-0"
                  : "min-w-[344px]"
              }${
                taskDetailsFullscreenLayout
                  ? " relative z-30 overflow-hidden rounded-l-[12px]"
                  : ""
              } ${TASK_DETAILS_FULLSCREEN_MARGIN_TRANSITION_CLASS}`}
              style={{
                marginLeft: taskDetailsFullscreenLayout
                  ? -TASK_DETAILS_FULLSCREEN_DETAILS_OVERLAP_PX
                  : 0,
                // Edge shadow follows the 12px rounded left corners.
                boxShadow: taskDetailsFullscreenLayout
                  ? "-6px 0 13px -4px rgba(0, 0, 0, 0.22)"
                  : undefined,
              }}
            >
              {showListCalendarPanel ? (
                <ListCalendarOverlapShell
                  enabled={listCalendarOverlapEnabled}
                  taskListPanelRef={taskListPanelRef}
                  onOverlapLayoutChange={setIsListCalendarOverlapLayout}
                >
                  <CalendarViewsPanel
                    tasks={taskListItems}
                    searchTasks={searchTasks}
                    lists={lists}
                    completingTaskIds={completingTaskIds}
                    completingWithoutBackgroundTaskIds={
                      completingWithoutBackgroundTaskIds
                    }
                    checkAnimatingTaskIds={checkAnimatingTaskIds}
                    selectedTaskId={selectedTaskId}
                    onSelectTask={handleListCalendarTaskSelect}
                    onClearSelectedTask={clearCalendarSelectedTask}
                    onToggleTask={toggleTask}
                    onSetTaskDueDate={setTaskDueDate}
                    onSetTaskDueTime={setTaskDueTime}
                    onSetTaskDueDateAndTime={setTaskDueDateAndTime}
                    onSetTaskCalendarColor={setTaskCalendarColor}
                    onSetTaskPriority={setTaskPriority}
                    onToggleTaskLabel={toggleTaskLabel}
                    onLabelsChanged={refreshLabels}
                    onMoveTaskToList={moveTaskToList}
                    labels={labels}
                    onDeleteTask={deleteTaskById}
                    onDetailsSaved={handleDetailsSaved}
                    onTaskHasDetailsKnown={handleTaskHasDetailsKnown}
                    onTaskRenamed={handleTaskRenamed}
                    onDueDateUpdated={handleDueDateUpdated}
                    onRecurrenceUpdated={handleRecurrenceUpdated}
                    onSaveTaskRecurrence={setTaskRecurrence}
                    onStartCalendarTask={startCalendarTask}
                    defaultListId={displayedListId}
                    view={listCalendarPanelView}
                    onViewChange={handleListCalendarViewChange}
                    multiDayCount={listCalendarMultiDayCount}
                    multiWeekCount={listCalendarMultiWeekCount}
                    onMultiDayCountChange={handleListCalendarMultiDayCountChange}
                    onMultiWeekCountChange={
                      handleListCalendarMultiWeekCountChange
                    }
                    persistViewSession={false}
                    fullWidth
                    externalDropTargetDateKey={
                      calendarExternalDropTarget?.dateKey ?? null
                    }
                    externalDropTargetTimeMinutes={
                      calendarExternalDropTarget?.dueTimeMinutes ?? null
                    }
                    externalDraggingTaskId={
                      calendarExternalDropTarget?.taskId ?? null
                    }
                    externalDraggingTaskName={
                      calendarExternalDropTarget?.taskName ?? null
                    }
                    onExpandCalendarTaskToPanel={expandCalendarTaskFromModal}
                    onApplyRecurringScheduleChangeThisOnly={
                      applyRecurringScheduleChangeThisOnly
                    }
                    onApplyRecurringScheduleChangeFollowing={
                      applyRecurringScheduleChangeFollowing
                    }
                    onAppNavigationCalendarStateChange={
                      handleListCalendarAppNavigationStateChange
                    }
                    appNavigationDateRestoreSnapshot={
                      listCalendarAppNavigationDateRestoreSnapshot
                    }
                    appNavigationDateRestoreRequestId={
                      listCalendarAppNavigationDateRestoreRequestId
                    }
                  />
                </ListCalendarOverlapShell>
              ) : null}
              {showTaskDetails && (
                <div
                  className={`flex min-h-0 flex-1 flex-col overflow-hidden${
                    taskDetailsFullscreenLayout
                      ? " min-w-0 w-full rounded-l-[12px]"
                      : ""
                  }`}
                >
                  <TaskDetailsPanel
                    taskId={selectedTaskId}
                    taskSnapshot={selectedTaskSnapshot}
                    focusNoteAtEndRequest={focusNoteAtEndRequest}
                    focusTaskTitleRequest={focusTaskTitleRequest}
                    suppressDetailsTitleFocusRef={suppressDetailsTitleFocusRef}
                    registerSaveController={registerDetailsSaveController}
                    onDetailsSaved={handleDetailsSaved}
                    onTaskHasDetailsKnown={handleTaskHasDetailsKnown}
                    onTaskRenamed={handleTaskRenamed}
                    onDueDateUpdated={handleDueDateUpdated}
                    onToggleTask={toggleTask}
                    onRecurrenceUpdated={handleRecurrenceUpdated}
                    onSaveTaskRecurrence={setTaskRecurrence}
                    subtasks={selectedTaskSubtasksContext.subtasks}
                    canManageSubtasks={selectedTaskSubtasksContext.canManageSubtasks}
                    onAddSubtask={handleAddSubtaskFromDetails}
                    onRenameSubtask={renameTask}
                    onDeleteSubtask={deleteTaskById}
                    onEditSubtask={handleEditSubtaskFromDetails}
                    onBack={isCompactLayout ? handleCompactBack : undefined}
                    noteMenu={noteDetailsMenu}
                    {...taskDetailsPanelLayoutProps}
                  />
                </div>
              )}
            </div>
            ) : null}
          </div>
        ) : (
          <div
            className={`flex min-h-0 min-w-0 flex-1 ${
              isListCalendarOverlapLayout ? "overflow-visible" : "overflow-hidden"
            }`}
          >
            {!taskDetailsFullscreenLayout ? (
            <div
              ref={taskListPanelRef}
              className={`flex min-h-0 shrink-0 self-stretch ${
                isListCalendarOverlapLayout ? "relative z-0" : ""
              }`}
              onMouseEnter={commitSidebarHoverSelection}
            >
              <TaskListPanel
                recentEditsView={displayedActiveView === "all"}
                showSortButton={displayedActiveView !== "all"}
                title={taskListTitle}
                titleIconKind={taskListTitleIconKind}
                viewResetKey={taskListViewResetKey}
                tasks={taskListItems}
                overdueTasks={todayOverdueTaskItems}
                completedTasks={listCompletedTasks}
                lists={lists}
                moveTargetLists={taskMoveTargetLists}
                getTaskSourceListId={(taskId, fallbackListId) =>
                  resolveTaskSourceListId(taskId, tasksByList, fallbackListId)
                }
                completingTaskIds={completingTaskIds}
                completingWithoutBackgroundTaskIds={
                  completingWithoutBackgroundTaskIds
                }
                checkAnimatingTaskIds={checkAnimatingTaskIds}
                selectedTaskId={selectedTaskId}
                scrollSelectedTaskIntoViewRequest={
                  scrollSelectedTaskIntoViewRequest
                }
                defaultPanelWidth={taskListDefaultWidth}
                expanded={!showListCalendar}
                showAddTask={
                  displayedListId !== null ||
                  displayedLabelId !== null ||
                  displayedActiveView === "inbox" ||
                  ((displayedActiveView === "today" ||
                    displayedActiveView === "important") &&
                    lists.length > 0)
                }
                isLabelFilter={displayedLabelId !== null}
                preselectedLabelId={displayedLabelId}
                preselectedLabelName={displayedLabel?.label ?? null}
                listId={taskListPanelListId}
                defaultCreateAsNote={Boolean(selectedList?.defaultCreateAsNote)}
                onAddTask={addTask}
                onToggleTask={toggleTask}
                onSelectTask={handleTaskListSelect}
                onSelectTaskQuiet={selectTask}
                onSelectTaskImmediate={selectTaskImmediate}
                onListTitleEditStart={handleListTitleEditStart}
                onListTitleEditEnd={handleListTitleEditEnd}
                onRenameTask={renameTask}
                onTaskNameChange={handleTaskRenamed}
                onReorderTasks={reorderTasks}
                onSetTaskDueDate={setTaskDueDate}
                onRescheduleTaskToToday={(taskId) =>
                  void moveUpcomingTaskToDate(taskId, getTodayDateKey())
                }
                onSetTaskDueTime={setTaskDueTime}
                onSetTaskRecurrence={setTaskRecurrence}
                onSetTaskPriority={setTaskPriority}
                onSetTaskPinned={setTaskPinned}
                onSetTaskImportant={
                  importantEnabled ? setTaskImportant : undefined
                }
                onConvertTaskToNote={toggleTaskNoteType}
                onAddSubtask={subtasksEnabled ? addSubtask : undefined}
                onDuplicateTask={duplicateTaskById}
                onDeleteTask={deleteTaskById}
                onPermanentDeleteTask={permanentlyDeleteTaskFromStorage}
                onToggleTaskLabel={toggleTaskLabel}
                onLabelsChanged={refreshLabels}
                onMoveTaskToList={moveTaskToList}
                showListCalendarButton={displayedListId !== null}
                isListCalendarOpen={isListCalendarOpen}
                isListCalendarPreview={isListCalendarPreview}
                listCalendarShowingDetails={listCalendarShowingDetails}
                listCalendarButtonRef={listCalendarButtonRef}
                onListCalendarClick={toggleListCalendar}
                onListCalendarHoverStart={openListCalendarPreview}
                onListCalendarHoverEnd={scheduleListCalendarPreviewClose}
                enableCalendarDragDrop={isListCalendarOpen}
                onCalendarDropTargetChange={handleCalendarDropTargetChange}
                onSidebarListDropTargetChange={handleSidebarListDropTargetChange}
                onPanelMouseEnter={commitSidebarHoverSelection}
                showSidebarMenu={isCompactLayout}
                onOpenSidebar={() => setSidebarDrawerOpen(true)}
                subtasksEnabled={subtasksEnabled}
              />
            </div>
            ) : null}
            {showListCalendarPanel ? (
              <div
                className={`flex min-h-0 min-w-0 flex-1 flex-col ${
                  isListCalendarOverlapLayout
                    ? "overflow-visible"
                    : "overflow-hidden"
                }`}
              >
                <ListCalendarOverlapShell
                  enabled={listCalendarOverlapEnabled}
                  taskListPanelRef={taskListPanelRef}
                  onOverlapLayoutChange={setIsListCalendarOverlapLayout}
                >
                  <CalendarViewsPanel
                    tasks={taskListItems}
                    searchTasks={searchTasks}
                    lists={lists}
                    completingTaskIds={completingTaskIds}
                    completingWithoutBackgroundTaskIds={
                      completingWithoutBackgroundTaskIds
                    }
                    checkAnimatingTaskIds={checkAnimatingTaskIds}
                    selectedTaskId={selectedTaskId}
                    onSelectTask={handleListCalendarTaskSelect}
                    onClearSelectedTask={clearCalendarSelectedTask}
                    onToggleTask={toggleTask}
                    onSetTaskDueDate={setTaskDueDate}
                    onSetTaskDueTime={setTaskDueTime}
                    onSetTaskDueDateAndTime={setTaskDueDateAndTime}
                    onSetTaskCalendarColor={setTaskCalendarColor}
                    onSetTaskPriority={setTaskPriority}
                    onToggleTaskLabel={toggleTaskLabel}
                    onLabelsChanged={refreshLabels}
                    onMoveTaskToList={moveTaskToList}
                    labels={labels}
                    onDeleteTask={deleteTaskById}
                    onDetailsSaved={handleDetailsSaved}
                    onTaskHasDetailsKnown={handleTaskHasDetailsKnown}
                    onTaskRenamed={handleTaskRenamed}
                    onDueDateUpdated={handleDueDateUpdated}
                    onRecurrenceUpdated={handleRecurrenceUpdated}
                    onSaveTaskRecurrence={setTaskRecurrence}
                    onStartCalendarTask={startCalendarTask}
                    defaultListId={displayedListId}
                    view={listCalendarPanelView}
                    onViewChange={handleListCalendarViewChange}
                    multiDayCount={listCalendarMultiDayCount}
                    multiWeekCount={listCalendarMultiWeekCount}
                    onMultiDayCountChange={handleListCalendarMultiDayCountChange}
                    onMultiWeekCountChange={
                      handleListCalendarMultiWeekCountChange
                    }
                    persistViewSession={false}
                    fullWidth
                    externalDropTargetDateKey={
                      calendarExternalDropTarget?.dateKey ?? null
                    }
                    externalDropTargetTimeMinutes={
                      calendarExternalDropTarget?.dueTimeMinutes ?? null
                    }
                    externalDraggingTaskId={
                      calendarExternalDropTarget?.taskId ?? null
                    }
                    externalDraggingTaskName={
                      calendarExternalDropTarget?.taskName ?? null
                    }
                    onExpandCalendarTaskToPanel={expandCalendarTaskFromModal}
                    onApplyRecurringScheduleChangeThisOnly={
                      applyRecurringScheduleChangeThisOnly
                    }
                    onApplyRecurringScheduleChangeFollowing={
                      applyRecurringScheduleChangeFollowing
                    }
                    onAppNavigationCalendarStateChange={
                      handleListCalendarAppNavigationStateChange
                    }
                    appNavigationDateRestoreSnapshot={
                      listCalendarAppNavigationDateRestoreSnapshot
                    }
                    appNavigationDateRestoreRequestId={
                      listCalendarAppNavigationDateRestoreRequestId
                    }
                  />
                </ListCalendarOverlapShell>
              </div>
            ) : null}
            {showTaskDetails ? (
              <div
                className={`flex min-h-0 flex-1 flex-col overflow-hidden${
                  taskDetailsFullscreenLayout ? " rounded-l-[12px]" : ""
                }`}
                style={
                  taskDetailsFullscreenLayout
                    ? undefined
                    : { minWidth: TASK_LIST_PANEL_MIN_WIDTH }
                }
              >
                <TaskDetailsPanel
                  taskId={selectedTaskId}
                  taskSnapshot={selectedTaskSnapshot}
                  focusNoteAtEndRequest={focusNoteAtEndRequest}
                  focusTaskTitleRequest={focusTaskTitleRequest}
                  suppressDetailsTitleFocusRef={suppressDetailsTitleFocusRef}
                  registerSaveController={registerDetailsSaveController}
                  onDetailsSaved={handleDetailsSaved}
                  onTaskHasDetailsKnown={handleTaskHasDetailsKnown}
                  onTaskRenamed={handleTaskRenamed}
                  onDueDateUpdated={handleDueDateUpdated}
                  onToggleTask={toggleTask}
                  onRecurrenceUpdated={handleRecurrenceUpdated}
                  onSaveTaskRecurrence={setTaskRecurrence}
                  subtasks={selectedTaskSubtasksContext.subtasks}
                  canManageSubtasks={selectedTaskSubtasksContext.canManageSubtasks}
                  onAddSubtask={handleAddSubtaskFromDetails}
                  onRenameSubtask={renameTask}
                  onDeleteSubtask={deleteTaskById}
                  onEditSubtask={handleEditSubtaskFromDetails}
                  onBack={isCompactLayout ? handleCompactBack : undefined}
                  noteMenu={noteDetailsMenu}
                  {...taskDetailsPanelLayoutProps}
                />
              </div>
            ) : null}
          </div>
        )}
      </div>
      {listHoverPreview &&
      listHoverPreviewList &&
      listHoverPreviewPanelRect ? (
        <SidebarListTaskPreview
          listId={listHoverPreview.listId}
          listName={listHoverPreviewList.name}
          tasks={listHoverPreviewTasks}
          completedTasks={listHoverPreviewCompletedTasks}
          lists={lists}
          panelRect={listHoverPreviewPanelRect}
          subtasksEnabled={subtasksEnabled}
        />
      ) : null}
      {folderHoverPreview &&
      folderHoverPreviewMeta &&
      folderHoverPreviewPanelRect ? (
        <SidebarFolderListsPreview
          folderName={folderHoverPreviewMeta.folder.name}
          listsInFolder={folderHoverPreviewMeta.listsInFolder}
          tasksByList={Object.fromEntries(
            folderHoverPreviewMeta.listsInFolder.map((list) => [
              list.id,
              (tasksByList[list.id] ?? []).map((task) => ({
                ...task,
                listId: list.id,
                listName: list.name,
              })),
            ]),
          )}
          panelRect={folderHoverPreviewPanelRect}
        />
      ) : null}
      <TaskEditorDefaultsBootstrap />
      <CalendarTaskDefaultColorBootstrap />
      <AppFontBootstrap />
      <TemplateOptionsDrawer />
      <CalendarShortcutModal
        open={isCalendarShortcutModalOpen}
        onClose={closeCalendarShortcutModal}
        onExpandToFullPage={expandCalendarShortcutModal}
        calendarEntryTasks={calendarTasks}
        {...calendarPanelSharedProps}
      />
      <UndoButton
        visible={pendingRecurrenceUndo !== null}
        message={pendingRecurrenceUndo?.message ?? "Recurring task set"}
        ariaLabel={
          pendingRecurrenceUndo
            ? `Undo repeat change for ${pendingRecurrenceUndo.taskName}`
            : undefined
        }
        onUndo={() => void handleUndoRecurrence()}
      />
      <UndoButton
        visible={pendingUndo !== null}
        message={
          pendingUndo
            ? `Completed: ${formatUndoTaskDisplayName(pendingUndo.taskName)}`
            : "Task completed"
        }
        ariaLabel={
          pendingUndo
            ? `Undo completing ${pendingUndo.taskName.trim() || "Untitled task"}`
            : undefined
        }
        anchor={pendingUndo?.undoAnchor ?? null}
        onUndo={handleUndoCompletion}
        icon="revision"
      />
      <UndoButton
        visible={pendingDeleteUndo !== null}
        message={
          pendingDeleteUndo
            ? pendingDeleteUndo.isNote
              ? `Deleted: ${formatUndoNoteDisplayName(pendingDeleteUndo.taskName)}`
              : `Deleted: ${pendingDeleteUndo.taskName.trim() || "Untitled task"}`
            : "Task deleted"
        }
        ariaLabel={
          pendingDeleteUndo
            ? pendingDeleteUndo.isNote
              ? `Undo deleting ${pendingDeleteUndo.taskName.trim() || "Untitled note"}`
              : `Undo deleting ${pendingDeleteUndo.taskName.trim() || "Untitled task"}`
            : undefined
        }
        onUndo={() => void handleUndoDelete()}
        icon="revision"
      />
    </>
  );
}
