"use client";

import { useState } from "react";

const MAX_VISIBLE_THUMBS = 3;

/** Default in globals.css is 20px; list rows use 20% smaller previews. */
const TASK_LIST_IMAGE_THUMB_SIZE_PX = 20;

type TaskListImageThumbsProps = {
  srcs: string[];
  className?: string;
  style?: React.CSSProperties;
  /** Selected / keyboard-focused row: preview chrome only (no extra size). */
  active?: boolean;
  /** Search modal: +1px scale and pulse centered on each thumb, not the whole strip. */
  searchModalPreview?: boolean;
};

/** Small stacked previews shown in a task list row when the task content has images. */
export function TaskListImageThumbs({
  srcs,
  className = "",
  style,
  active = false,
  searchModalPreview = false,
}: TaskListImageThumbsProps) {
  const [failedSrcs, setFailedSrcs] = useState<Set<string>>(() => new Set());
  const availableSrcs = srcs.filter((src) => !failedSrcs.has(src));

  if (availableSrcs.length === 0) return null;

  const visible = availableSrcs.slice(0, MAX_VISIBLE_THUMBS);
  const extraCount = availableSrcs.length - visible.length;

  return (
    <span
      className={`task-list-image-thumbs flex shrink-0 items-center ${
        searchModalPreview ? "task-list-image-thumbs--search-modal" : ""
      } ${className}`}
      style={{
        ...style,
        ["--task-list-image-thumb-size" as string]: `${TASK_LIST_IMAGE_THUMB_SIZE_PX}px`,
      }}
      title={
        availableSrcs.length === 1
          ? "1 image"
          : `${availableSrcs.length} images`
      }
    >
      {visible.map((src, index) => {
        // eslint-disable-next-line @next/next/no-img-element -- user-uploaded task image URLs
        const thumb = (
          <img
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            onError={() =>
              setFailedSrcs((current) => new Set(current).add(src))
            }
            data-active={active ? "true" : undefined}
            className={`task-list-image-thumb shrink-0 rounded-[6px] bg-zinc-100 object-cover shadow-[0_3px_8px_rgba(0,0,0,0.01)] group-hover:shadow-none dark:bg-zinc-800 ${
              searchModalPreview || index === 0 ? "" : "-ml-2"
            }`}
          />
        );

        if (!searchModalPreview) {
          return (
            // eslint-disable-next-line @next/next/no-img-element -- user-uploaded task image URLs
            <img
              key={src}
              src={src}
              alt=""
              loading="lazy"
              decoding="async"
              draggable={false}
              onError={() =>
                setFailedSrcs((current) => new Set(current).add(src))
              }
              data-active={active ? "true" : undefined}
              className={`task-list-image-thumb shrink-0 rounded-[6px] bg-zinc-100 object-cover shadow-[0_3px_8px_rgba(0,0,0,0.01)] group-hover:shadow-none dark:bg-zinc-800 ${
                index > 0 ? "-ml-2" : ""
              }`}
            />
          );
        }

        return (
          <span
            key={src}
            className={`task-list-image-thumb-pulse-shell inline-flex shrink-0 ${
              index > 0 ? "-ml-2" : ""
            }`}
          >
            {thumb}
          </span>
        );
      })}
      {extraCount > 0 ? (
        <span className="task-list-image-thumb-overflow -ml-2 flex shrink-0 items-center justify-center rounded-[6px] bg-zinc-200 px-0.5 text-[10px] font-medium leading-none text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300">
          +{extraCount}
        </span>
      ) : null}
    </span>
  );
}