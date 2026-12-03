"use client";

import Link from "next/link";
import { LuFlaskConical } from "react-icons/lu";

const isDevelopmentBuild = process.env.NODE_ENV === "development";

export function TemplateDevUiLabSection() {
  if (!isDevelopmentBuild) return null;

  return (
    <section className="mb-6">
      <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
        UI lab
      </h3>
      <p className="mb-2 px-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
        Pin-open date and time context windows (task list, details, calendar modal)
        without hovering production UI. Shared tokens live in{" "}
        <code className="text-[10px]">lib/task-date-picker-tokens.ts</code>.
      </p>
      <Link
        href="/dev/ui"
        target="_blank"
        rel="noopener noreferrer"
        className="flex w-full items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2.5 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-900/60"
      >
        <LuFlaskConical className="size-4 shrink-0 text-[#4873c7]" aria-hidden />
        Date &amp; time UI lab
      </Link>
    </section>
  );
}