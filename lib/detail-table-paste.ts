import {
  DETAIL_TABLE_CLIPBOARD_ATTR,
  detailTableModelFromGrid,
  normalizeDetailTableModel,
  type DetailTableModel,
} from "./detail-table-model";

export function clipboardHtmlContainsTable(html: string) {
  return /<table\b/i.test(html);
}

export function isDetailTableClipboardHtml(html: string) {
  return html.includes(DETAIL_TABLE_CLIPBOARD_ATTR);
}

function cellTextFromElement(cell: Element) {
  return (cell.textContent ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function detailTableFromHtmlTable(html: string): DetailTableModel | null {
  if (!clipboardHtmlContainsTable(html)) return null;

  const doc = new DOMParser().parseFromString(html, "text/html");
  const table = doc.querySelector("table");
  if (!table) return null;

  const headerCells = Array.from(table.querySelectorAll("tr")).flatMap((row, rowIndex) => {
    if (rowIndex > 0) return [];
    const cells = Array.from(row.querySelectorAll("th, td"));
    return cells.length > 0 ? cells : [];
  });

  const headers =
    headerCells.length > 0
      ? headerCells.map((cell) => cellTextFromElement(cell))
      : [];

  const bodyRows = Array.from(table.querySelectorAll("tr"));
  const dataRows =
    headerCells.length > 0 && table.querySelector("th")
      ? bodyRows.slice(1)
      : bodyRows;

  const grid = dataRows
    .map((row) =>
      Array.from(row.querySelectorAll("th, td")).map((cell) =>
        cellTextFromElement(cell),
      ),
    )
    .filter((row) => row.some((cell) => cell.length > 0));

  if (grid.length === 0 && headers.length === 0) return null;

  return detailTableModelFromGrid(headers, grid);
}

export function detailTableFromTsv(text: string): DetailTableModel | null {
  const lines = text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .filter((line) => line.length > 0);

  if (lines.length === 0) return null;

  const rows = lines.map((line) => line.split("\t"));
  const looksLikeTsv = rows.some((cells) => cells.length > 1);
  if (!looksLikeTsv) return null;

  const [firstRow, ...rest] = rows;
  const headerLooksLikeLabels =
    firstRow.length > 1 &&
    rest.length > 0 &&
    firstRow.every((cell) => cell.trim().length > 0);

  if (headerLooksLikeLabels) {
    return detailTableModelFromGrid(firstRow, rest);
  }

  return detailTableModelFromGrid([], rows);
}

export function parseDetailTableFromClipboard(
  html: string,
  plainText: string,
): DetailTableModel | null {
  const trimmedHtml = html.trim();
  const trimmedText = plainText.trim();

  if (trimmedHtml && isDetailTableClipboardHtml(trimmedHtml)) {
    const doc = new DOMParser().parseFromString(trimmedHtml, "text/html");
    const block = doc.querySelector(`[${DETAIL_TABLE_CLIPBOARD_ATTR}]`);
    const payload = block?.getAttribute("data-table");
    if (payload) {
      try {
        const parsed = JSON.parse(
          payload.startsWith("%") ? decodeURIComponent(payload) : payload,
        );
        return normalizeDetailTableModel(parsed);
      } catch {
        // Fall through to HTML/TSV parsing.
      }
    }
  }

  if (trimmedHtml && clipboardHtmlContainsTable(trimmedHtml)) {
    const fromHtml = detailTableFromHtmlTable(trimmedHtml);
    if (fromHtml) return fromHtml;
  }

  if (trimmedText) {
    return detailTableFromTsv(trimmedText);
  }

  return null;
}