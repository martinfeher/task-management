import Link from "next/link";
import { BiSortAlt2 } from "react-icons/bi";
import {
  LuCalendarClock,
  LuCircleCheck,
  LuListTree,
  LuRepeat,
  LuSparkles,
  LuSquareStack,
  LuLayers,
} from "react-icons/lu";

const labs = [
  {
    href: "/dev/ui/vertical-scroll-blur",
    title: "Vertical scroll blur",
    description:
      "Progressive backdrop blur at the top of the calendar task modal editor. From external_data/vertical scroll blur.",
    source:
      "app/styles/vertical-scroll-blur-lab.css · app/components/dev-vertical-scroll-blur-lab.tsx",
    icon: LuLayers,
  },
  {
    href: "/dev/ui/calendar-modal-motion",
    title: "Calendar modal motion",
    description:
      "Scale & Fade, Spring Pop, Origin Zoom, and more on a mini calendar grid. From external_data/modal window motion.",
    source:
      "app/styles/calendar-modal-motion.css · app/components/dev-calendar-modal-motion-lab.tsx",
    icon: LuSquareStack,
  },
  {
    href: "/dev/ui/context-window-motion",
    title: "Context window motion",
    description:
      "Scale & Fade, Focus Blur, and Instant Fade on production TaskDatePicker. CSS from import/context window open transition.",
    source:
      "app/styles/context-window-open-transition.css · app/components/dev-context-window-motion-lab.tsx",
    icon: LuSparkles,
  },
  {
    href: "/dev/ui/date-time",
    title: "Date & time UI lab",
    description:
      "TaskDatePicker in list row, task details, and calendar modal layouts. Tokens in lib/task-date-picker-tokens.ts.",
    source: "app/components/task-date-picker.tsx",
    icon: LuCalendarClock,
  },
  {
    href: "/dev/ui/task-context-menu",
    title: "Task row context menu",
    description:
      "More-options menu on list rows (due shortcuts, labels, move, delete). Single component shared with production.",
    source: "app/components/task-row-context-menu.tsx",
    icon: LuListTree,
  },
  {
    href: "/dev/ui/task-list-sort",
    title: "Task list sort & group",
    description:
      "Sort / group / order menu from the list panel header. Group submenu opens to the left.",
    source: "app/components/task-list-sort-menu.tsx",
    icon: BiSortAlt2,
  },
  {
    href: "/dev/ui/recurrence-scope",
    title: "Repeating task scope popover",
    description:
      "This event vs this and following when moving, completing, or deleting repeating tasks.",
    source: "app/components/calendar-recurrence-scope-popover.tsx",
    icon: LuRepeat,
  },
  {
    href: "/dev/ui/task-completion-checkboxes",
    title: "Task completion checkboxes",
    description:
      "Production morph checkbox vs Soft circle & Ripple from import/checkmarks. Store a default in localStorage.",
    source: "app/components/dev-task-completion-checkboxes-lab.tsx",
    icon: LuCircleCheck,
  },
] as const;

export function DevUiIndex() {
  return (
    <div className="min-h-dvh bg-zinc-50 px-4 py-8  text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-lg font-semibold">UI lab</h1>
            <Link
              href="/inbox"
              className="text-xs font-medium text-[#4873c7] hover:underline"
            >
              Back to app
            </Link>
          </div>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Development-only fixtures. Each lab renders the same production
            components used in the app—edit one source file to change both.
          </p>
        </header>

        <ul className="space-y-3">
          {labs.map((lab) => {
            const Icon = lab.icon;
            return (
              <li key={lab.href}>
                <Link
                  href={lab.href}
                  className="flex gap-3 rounded-xl border border-zinc-200 bg-white p-4 transition-colors hover:border-zinc-300 hover:bg-zinc-50/80 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:border-zinc-600 dark:hover:bg-zinc-900/80"
                >
                  <Icon
                    className="mt-0.5 size-5 shrink-0 text-[#4873c7]"
                    aria-hidden
                  />
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {lab.title}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                      {lab.description}
                    </p>
                    <p className="mt-2 font-mono text-[10px] text-zinc-400 dark:text-zinc-500">
                      {lab.source}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}