"use client";

import { useMemo, useState } from "react";
import { PiDotsThreeBold } from "react-icons/pi";
import {
  TaskRowContextMenu,
  type TaskRowContextMenuView,
} from "./task-row-context-menu";
import { DevLabFixtureCard, DevUiLabShell } from "./dev-ui-lab-shell";
import {
  createDevTaskRowContextMenuHandlers,
  DEV_UI_MOCK_LABELS,
  DEV_UI_MOCK_LISTS,
  DEV_UI_MOCK_NOTE,
  DEV_UI_MOCK_TASK,
} from "@/lib/dev-ui-task-row-context-fixtures";

export function DevTaskRowContextLab() {
  const [view, setView] = useState<TaskRowContextMenuView>("main");
  const [useNotePreset, setUseNotePreset] = useState(false);
  const [darkPreview, setDarkPreview] = useState(false);
  const [moveQuery, setMoveQuery] = useState("");
  const [labelQuery, setLabelQuery] = useState("");
  const [assignedLabelIds, setAssignedLabelIds] = useState<string[]>([]);

  const [hasDueDateActions, setHasDueDateActions] = useState(true);
  const [hasPriorityActions, setHasPriorityActions] = useState(true);
  const [hasNoteActions, setHasNoteActions] = useState(true);
  const [hasImportantActions, setHasImportantActions] = useState(true);
  const [hasLabelActions, setHasLabelActions] = useState(true);
  const [hasMoveActions, setHasMoveActions] = useState(true);
  const [hasSubtaskActions, setHasSubtaskActions] = useState(true);
  const [hasDuplicateActions, setHasDuplicateActions] = useState(true);
  const [hasDeleteActions, setHasDeleteActions] = useState(true);

  const task = useNotePreset ? DEV_UI_MOCK_NOTE : DEV_UI_MOCK_TASK;

  const actionHandlers = useMemo(
    () => createDevTaskRowContextMenuHandlers(),
    [],
  );

  const sharedMenuProps = {
    task,
    view,
    lists: DEV_UI_MOCK_LISTS,
    currentListId: task.listId ?? null,
    moveQuery,
    availableLabels: DEV_UI_MOCK_LABELS,
    assignedLabelIds,
    labelQuery,
    onMoveQueryChange: setMoveQuery,
    onLabelQueryChange: setLabelQuery,
    onToggleLabelSelection: (labelId: string) => {
      setAssignedLabelIds((current) =>
        current.includes(labelId)
          ? current.filter((id) => id !== labelId)
          : [...current, labelId],
      );
    },
    ...actionHandlers,
    onOpenLabelMenu: () => setView("label"),
    onOpenMoveMenu: () => setView("moveTo"),
    onClose: () => setView("main"),
    hasDueDateActions,
    hasPriorityActions,
    hasNoteActions: hasNoteActions && !task.isNote,
    hasImportantActions,
    hasLabelActions,
    hasMoveActions,
    hasSubtaskActions: hasSubtaskActions && !task.isNote && !task.parentId,
    hasDuplicateActions,
    hasDeleteActions,
  };

  return (
    <DevUiLabShell
      title="Task row context menu"
      description={
        <>
          Production <code className="text-xs">TaskRowContextMenu</code> (list row
          ⋮ hover / click). Colors and surface in{" "}
          <code className="text-xs">lib/task-context-menu-colors.ts</code>,{" "}
          <code className="text-xs">lib/task-list-context-menu-surface.ts</code>.
        </>
      }
      controls={
        <>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              name="dev-tcm-view"
              checked={view === "main"}
              onChange={() => setView("main")}
              className="size-4"
            />
            Main
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              name="dev-tcm-view"
              checked={view === "label"}
              onChange={() => setView("label")}
              className="size-4"
            />
            Add label
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              name="dev-tcm-view"
              checked={view === "moveTo"}
              onChange={() => setView("moveTo")}
              className="size-4"
            />
            Move to
          </label>
          <span className="hidden h-4 w-px bg-zinc-200 sm:inline dark:bg-zinc-700" />
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={useNotePreset}
              onChange={(event) => setUseNotePreset(event.target.checked)}
              className="size-4 rounded border-zinc-300"
            />
            Note item
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={darkPreview}
              onChange={(event) => setDarkPreview(event.target.checked)}
              className="size-4 rounded border-zinc-300"
            />
            Dark preview
          </label>
          <span className="hidden h-4 w-px bg-zinc-200 sm:inline dark:bg-zinc-700" />
          {(
            [
              ["Due date row", hasDueDateActions, setHasDueDateActions],
              ["Priority", hasPriorityActions, setHasPriorityActions],
              ["Convert note", hasNoteActions, setHasNoteActions],
              ["Important", hasImportantActions, setHasImportantActions],
              ["Labels", hasLabelActions, setHasLabelActions],
              ["Move", hasMoveActions, setHasMoveActions],
              ["Subtask", hasSubtaskActions, setHasSubtaskActions],
              ["Duplicate", hasDuplicateActions, setHasDuplicateActions],
              ["Delete", hasDeleteActions, setHasDeleteActions],
            ] as const
          ).map(([label, checked, setChecked]) => (
            <label
              key={label}
              className="flex cursor-pointer items-center gap-2"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(event) => setChecked(event.target.checked)}
                className="size-4 rounded border-zinc-300"
              />
              {label}
            </label>
          ))}
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-1">
        <DevLabFixtureCard
          title="List row anchor (absolute under ⋮)"
          description="Matches anchored menu on a task row when the ⋮ trigger is clicked."
          propsNote="TaskRowContextMenu · view · no fixedPosition"
          darkPreview={darkPreview}
          minHeightClass="min-h-[520px]"
        >
          <div className="relative flex max-w-md items-center justify-end gap-2 rounded-lg border border-dashed border-zinc-200 bg-zinc-50/80 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900/50">
            <span className="min-w-0 flex-1 truncate text-sm text-zinc-600 dark:text-zinc-300">
              {task.name}
            </span>
            <div className="relative shrink-0">
              <button
                type="button"
                aria-hidden
                tabIndex={-1}
                className="flex size-[23px] shrink-0 items-center justify-center rounded-full ptxt-400"
              >
                <PiDotsThreeBold className="size-4" />
              </button>
              <div className="absolute right-0 top-full z-30 mt-1">
                <TaskRowContextMenu {...sharedMenuProps} />
              </div>
            </div>
          </div>
        </DevLabFixtureCard>

        <DevLabFixtureCard
          title="Hover portal (fixed position)"
          description="Matches pointer/hover portal from the task list panel."
          propsNote="fixedPosition {{ x, y }}"
          darkPreview={darkPreview}
          minHeightClass="min-h-[520px]"
        >
          <div className="relative min-h-[480px]">
            <TaskRowContextMenu
              {...sharedMenuProps}
              fixedPosition={{ x: 32, y: 48 }}
              taskListPanelPopover
            />
          </div>
        </DevLabFixtureCard>
      </div>
    </DevUiLabShell>
  );
}