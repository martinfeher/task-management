"use client";

import { useEffect, useState } from "react";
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
import { DevLabFixtureCard, DevUiLabShell } from "./dev-ui-lab-shell";
import "./task-animated-check.css";

const SAMPLE_TASK = "Make a little progress";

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

export function DevTaskCompletionCheckboxesLab() {
  const [darkPreview, setDarkPreview] = useState(false);
  const [motion, setMotion] = useState(true);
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