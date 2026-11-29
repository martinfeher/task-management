const LEGACY_TABLE_LINE_SELECTOR =
  '.detail-line[data-line-type="table"], .detail-line:has(.detail-table-block)';

/** Removes legacy detail-table blocks from an editor DOM tree (table support disabled). */
export function stripDetailTableLines(root: HTMLElement) {
  root.querySelectorAll(LEGACY_TABLE_LINE_SELECTOR).forEach((node) => {
    node.remove();
  });
  root.querySelectorAll(".detail-table-block").forEach((node) => {
    const line = node.closest(".detail-line");
    if (line instanceof HTMLElement) {
      line.remove();
    } else {
      node.remove();
    }
  });
  root
    .querySelectorAll(
      ".detail-table-editor, .detail-table-portal-root, .detail-table-handle-menu, table.detail-table-grid",
    )
    .forEach((node) => {
      node.remove();
    });
}

export function stripDetailTableLinesFromHtml(html: string): string {
  if (
    !html.includes("detail-table") &&
    !html.includes('data-line-type="table"')
  ) {
    return html;
  }
  if (typeof document === "undefined") return html;

  const container = document.createElement("div");
  container.innerHTML = html;
  stripDetailTableLines(container);
  return container.innerHTML;
}

export function prepareEditorHtmlForPersistence(root: HTMLElement) {
  stripDetailTableLines(root);
}