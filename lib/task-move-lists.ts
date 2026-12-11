import type { ListFolder, TodoList } from "@/app/components/todo-app";
import { getInboxListId } from "@/lib/inbox-list";
import { getListsInSidebarVisualOrder } from "@/lib/sidebar-list-layout";

/** Lists available as move targets, in the same order as the sidebar Lists section. */
export function buildTaskMoveTargetLists(
  lists: TodoList[],
  folders: ListFolder[] = [],
): TodoList[] {
  return getListsInSidebarVisualOrder(
    folders,
    lists,
    getInboxListId(lists),
  );
}

export function resolveTaskSourceListId(
  taskId: string,
  tasksByList: Record<string, { id: string }[]>,
  fallbackListId?: string | null,
): string | null {
  for (const [listId, listTasks] of Object.entries(tasksByList)) {
    if (listTasks.some((task) => task.id === taskId)) {
      return listId;
    }
  }

  return fallbackListId ?? null;
}
