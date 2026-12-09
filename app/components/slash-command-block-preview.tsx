"use client";

import type { LineBlockType } from "./detail-lines";

export type SlashCommandPreviewBlockType = Extract<
  LineBlockType,
  "h1" | "h2" | "h3" | "bullet" | "numbered" | "checklist" | "code"
>;

const SLASH_COMMAND_PREVIEW_BLOCK_TYPES = new Set<SlashCommandPreviewBlockType>([
  "h1",
  "h2",
  "h3",
  "bullet",
  "numbered",
  "checklist",
  "code",
]);

export function isSlashCommandPreviewBlockType(
  type: LineBlockType,
): type is SlashCommandPreviewBlockType {
  return SLASH_COMMAND_PREVIEW_BLOCK_TYPES.has(
    type as SlashCommandPreviewBlockType,
  );
}

const PREVIEW_CAPTIONS: Record<SlashCommandPreviewBlockType, string> = {
  h1: "Large section heading",
  h2: "Medium section heading",
  h3: "Small section heading",
  bullet: "Bulleted list",
  numbered: "Numbered list",
  checklist: "Checklist",
  code: "Code",
};

const SLASH_COMMAND_MENU_ROW_HEIGHT = 36;
const SLASH_COMMAND_MENU_SEPARATOR_HEIGHT = 9;
const TEXT_BLOCK_OPTION_COUNT = 4;

/** Fixed height for the sample editor area in the slash-command hover preview. */
export const SLASH_COMMAND_PREVIEW_CONTENT_HEIGHT_PX = 125;

export function getSlashCommandPreviewTopOffset(
  selectedIndex: number,
  options: Array<{ kind: "block" | "link" }>,
  showSeparators: boolean,
) {
  let offset = 0;

  for (let index = 0; index < selectedIndex; index += 1) {
    offset += SLASH_COMMAND_MENU_ROW_HEIGHT;

    if (!showSeparators) continue;

    if (index === TEXT_BLOCK_OPTION_COUNT - 1) {
      offset += SLASH_COMMAND_MENU_SEPARATOR_HEIGHT;
    }

    if (
      options[index + 1]?.kind === "link" &&
      options.some((option) => option.kind === "block")
    ) {
      offset += SLASH_COMMAND_MENU_SEPARATOR_HEIGHT;
    }
  }

  return offset;
}

