"use client";

import Link from "next/link";
import { LuFlaskConical } from "react-icons/lu";

const isDevelopmentBuild = process.env.NODE_ENV === "development";

const labLinks = [
  {
    href: "/dev/ui",
    label: "UI lab index",
    detail: "All development fixtures",
  },
  {
    href: "/dev/ui/date-time",
    label: "Date & time",
    detail: "TaskDatePicker · lib/task-date-picker-tokens.ts",
  },
  {
    href: "/dev/ui/task-context-menu",
    label: "Task context menu",
    detail: "TaskRowContextMenu · lib/task-context-menu-colors.ts",
  },
] as const;

export function TemplateDevUiLabSection() {
  if (!isDevelopmentBuild) return null;

  return (
    <section className="mb-6">
      <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
        UI lab
      </h3>
      <p className="mb-2 px-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
        Open production components in isolation (date picker, list-row ⋮ menu).
        Styling changes in the source components appear here and in the app.
      </p>
      <ul className="space-y-1.5">
        {labLinks.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2.5 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-900/60"
            >
              <LuFlaskConical
                className="size-4 shrink-0 text-[#4873c7]"
                aria-hidden
              />
              <span className="min-w-0 flex-1 text-left">
                <span className="block">{item.label}</span>
                <span className="mt-0.5 block text-[10px] font-normal leading-snug text-zinc-500 dark:text-zinc-400">
                  {item.detail}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}