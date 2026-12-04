import type { TaskAnimatedCheckStyle } from "@/app/components/task-animated-check";

export type TaskCompletionCheckboxCatalogId =
  | "production-box"
  | TaskAnimatedCheckStyle;

export type TaskCompletionCheckboxCatalogEntry = {
  id: TaskCompletionCheckboxCatalogId;
  name: string;
  subtitle: string;
  shape: "Round";
  source: string;
  tag?: string;
};

/** Dev / product picker for task-row completion checkmarks. */
export const TASK_COMPLETION_CHECKBOX_CATALOG: TaskCompletionCheckboxCatalogEntry[] =
  [
    {
      id: "production-box",
      name: "Production morph",
      subtitle: "checkbox-wrapper-29 in task list today",
      shape: "Round",
      source: "app/components/task-completion-checkbox.tsx",
      tag: "CURRENT",
    },
    {
      id: "soft",
      name: "Soft circle",
      subtitle: "Gentle & familiar",
      shape: "Round",
      source: "import/checkmarks/src/components/animated-check.tsx",
      tag: "FAVORITE",
    },
    {
      id: "ripple",
      name: "Ripple effect",
      subtitle: "Progress that radiates",
      shape: "Round",
      source: "import/checkmarks/src/components/animated-check.tsx",
    },
  ];

export const DEV_TASK_COMPLETION_CHECKBOX_STORAGE_KEY =
  "dev-task-completion-checkbox-variant";

/** Task list rows (active + completed sections). */
export const TASK_LIST_COMPLETION_CHECKBOX_VARIANT = "soft" as const satisfies
  TaskCompletionCheckboxCatalogId;