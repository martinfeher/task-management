"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { LuCircleCheck } from "react-icons/lu";
import {
  DEV_TASK_COMPLETION_CHECKBOX_STORAGE_KEY,
  TASK_COMPLETION_CHECKBOX_CATALOG,
  type TaskCompletionCheckboxCatalogId,
} from "@/lib/task-completion-checkbox-catalog";
import { TaskCompletionCheckbox } from "./task-completion-checkbox";
import {
  TaskAnimatedCheck,
  type TaskAnimatedCheckStyle,
} from "./task-animated-check";
import {
  getTaskListItemDividerClass,
  getTaskRowLeftBorderClass,
} from "./task-list-task-row";
import { DevLabFixtureCard, DevUiLabShell } from "./dev-ui-lab-shell";
import "./task-animated-check.css";

const SAMPLE_TASK = "Make a little progress";

const TASK_PANEL_ROW_FIXTURES = [
  { id: "progress", name: SAMPLE_TASK, dueDate: null as string | null },
  {
    id: "plan",
    name: "Plan the week ahead",
    dueDate: "2026-12-10",
  },
  { id: "celebrate", name: "Celebrate a small win", dueDate: null },
] as const;

const TASK_PANEL_SELECTED_ROW_INDEX = 1;

const SOFT_HOVER_SWOOSH_MS_DEFAULT = 300;

function clampSoftHoverSwooshMs(value: number) {
  if (!Number.isFinite(value)) return SOFT_HOVER_SWOOSH_MS_DEFAULT;
  return Math.min(800, Math.max(40, Math.round(value)));
}

/** Default / Hover preview / Checked columns (matches import/checkmarks studio). */
const initialTriState = () => [false, false, true];

function isAnimatedStyle(
  id: TaskCompletionCheckboxCatalogId,
): id is TaskAnimatedCheckStyle {
  return id === "soft" || id === "ripple";
}

function CatalogCheckbox({
  variantId,
  checked,
  onChange,
  label,
  preview,
  large,
}: {
  variantId: TaskCompletionCheckboxCatalogId;
  checked: boolean;
  onChange: () => void;
  label: string;
  preview?: boolean;
  large?: boolean;
}) {
  if (variantId === "production-box") {
    return (
      <TaskCompletionCheckbox
        variant="box"
        checked={checked}
        onChange={onChange}
        persistCheckmark={checked}
        animateCheck={checked}
        aria-label={label}
      />
    );
  }

  return (
    <TaskAnimatedCheck
      style={variantId}
      checked={checked}
      onChange={onChange}
      label={label}
      preview={preview}
      large={large}
    />
  );
}

function TaskListRowCheckbox({
  variantId,
  checked,
  onChange,
  label,
  taskKey,
  completedRow,
}: {
  variantId: TaskCompletionCheckboxCatalogId;
  checked: boolean;
  onChange: () => void;
  label: string;
  taskKey: string;
  completedRow?: boolean;
}) {
  const className = `task-list-checkbox shrink-0${
    completedRow ? " task-list-completed-checkbox" : ""
  }`;

  if (variantId === "production-box") {
    return (
      <TaskCompletionCheckbox
        variant="box"
        checkKey={taskKey}
        checked={checked}
        onChange={onChange}
        animateCheck={checked && !completedRow}
        persistCheckmark={completedRow && checked}
        className={className}
        onClick={(event) => event.stopPropagation()}
        aria-label={label}
      />
    );
  }

  if (variantId === "soft") {
    return (
      <TaskCompletionCheckbox
        variant="soft"
        checked={checked}
        onChange={onChange}
        className={className}
        onClick={(event) => event.stopPropagation()}
        aria-label={label}
      />
    );
  }

  return (
    <span
      className={`task-animated-check-root inline-flex shrink-0 items-center justify-center ${className}`}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <TaskAnimatedCheck
        style="ripple"
        checked={checked}
        onChange={onChange}
        label={label}
        onClick={(event) => event.stopPropagation()}
      />
    </span>
  );
}

