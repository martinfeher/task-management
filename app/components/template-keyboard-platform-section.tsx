"use client";

import { useKeyboardPlatformOverride } from "@/lib/keyboard-platform-override-settings";
import {
  KEYBOARD_PLATFORM_OVERRIDE_OPTIONS,
  type KeyboardPlatformOverride,
} from "@/lib/keyboard-platform-override";

const isDevelopmentBuild = process.env.NODE_ENV === "development";

export function TemplateKeyboardPlatformSection() {
  const { override, setOverride } = useKeyboardPlatformOverride();

  if (!isDevelopmentBuild) return null;

  return (
    <section className="mb-6">
      <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
        Development
      </h3>
      <p className="mb-2 px-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
        Simulate keyboard shortcut labels and behavior for another platform.
        Affects the sidebar search hint (⌘K vs Ctrl+K) and related shortcuts
        while developing locally.
      </p>
      <label className="mb-1.5 block px-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
        Keyboard platform
      </label>
      <div
        className="space-y-1 rounded-lg border border-zinc-200 px-2 py-2 dark:border-zinc-700"
        role="radiogroup"
        aria-label="Keyboard platform override"
      >
        {KEYBOARD_PLATFORM_OVERRIDE_OPTIONS.map((option) => {
          const selected = override === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setOverride(option.value as KeyboardPlatformOverride)}
              className={`flex w-full flex-col items-start rounded-md px-2 py-1.5 text-left transition-colors cursor-pointer ${
                selected
                  ? "bg-[#4873c7]/10 ring-1 ring-[#4873c7]/40 dark:bg-[#4873c7]/20"
                  : "hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
              }`}
            >
              <span className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
                {option.label}
              </span>
              <span className="text-[10px] leading-snug text-zinc-500 dark:text-zinc-400">
                {option.description}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}