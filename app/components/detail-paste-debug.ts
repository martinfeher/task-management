/**
 * Opt-in paste routing diagnostics (task details editor).
 *
 * Enable in the browser console:
 *   localStorage.setItem("todolist.debugEditorPaste", "1")
 * Disable:
 *   localStorage.removeItem("todolist.debugEditorPaste")
 */

export function isEditorPasteDebugEnabled() {
  if (process.env.NODE_ENV !== "development") return false;
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem("todolist.debugEditorPaste") === "1";
  } catch {
    return false;
  }
}

export function logEditorPasteDebug(
  route: string,
  detail: Record<string, unknown>,
) {
  if (!isEditorPasteDebugEnabled()) return;
  console.info(`[detail-paste] ${route}`, detail);
}