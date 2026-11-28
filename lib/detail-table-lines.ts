import {
  createDefaultDetailTable,
  DETAIL_TABLE_BLOCK_CLASS,
  DETAIL_TABLE_SCHEMA_VERSION,
  encodeDetailTableAttribute,
  readDetailTableFromHost,
  writeDetailTableToHost,
  type DetailTableModel,
} from "./detail-table-model";

export const DETAIL_TABLE_LINE_TYPE = "table";

export function isTableLine(line: HTMLElement | null) {
  return line?.dataset.lineType === DETAIL_TABLE_LINE_TYPE;
}

export function createDetailTableBlockElement(
  model: DetailTableModel = createDefaultDetailTable(),
) {
  const host = document.createElement("div");
  host.className = DETAIL_TABLE_BLOCK_CLASS;
  host.contentEditable = "false";
  host.dataset.detailTableVersion = String(DETAIL_TABLE_SCHEMA_VERSION);
  host.setAttribute("data-table", encodeDetailTableAttribute(model));
  return host;
}

export function createDetailTableLineElement(
  model: DetailTableModel = createDefaultDetailTable(),
) {
  const line = document.createElement("div");
  line.className = "detail-line";
  line.dataset.lineType = DETAIL_TABLE_LINE_TYPE;
  line.appendChild(createDetailTableBlockElement(model));
  return line;
}

export function ensureDetailTableBlockInLine(line: HTMLElement) {
  if (!isTableLine(line)) return null;

  let host = line.querySelector(`.${DETAIL_TABLE_BLOCK_CLASS}`);
  if (!(host instanceof HTMLElement)) {
    host = createDetailTableBlockElement();
    line.replaceChildren(host);
    return host;
  }

  if (!host.getAttribute("data-table")) {
    writeDetailTableToHost(host, createDefaultDetailTable());
  }

  return host;
}

export function normalizeDetailTableLines(editor: HTMLElement) {
  for (const line of editor.querySelectorAll(".detail-line")) {
    if (!(line instanceof HTMLElement)) continue;
    if (line.dataset.lineType !== DETAIL_TABLE_LINE_TYPE) continue;
    ensureDetailTableBlockInLine(line);
  }

  for (const host of editor.querySelectorAll(`.${DETAIL_TABLE_BLOCK_CLASS}`)) {
    if (!(host instanceof HTMLElement)) continue;
    const line = host.closest(".detail-line");
    if (!(line instanceof HTMLElement)) {
      const wrapper = document.createElement("div");
      wrapper.className = "detail-line";
      wrapper.dataset.lineType = DETAIL_TABLE_LINE_TYPE;
      host.replaceWith(wrapper);
      wrapper.appendChild(host);
      continue;
    }
    line.dataset.lineType = DETAIL_TABLE_LINE_TYPE;
    const model = readDetailTableFromHost(host);
    writeDetailTableToHost(host, model);
  }
}

export function getDetailTableHosts(
  editor: HTMLElement,
): Array<{ lineId: string; host: HTMLElement }> {
  const results: Array<{ lineId: string; host: HTMLElement }> = [];
  for (const host of editor.querySelectorAll(`.${DETAIL_TABLE_BLOCK_CLASS}`)) {
    if (!(host instanceof HTMLElement)) continue;
    const line = host.closest(".detail-line");
    if (!(line instanceof HTMLElement)) continue;
    if (!line.dataset.lineId) {
      line.dataset.lineId = crypto.randomUUID?.() ?? `line-${Date.now()}`;
    }
    results.push({ lineId: line.dataset.lineId, host });
  }
  return results;
}
