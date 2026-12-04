export const TASK_LIST_SORT_GROUP_FLYOUT_ATTR = "data-task-list-sort-group-flyout";

export function isTaskListSortGroupFlyoutElement(target: Node) {
  return (
    target instanceof Element &&
    Boolean(target.closest(`[${TASK_LIST_SORT_GROUP_FLYOUT_ATTR}]`))
  );
}