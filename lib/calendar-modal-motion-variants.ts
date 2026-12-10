export type CalendarModalMotionVariantId =
  | "scale"
  | "spring"
  | "blur"
  | "slide"
  | "origin"
  | "fold";

export type CalendarModalMotionVariant = {
  id: CalendarModalMotionVariantId;
  name: string;
  openMs: number;
  closeMs: number;
  note: string;
};

/** Defaults from external_data/modal window motion (Lovable prototype). */
export const CALENDAR_MODAL_MOTION_VARIANTS: CalendarModalMotionVariant[] = [
  {
    id: "scale",
    name: "Scale & Fade",
    openMs: 200,
    closeMs: 150,
    note: "Quiet default. Grows from center with a soft ease.",
  },
  {
    id: "spring",
    name: "Spring Pop",
    openMs: 520,
    closeMs: 160,
    note: "Small overshoot on open, feels lively.",
  },
  {
    id: "blur",
    name: "Focus Blur",
    openMs: 320,
    closeMs: 200,
    note: "Page blurs; modal sharpens into focus.",
  },
  {
    id: "slide",
    name: "Slide Up",
    openMs: 280,
    closeMs: 180,
    note: "Rises gently, good for quick-add forms.",
  },
  {
    id: "origin",
    name: "Origin Zoom",
    openMs: 300,
    closeMs: 180,
    note: "Grows out of the calendar event you clicked.",
  },
  {
    id: "fold",
    name: "Fold Down",
    openMs: 340,
    closeMs: 180,
    note: "Unfolds from the top like a sheet.",
  },
];