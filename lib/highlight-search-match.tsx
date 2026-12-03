"use client";

import type { ReactNode } from "react";

/** Query matches in the search modal results list (left pane). */
export const SEARCH_MODAL_HIGHLIGHT_CLASS =
  "rounded-[2px] bg-[#8282A0]/25 text-[#444444] dark:bg-[#9494A2]/20 dark:text-[#adadba]";

/** Content snippet matches in the search modal results list (left pane). */
export const SEARCH_MODAL_LIST_CONTENT_HIGHLIGHT_CLASS =
  "rounded-[2px] bg-[#e2e2e6] text-[#444444] dark:bg-[#9494A2]/20 dark:text-[#adadba]";

/** Query matches in the search modal preview (right pane). */
export const SEARCH_MODAL_CONTEXT_HIGHLIGHT_CLASS =
  "rounded-[2px] bg-[#A5A5C6]/20 text-[#444444] dark:bg-[#787890]/25 dark:text-[#787890]";

export const CALENDAR_SIDEBAR_SEARCH_HIGHLIGHT_CLASS =
  "rounded-[2px] bg-zinc-200 dark:bg-zinc-600";

export function highlightSearchMatch(
  text: string,
  query: string,
  highlightClassName: string = SEARCH_MODAL_HIGHLIGHT_CLASS,
): ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return text;

  const lowerText = text.toLowerCase();
  const lowerQuery = trimmed.toLowerCase();
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let matchIndex = lowerText.indexOf(lowerQuery, lastIndex);

  while (matchIndex !== -1) {
    if (matchIndex > lastIndex) {
      parts.push(text.slice(lastIndex, matchIndex));
    }

    parts.push(
      <span
        key={matchIndex}
        className={highlightClassName}
      >
        {text.slice(matchIndex, matchIndex + lowerQuery.length)}
      </span>,
    );

    lastIndex = matchIndex + lowerQuery.length;
    matchIndex = lowerText.indexOf(lowerQuery, lastIndex);
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}