export function DevTaskCompletionCheckboxesLab() {
  const [darkPreview, setDarkPreview] = useState(false);
  const [motion, setMotion] = useState(true);
  const [softHoverSwooshMs, setSoftHoverSwooshMs] = useState(
    SOFT_HOVER_SWOOSH_MS_DEFAULT,
  );
  const [storedVariant, setStoredVariant] =
    useState<TaskCompletionCheckboxCatalogId>("production-box");
  const [triState, setTriState] = useState<
    Record<TaskCompletionCheckboxCatalogId, boolean[]>
  >(() => ({
    "production-box": initialTriState(),
    soft: initialTriState(),
    ripple: initialTriState(),
  }));
  const [playgroundChecked, setPlaygroundChecked] = useState([
    false,
    false,
    true,
  ]);
  const [panelRowChecked, setPanelRowChecked] = useState<
    Record<TaskCompletionCheckboxCatalogId, boolean[]>
  >(() => ({
    "production-box": [false, false, true],
    soft: [false, false, true],
    ripple: [false, false, true],
  }));

  useEffect(() => {
    try {
      const saved = localStorage.getItem(DEV_TASK_COMPLETION_CHECKBOX_STORAGE_KEY);
      if (
        saved &&
        TASK_COMPLETION_CHECKBOX_CATALOG.some((entry) => entry.id === saved)
      ) {
        setStoredVariant(saved as TaskCompletionCheckboxCatalogId);
      }
    } catch {
      /* ignore */
    }
  }, []);

  function persistVariant(id: TaskCompletionCheckboxCatalogId) {
    setStoredVariant(id);
    try {
      localStorage.setItem(DEV_TASK_COMPLETION_CHECKBOX_STORAGE_KEY, id);
    } catch {
      /* ignore */
    }
  }

  function toggleTriState(
    id: TaskCompletionCheckboxCatalogId,
    index: number,
  ) {
    setTriState((current) => ({
      ...current,
      [id]: current[id].map((value, i) => (i === index ? !value : value)),
    }));
  }

  function togglePanelRow(
    variantId: TaskCompletionCheckboxCatalogId,
    rowIndex: number,
  ) {
    setPanelRowChecked((current) => ({
      ...current,
      [variantId]: current[variantId].map((value, index) =>
        index === rowIndex ? !value : value,
      ),
    }));
  }

  return (
    <DevUiLabShell
      title="Task completion checkboxes"
      description={
        <>
          Compare the production list checkbox with checkmark styles from{" "}
          <code className="text-[11px]">import/checkmarks</code>. Pick a default
          for future task-row wiring — stored in{" "}
          <code className="text-[11px]">
            {DEV_TASK_COMPLETION_CHECKBOX_STORAGE_KEY}
          </code>
          .
        </>
      }
      controls={
        <>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={darkPreview}
              onChange={(event) => setDarkPreview(event.target.checked)}
            />
            Dark preview
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={motion}
              onChange={(event) => setMotion(event.target.checked)}
            />
            Animations
          </label>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Stored choice:{" "}
            <strong className="font-medium text-zinc-700 dark:text-zinc-200">
              {
                TASK_COMPLETION_CHECKBOX_CATALOG.find(
                  (entry) => entry.id === storedVariant,
                )?.name
              }
            </strong>
          </span>
        </>
      }
    >
      <div
        className={`task-animated-check-root space-y-6 ${
          motion ? "" : "motion-off"
        }`}
        style={
          {
            "--tac-soft-swoosh-ms": softHoverSwooshMs,
            "--tac-soft-swoosh-opacity-ms": Math.max(
              20,
              Math.round(softHoverSwooshMs * 0.5),
            ),
          } as CSSProperties
        }
      >
        <div className="grid gap-5 lg:grid-cols-3">
          {TASK_COMPLETION_CHECKBOX_CATALOG.map((entry, index) => {
            const states = triState[entry.id];
            const isStored = storedVariant === entry.id;

            return (
              <DevLabFixtureCard
                key={entry.id}
                title={entry.name}
                description={entry.subtitle}
                propsNote={entry.source}
                darkPreview={darkPreview}
                minHeightClass="min-h-0"
              >
                <article
                  className={`overflow-hidden rounded-lg border ${
                    isStored
                      ? "border-[#7eb89a]/60 ring-1 ring-[#7eb89a]/25"
                      : "border-zinc-200 dark:border-zinc-700"
                  } bg-white dark:bg-zinc-950`}
                >
                  <div className="flex items-center gap-2 border-b border-zinc-100 px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-zinc-400 dark:border-zinc-800">
                    <span>0{index + 1}</span>
                    {entry.tag ? (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[8px] text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                        {entry.tag}
                      </span>
                    ) : null}
                    <span className="ml-auto font-normal">{entry.shape}</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 px-3 py-6">
                    {(["Default", "Hover", "Checked"] as const).map(
                      (stateLabel, stateIndex) => (
                        <div
                          key={stateLabel}
                          className="flex flex-col items-center gap-2"
                        >
                          <CatalogCheckbox
                            variantId={entry.id}
                            checked={states[stateIndex] ?? false}
                            onChange={() => toggleTriState(entry.id, stateIndex)}
                            label={`${entry.name} ${stateLabel}`}
                            preview={stateIndex === 1}
                            large={stateIndex === 1}
                          />
                          <span className="text-[10px] text-zinc-500">
                            {stateLabel}
                          </span>
                        </div>
                      ),
                    )}
                  </div>

                  {entry.id === "soft" ? (
                    <div className="mx-4 mb-4 rounded-md border border-zinc-200 bg-zinc-50/80 px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-900/40">
                      <label className="flex flex-col gap-1 text-xs text-zinc-600 dark:text-zinc-400">
                        Hover swoosh (ms)
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="range"
                            min={40}
                            max={800}
                            step={10}
                            value={softHoverSwooshMs}
                            onChange={(event) =>
                              setSoftHoverSwooshMs(
                                clampSoftHoverSwooshMs(
                                  Number(event.target.value),
                                ),
                              )
                            }
                            className="min-w-[8rem] flex-1"
                          />
                          <input
                            type="number"
                            min={40}
                            max={800}
                            step={10}
                            value={softHoverSwooshMs}
                            onChange={(event) =>
                              setSoftHoverSwooshMs(
                                clampSoftHoverSwooshMs(
                                  Number(event.target.value),
                                ),
                              )
                            }
                            className="w-[4.5rem] rounded-md border border-zinc-200 bg-white px-2 py-1 font-mono text-xs text-zinc-900 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setSoftHoverSwooshMs(SOFT_HOVER_SWOOSH_MS_DEFAULT)
                            }
                            className="rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-50 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          >
                            Default
                          </button>
                        </div>
                      </label>
                      <p className="mt-1.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                        SVG check path inside the circle (stroke draw). Hover an
                        unchecked Soft circle — middle &quot;Hover&quot; preview
                        stays open; use panel row &quot;Plan the week ahead&quot;
                        or the Default column to replay.
                      </p>
                    </div>
                  ) : null}

                  <div className="mx-4 mb-4 flex min-h-[42px] items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-xs dark:border-zinc-700 dark:bg-zinc-900/50">
                    <CatalogCheckbox
                      variantId={entry.id}
                      checked={states[0] ?? false}
                      onChange={() => toggleTriState(entry.id, 0)}
                      label={`${entry.name}: ${SAMPLE_TASK}`}
                    />
                    <span
                      className={
                        states[0]
                          ? "text-zinc-400 line-through"
                          : "text-zinc-800 dark:text-zinc-100"
                      }
                    >
                      {SAMPLE_TASK}
                    </span>
                  </div>

                  <div className="flex items-center justify-between border-t border-zinc-100 px-4 py-3 dark:border-zinc-800">
                    <div>
                      <h3 className="text-sm font-semibold">{entry.name}</h3>
                      <p className="text-[11px] text-zinc-500">
                        {entry.subtitle}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => persistVariant(entry.id)}
                      aria-pressed={isStored}
                      className={`flex size-8 cursor-pointer items-center justify-center rounded-full border text-zinc-500 transition-colors ${
                        isStored
                          ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-600 dark:hover:bg-zinc-800"
                      }`}
                      title={
                        isStored ? "Stored as lab default" : "Store as default"
                      }
                    >
                      <LuCircleCheck className="size-4" aria-hidden />
                    </button>
                  </div>
                </article>
              </DevLabFixtureCard>
            );
          })}
        </div>

        <DevLabFixtureCard
          title="Task list panel rows"
          description="Full task-item chrome from the list panel — same padding, typography, selection, and hover. Each column uses one checkbox style; toggle to compare in context."
          propsNote="group/tasklist · panel-text-scope · task-list-task-row"
          darkPreview={darkPreview}
          minHeightClass="min-h-0"
        >
          <div className="grid gap-5 lg:grid-cols-3">
            {TASK_COMPLETION_CHECKBOX_CATALOG.map((entry) => {
              const checkedByRow = panelRowChecked[entry.id];

              return (
                <section
                  key={entry.id}
                  className="panel-text-scope group/tasklist flex min-h-[220px] min-w-0 flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <header className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-200 px-2 py-[6px] pr-3 dark:border-zinc-800">
                    <span className="truncate text-[17px] font-semibold leading-none ptxt-task-list-title">
                      {entry.name}
                    </span>
                    <span className="shrink-0 text-[10px] uppercase tracking-wide text-zinc-400">
                      Checkbox
                    </span>
                  </header>
                  <ul className="flex min-h-0 flex-1 flex-col overflow-hidden">
                    {TASK_PANEL_ROW_FIXTURES.map((task, rowIndex) => {
                      const checked = checkedByRow[rowIndex] ?? false;
                      const isSelected =
                        rowIndex === TASK_PANEL_SELECTED_ROW_INDEX;
                      const mockTask = {
                        isNote: false,
                        dueDate: task.dueDate,
                      };
                      const taskKey = `lab-${entry.id}-${task.id}`;

                      return (
                        <li
                          key={task.id}
                          className={`group flex min-h-[35px] min-w-0 items-center py-1 pr-2 pl-[5px] ml-[10px] cursor-pointer ${getTaskListItemDividerClass(
                            mockTask,
                          )} ${getTaskRowLeftBorderClass(
                            isSelected ? taskKey : "other",
                            isSelected ? taskKey : null,
                          )} ${
                            isSelected
                              ? "relative z-[1] bg-[#E7ECF3]/30 shadow-[0_1px_2px_rgba(0,0,0,0.06)] hover:bg-[#E7ECF3]/40"
                              : "hover:bg-[#faf6ff]"
                          }`}
                          onClick={() =>
                            togglePanelRow(entry.id, rowIndex)
                          }
                        >
                          <div className="flex min-w-0 flex-1 items-center overflow-hidden">
                            <TaskListRowCheckbox
                              variantId={entry.id}
                              taskKey={taskKey}
                              checked={checked}
                              onChange={() =>
                                togglePanelRow(entry.id, rowIndex)
                              }
                              completedRow={checked}
                              label={
                                checked
                                  ? `${task.name} completed`
                                  : `Mark ${task.name} complete`
                              }
                            />
                            <div className="ml-[7px] flex min-w-0 flex-1 flex-col justify-center overflow-hidden">
                              <span
                                className={`block w-full min-w-0 truncate text-left text-[15px] leading-[20px] transition-colors ${
                                  checked
                                    ? "ptxt-completed-tasks"
                                    : "ptxt-task-title"
                                }`}
                              >
                                {task.name}
                              </span>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </DevLabFixtureCard>

        <DevLabFixtureCard
          title="Playground task list"
          description="Uses the stored checkbox style on three sample rows."
          propsNote={`Stored variant · ${storedVariant}`}
          darkPreview={darkPreview}
          minHeightClass="min-h-[200px]"
        >
          <div className="max-w-md pt-2">
            <div className="mb-3 flex items-center justify-between text-xs text-zinc-500">
              <span className="font-semibold text-zinc-800 dark:text-zinc-100">
                Today
              </span>
              <span>
                {playgroundChecked.filter(Boolean).length} of 3 completed
              </span>
            </div>
            {["Plan the week ahead", SAMPLE_TASK, "Celebrate a small win"].map(
              (task, index) => (
                <div
                  key={task}
                  className="flex min-h-11 items-center gap-2.5 border-b border-zinc-200 text-sm dark:border-zinc-700"
                >
                  {isAnimatedStyle(storedVariant) ? (
                    <TaskAnimatedCheck
                      style={storedVariant}
                      checked={playgroundChecked[index] ?? false}
                      onChange={() =>
                        setPlaygroundChecked((current) =>
                          current.map((value, i) =>
                            i === index ? !value : value,
                          ),
                        )
                      }
                      label={task}
                    />
                  ) : (
                    <TaskCompletionCheckbox
                      variant="box"
                      checked={playgroundChecked[index] ?? false}
                      onChange={() =>
                        setPlaygroundChecked((current) =>
                          current.map((value, i) =>
                            i === index ? !value : value,
                          ),
                        )
                      }
                      persistCheckmark={playgroundChecked[index] ?? false}
                      animateCheck={playgroundChecked[index] ?? false}
                      aria-label={task}
                    />
                  )}
                  <span
                    className={
                      playgroundChecked[index]
                        ? "text-zinc-400 line-through"
                        : ""
                    }
                  >
                    {task}
                  </span>
                </div>
              ),
            )}
          </div>
        </DevLabFixtureCard>
      </div>
    </DevUiLabShell>
  );
}