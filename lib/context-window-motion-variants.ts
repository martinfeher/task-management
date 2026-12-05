export type ContextWindowMotionVariantId = "scale" | "blur" | "fade";

export type ContextWindowMotionVariant = {
  id: ContextWindowMotionVariantId;
  name: string;
  openMs: number;
  closeMs: number;
  ease: string;
  note: string;
};

/** Date/time context window in production: scale open, blur close. */
export const TASK_DATE_PICKER_CONTEXT_WINDOW_MOTION = {
  openMs: 40,
  closeMs: 300,
} as const;

export const CONTEXT_WINDOW_MOTION_VARIANTS: ContextWindowMotionVariant[] = [
  {
    id: "scale",
    name: "Scale & Fade",
    openMs: 40,
    closeMs: 30,
    ease: "ease-out-quint",
    note: "Grows from the trigger corner. The safe, native-feeling default.",
  },
  {
    id: "blur",
    name: "Focus Blur",
    openMs: 50,
    closeMs: 80,
    ease: "ease-out-quint",
    note: "Sharpens into focus. Soft and premium, works on glassy UIs.",
  },
  {
    id: "fade",
    name: "Instant Fade",
    openMs: 30,
    closeMs: 80,
    ease: "linear",
    note: "Opacity only. For power users who want zero perceived lag.",
  },
];