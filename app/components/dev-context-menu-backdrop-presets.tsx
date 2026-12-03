"use client";

import type { ReactNode } from "react";

export type DevContextMenuBackdropId =
  | "white"
  | "listPanel"
  | "busyText"
  | "image"
  | "checkerboard"
  | "darkList";

export const DEV_CONTEXT_MENU_BACKDROP_TABS: {
  id: DevContextMenuBackdropId;
  label: string;
}[] = [
  { id: "white", label: "White" },
  { id: "listPanel", label: "List panel" },
  { id: "busyText", label: "Busy text" },
  { id: "image", label: "Image" },
  { id: "checkerboard", label: "Checkerboard" },
  { id: "darkList", label: "Dark list" },
];

const MOCK_TASK_LINES = [
  "summary changes in product roadmap…",
  "date and time context window…",
  "Prepare Q2 release notes",
  "Sync with design on checklist rows",
] as const;

export function DevContextMenuBackdrop({
  presetId,
  darkPreview,
  children,
}: {
  presetId: DevContextMenuBackdropId;
  darkPreview: boolean;
  children: ReactNode;
}) {
  const useDarkChrome =
    presetId === "darkList" || (darkPreview && presetId === "listPanel");

  const backdropClassName = (() => {
    switch (presetId) {
      case "white":
        return "bg-white";
      case "listPanel":
        return useDarkChrome
          ? "bg-zinc-950"
          : "bg-[#f8f9fb] border border-[#dfe3ea]";
      case "busyText":
        return useDarkChrome
          ? "bg-zinc-950 text-zinc-300"
          : "bg-[#f8f9fb] text-zinc-600";
      case "image":
        return "bg-[#c8d4e8]";
      case "checkerboard":
        return "dev-context-menu-backdrop-checkerboard";
      case "darkList":
        return "dark bg-zinc-950 text-zinc-300";
      default:
        return "bg-white";
    }
  })();

  const imageStyle =
    presetId === "image"
      ? {
          backgroundImage: [
            "linear-gradient(135deg, rgb(72 115 199 / 0.35), rgb(255 160 120 / 0.4))",
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='240' viewBox='0 0 320 240'%3E%3Crect fill='%236b8cce' width='320' height='240'/%3E%3Ccircle fill='%23f4a582' cx='220' cy='80' r='48'/%3E%3Cpath fill='%232d4a6f' d='M0 160 L120 100 L200 140 L320 90 L320 240 L0 240 Z'/%3E%3C/svg%3E\")",
          ].join(", "),
          backgroundSize: "cover, cover",
          backgroundPosition: "center, center",
        }
      : undefined;

  return (
    <div
      className={`relative min-h-[560px] overflow-hidden rounded-xl ${backdropClassName} ${
        presetId === "darkList" ? "dark" : ""
      }`}
      style={imageStyle}
    >
      {(presetId === "listPanel" || presetId === "darkList") && (
        <div className="space-y-1 px-3 py-3">
          {MOCK_TASK_LINES.map((line) => (
            <div
              key={line}
              className={`flex h-9 items-center rounded-lg px-2 text-sm ${
                useDarkChrome
                  ? "bg-zinc-900/60 text-zinc-400"
                  : "bg-white/80 text-zinc-600 shadow-sm"
              }`}
            >
              <span className="mr-2 size-3.5 shrink-0 rounded-full border border-zinc-300 dark:border-zinc-600" />
              <span className="truncate">{line}</span>
            </div>
          ))}
        </div>
      )}

      {presetId === "busyText" && (
        <div className="max-w-lg space-y-3 px-4 py-4 text-xs leading-relaxed">
          <p className="font-medium text-sm text-zinc-700 dark:text-zinc-200">
            Product · Today
          </p>
          <p>
            Lorem ipsum dolor sit amet, consectetur adipiscing elit. Task list
            context menu blur should keep controls readable over dense UI.
          </p>
          {MOCK_TASK_LINES.map((line) => (
            <p key={line} className="truncate border-b border-zinc-200/80 pb-1 dark:border-zinc-800">
              {line}
            </p>
          ))}
        </div>
      )}

      <div className="absolute left-8 top-16 pointer-events-auto">{children}</div>
    </div>
  );
}