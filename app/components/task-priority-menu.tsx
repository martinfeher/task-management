"use client";

import { FROSTED_POPOVER_SURFACE_CLASS } from "@/lib/frosted-popover-surface";
import { TASK_LIST_METADATA_POPOVER_SHADOW_CLASS } from "@/lib/task-list-metadata-popover-shadow";
import type { TaskPriorityLevel } from "@/lib/task-priority";
import { TaskPrioritySelector } from "./task-priority-selector";

type TaskPriorityMenuProps = {
  selectedPriority: number | null;
  onSelectPriority: (priority: TaskPriorityLevel) => void;
  onClearPriority: () => void;
  /** Match task-row label popovers (`solid`) vs translucent frosted chrome. */
  surface?: "solid" | "frosted";
};

const PRIORITY_MENU_SURFACE_CLASS = {
  solid: `border border-[#eaeaea] bg-white dark:border-zinc-700 dark:bg-zinc-900 ${TASK_LIST_METADATA_POPOVER_SHADOW_CLASS}`,
  frosted: `${FROSTED_POPOVER_SURFACE_CLASS} ${TASK_LIST_METADATA_POPOVER_SHADOW_CLASS}`,
} as const;

export function TaskPriorityMenu({
  selectedPriority,
  onSelectPriority,
  onClearPriority,
  surface = "solid",
}: TaskPriorityMenuProps) {
  return (
    <div
      role="menu"
      className={`overflow-visible rounded-[16px] ${PRIORITY_MENU_SURFACE_CLASS[surface]}`}
    >
      <TaskPrioritySelector
        selectedPriority={selectedPriority}
        onSelectPriority={onSelectPriority}
        onClearPriority={onClearPriority}
      />
    </div>
  );
}