function PreviewEditorContent({ type }: { type: SlashCommandPreviewBlockType }) {
  switch (type) {
    case "h1":
      return (
        <>
          <div
            className="detail-line font-bold leading-tight text-[#4B4B4B] dark:text-[#F5F5F5]"
            data-line-type="h1"
          >
            Project roadmap
          </div>
          <div className="detail-line text-[#555555] dark:text-zinc-300" data-line-type="text">
            Plan goals and milestones for the quarter.
          </div>
        </>
      );
    case "h2":
      return (
        <>
          <div
            className="detail-line font-semibold leading-tight text-[#4B4B4B] dark:text-[#F5F5F5]"
            data-line-type="h2"
          >
            Our values
          </div>
          <div className="detail-line pl-1 text-[#555555] dark:text-zinc-300" data-line-type="bullet">
            Ownership
          </div>
          <div className="detail-line pl-1 text-[#555555] dark:text-zinc-300" data-line-type="bullet">
            Altruism
          </div>
          <div className="detail-line pl-1 text-[#555555] dark:text-zinc-300" data-line-type="bullet">
            Craftsmanship
          </div>
        </>
      );
    case "h3":
      return (
        <>
          <div
            className="detail-line font-semibold leading-tight text-[#4B4B4B] dark:text-[#F5F5F5]"
            data-line-type="h3"
          >
            Key milestones
          </div>
          <div className="detail-line pl-1 text-[#555555] dark:text-zinc-300" data-line-type="bullet">
            Launch beta
          </div>
          <div className="detail-line pl-1 text-[#555555] dark:text-zinc-300" data-line-type="bullet">
            Gather feedback
          </div>
        </>
      );
    case "bullet":
      return (
        <>
          <div className="detail-line pl-1 text-[#555555] dark:text-zinc-300" data-line-type="bullet">
            First item
          </div>
          <div className="detail-line pl-1 text-[#555555] dark:text-zinc-300" data-line-type="bullet">
            Second item
          </div>
          <div className="detail-line pl-1 text-[#555555] dark:text-zinc-300" data-line-type="bullet">
            Third item
          </div>
        </>
      );
    case "numbered":
      return (
        <>
          <div
            className="detail-line pl-1 text-[#555555] dark:text-zinc-300"
            data-line-type="numbered"
            data-list-number="1"
          >
            First item
          </div>
          <div
            className="detail-line pl-1 text-[#555555] dark:text-zinc-300"
            data-line-type="numbered"
            data-list-number="2"
          >
            Second item
          </div>
          <div
            className="detail-line pl-1 text-[#555555] dark:text-zinc-300"
            data-line-type="numbered"
            data-list-number="3"
          >
            Third item
          </div>
        </>
      );
    case "checklist":
      return (
        <>
          <div
            className="detail-line pl-1 text-[#7f7f7f] dark:text-zinc-300"
            data-line-type="checklist"
          >
            <span className="detail-checklist-text">Task one</span>
          </div>
          <div
            className="detail-line pl-1 text-[#7f7f7f] dark:text-zinc-300"
            data-line-type="checklist"
          >
            <span className="detail-checklist-text">Task two</span>
          </div>
          <div
            className="detail-line pl-1 text-[#7f7f7f] dark:text-zinc-300"
            data-line-type="checklist"
          >
            <span className="detail-checklist-text">Task three</span>
          </div>
        </>
      );
    case "code":
      return (
        <>
          <div className="detail-line" data-line-type="code">
            {`const greet = (name) => {`}
          </div>
          <div className="detail-line" data-line-type="code">
            {`  return \`Hello, \${name}\`;`}
          </div>
          <div className="detail-line" data-line-type="code">
            {`};`}
          </div>
        </>
      );
    default:
      return null;
  }
}

export function SlashCommandBlockPreview({
  type,
}: {
  type: SlashCommandPreviewBlockType;
}) {
  return (
    <div
      aria-hidden="true"
      className="w-[196px] shrink-0 overflow-hidden rounded-[14px] border-1 border-slate-800 bg-slate-700 px-[8px] pt-[7px] pb-1.5 shadow-[0_10px_28px_rgba(0,0,0,0.22)] dark:border-zinc-600"
    >
      <div
        className="box-border overflow-hidden rounded-[10px] bg-white dark:bg-zinc-950"
        style={{ height: SLASH_COMMAND_PREVIEW_CONTENT_HEIGHT_PX }}
      >
        <div
          className="task-details-editor pointer-events-none box-border h-full overflow-hidden border-0 bg-transparent py-[5px] px-[8px]! text-[13px] leading-snug [&_.detail-line[data-line-type=code]]:text-[11px] [&_.detail-line[data-line-type=code]]:leading-[15px] [&_.detail-line[data-line-type=h1]]:text-[18px] [&_.detail-line[data-line-type=h1]]:leading-[22px] [&_.detail-line[data-line-type=h2]]:text-[15px] [&_.detail-line[data-line-type=h2]]:leading-[19px] [&_.detail-line[data-line-type=h3]]:text-[14px] [&_.detail-line[data-line-type=h3]]:leading-[18px] [&_.detail-line[data-line-type=bullet]]:leading-[18px] [&_.detail-line[data-line-type=numbered]]:leading-[18px] [&_.detail-line[data-line-type=checklist]]:leading-[18px]"
        >
          <PreviewEditorContent type={type} />
        </div>
      </div>
      <p className="mb-0 mt-0 pb-0.5 pl-[7px] pr-0 pt-1.5 text-[11px] leading-tight text-white">
        {PREVIEW_CAPTIONS[type]}
      </p>
    </div>
  );
}
