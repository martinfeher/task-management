import type { Label } from "@/app/components/task-label-selector";
import type { TaskListItem, TodoList } from "@/app/components/todo-app";

const baseTaskFields = {
  completed: false,
  details: "",
  hasDetails: false,
  dueDate: null as string | null,
  dueTimeMinutes: null as number | null,
  dueDurationMinutes: null as number | null,
  dueTimeZone: "floating",
  calendarColor: null as string | null,
  recurrenceRule: null as string | null,
  priority: null as number | null,
  pinned: false,
  important: false,
  parentId: null as string | null,
  labels: [] as TaskListItem["labels"],
};

export const DEV_UI_MOCK_TASK: TaskListItem = {
  id: "dev-ui-task",
  name: "date and time context window…",
  isNote: false,
  listId: "dev-list-product",
  listName: "Product",
  ...baseTaskFields,
};

export const DEV_UI_MOCK_NOTE: TaskListItem = {
  id: "dev-ui-note",
  name: "summary changes",
  isNote: true,
  listId: "dev-list-product",
  listName: "Product",
  ...baseTaskFields,
};

export const DEV_UI_MOCK_LISTS: TodoList[] = [
  { id: "dev-list-product", name: "Product" },
  { id: "dev-list-inbox", name: "Inbox" },
  { id: "dev-list-work", name: "Work" },
];

export const DEV_UI_MOCK_LABELS: Label[] = [
  { id: "dev-label-1", label: "Design", color: "#7da2ff" },
  { id: "dev-label-2", label: "Bug", color: "#f87171" },
];

function devNoop(_label: string) {
  return () => {
    if (process.env.NODE_ENV === "development") {
      // eslint-disable-next-line no-console
      console.log(`[dev-ui task context menu] ${_label}`);
    }
  };
}

export function createDevTaskRowContextMenuHandlers() {
  return {
    onCreateLabel: devNoop("onCreateLabel"),
    onClose: devNoop("onClose"),
    onToggleTaskImportant: devNoop("onToggleTaskImportant"),
    onOpenLabelMenu: devNoop("onOpenLabelMenu"),
    onOpenMoveMenu: devNoop("onOpenMoveMenu"),
    onMoveTaskToList: devNoop("onMoveTaskToList"),
    onSetTaskDueDate: devNoop("onSetTaskDueDate"),
    onClearTaskDueDate: devNoop("onClearTaskDueDate"),
    onOpenCustomDatePicker: devNoop("onOpenCustomDatePicker"),
    onSelectTaskPriority: devNoop("onSelectTaskPriority"),
    onClearTaskPriority: devNoop("onClearTaskPriority"),
    onConvertTaskToNote: devNoop("onConvertTaskToNote"),
    onAddSubtask: devNoop("onAddSubtask"),
    onDuplicateTask: devNoop("onDuplicateTask"),
    onDeleteTask: devNoop("onDeleteTask"),
    onDownloadPdf: devNoop("onDownloadPdf"),
  };
}