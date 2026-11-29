import type { CSSProperties } from "react";

export const TASK_LIST_TITLE_GRADIENT_STOPS = [
  { offset: "0%", color: "#24335E" },
  { offset: "50%", color: "#1a5f6b" },
  { offset: "100%", color: "#515164" },
] as const;

const taskListTitleGradientCss = `linear-gradient(90deg, ${TASK_LIST_TITLE_GRADIENT_STOPS.map(
  (stop) => `${stop.color} ${stop.offset}`,
).join(", ")})`;

export const taskListTitleGradientTextStyle: CSSProperties = {
  backgroundImage: taskListTitleGradientCss,
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  color: "transparent",
  WebkitTextFillColor: "transparent",
};