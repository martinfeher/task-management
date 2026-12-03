"use client";

import Link from "next/link";
import type { ReactNode } from "react";

export function DevUiLabShell({
  title,
  description,
  controls,
  children,
}: {
  title: string;
  description: ReactNode;
  controls?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh  px-4 py-8 bg-[#9e9e9e] text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-lg font-semibold">{title}</h1>
            <Link
              href="/dev/ui"
              className="text-xs font-medium text-[#4873c7] hover:underline"
            >
              UI lab index
            </Link>
            <Link
              href="/inbox"
              className="text-xs font-medium text-zinc-500 hover:text-zinc-700 hover:underline dark:text-zinc-400 dark:hover:text-zinc-200"
            >
              Back to app
            </Link>
          </div>
          <p className="max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
            {description}
          </p>
        </header>

        {controls ? (
          <section className="flex flex-wrap gap-4 rounded-lg border border-zinc-200 bg-white px-4 py-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
            {controls}
          </section>
        ) : null}

        {children}
      </div>
    </div>
  );
}

export function DevLabFixtureCard({
  title,
  description,
  propsNote,
  darkPreview,
  children,
  minHeightClass = "min-h-[420px]",
}: {
  title: string;
  description: string;
  propsNote: string;
  darkPreview: boolean;
  children: ReactNode;
  minHeightClass?: string;
}) {
  return (
    <section
      className={`rounded-xl border border-zinc-200 p-4 dark:border-zinc-700 ${
        darkPreview ? "dark bg-zinc-950" : "bg-white"
      }`}
    >
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
        {title}
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
        {description}
      </p>
      <p className="mt-2 font-mono text-[10px] leading-relaxed text-zinc-400 dark:text-zinc-500">
        {propsNote}
      </p>
      <div className={`mt-4 overflow-visible ${minHeightClass}`}>
        {children}
      </div>
    </section>
  );
}