export type ContextWindowMotionVariantId = "scale" | "blur" | "fade";

export type ContextWindowMotionVariant = {
  id: ContextWindowMotionVariantId;
  name: string;
  openMs: number;
  closeMs: number;
  ease: string;
  note: string;
};

export const CONTEXT_WINDOW_MOTION_VARIANTS: ContextWindowMotionVariant[] = [
  {
    id: "scale",
    name: "Scale & Fade",
    openMs: 160,
    closeMs: 110,
    ease: "ease-out-quint",
    note: "Grows from the trigger corner. The safe, native-feeling default.",
  },
  {
    id: "blur",
    name: "Focus Blur",
    openMs: 200,
    closeMs: 130,
    ease: "ease-out-quint",
    note: "Sharpens into focus. Soft and premium, works on glassy UIs.",
  },
  {
    id: "fade",
    name: "Instant Fade",
    openMs: 100,
    closeMs: 80,
    ease: "linear",
    note: "Opacity only. For power users who want zero perceived lag.",
  },
];