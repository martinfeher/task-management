export const DETAIL_TABLE_SCHEMA_VERSION = 1;
export const DETAIL_TABLE_BLOCK_CLASS = "detail-table-block";
export const DETAIL_TABLE_CLIPBOARD_ATTR = "data-todolist-detail-table";

export type DetailTableColumnType = "text" | "number";

export type DetailTableColumn = {
  id: string;
  label: string;
  type: DetailTableColumnType;
};

export type DetailTableRow = {
  id: string;
  cells: Record<string, string>;
};

export type DetailTableModel = {
  version: typeof DETAIL_TABLE_SCHEMA_VERSION;
  columns: DetailTableColumn[];
  rows: DetailTableRow[];
};

function createId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `tbl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function columnLabel(index: number) {
  return index < 26 ? String.fromCharCode(65 + index) : `Col ${index + 1}`;
}

export function createDefaultDetailTable(
  rowCount = 2,
  columnCount = 3,
): DetailTableModel {
  const columns: DetailTableColumn[] = Array.from(
    { length: Math.max(1, columnCount) },
    (_, index) => ({
      id: createId(),
      label: "",
      type: "text",
    }),
  );

  const rows: DetailTableRow[] = Array.from(
    { length: Math.max(1, rowCount) },
    () => {
      const cells: Record<string, string> = {};
      for (const column of columns) {
        cells[column.id] = "";
      }
      return { id: createId(), cells };
    },
  );

  return {
    version: DETAIL_TABLE_SCHEMA_VERSION,
    columns,
    rows,
  };
}

export function normalizeDetailTableModel(
  value: unknown,
): DetailTableModel | null {
  if (!value || typeof value !== "object") return null;

  const candidate = value as Partial<DetailTableModel>;
  if (candidate.version !== DETAIL_TABLE_SCHEMA_VERSION) return null;
  if (!Array.isArray(candidate.columns) || !Array.isArray(candidate.rows)) {
    return null;
  }

  const columns: DetailTableColumn[] = [];
  for (const rawColumn of candidate.columns) {
    if (!rawColumn || typeof rawColumn !== "object") continue;
    const column = rawColumn as Partial<DetailTableColumn>;
    if (!column.id || typeof column.id !== "string") continue;
    columns.push({
      id: column.id,
      label:
        typeof column.label === "string" && column.label.trim()
          ? column.label.trim()
          : columnLabel(columns.length),
      type: column.type === "number" ? "number" : "text",
    });
  }

  if (columns.length === 0) return null;

  const columnIds = new Set(columns.map((column) => column.id));
  const rows: DetailTableRow[] = [];

  for (const rawRow of candidate.rows) {
    if (!rawRow || typeof rawRow !== "object") continue;
    const row = rawRow as Partial<DetailTableRow>;
    if (!row.id || typeof row.id !== "string") continue;
    const cells: Record<string, string> = {};
    const rawCells =
      row.cells && typeof row.cells === "object" ? row.cells : {};
    for (const column of columns) {
      const value = (rawCells as Record<string, unknown>)[column.id];
      cells[column.id] =
        typeof value === "string"
          ? value
          : value == null
            ? ""
            : String(value);
    }
    rows.push({ id: row.id, cells });
  }

  if (rows.length === 0) {
    rows.push(
      ...createDefaultDetailTable(1, columns.length).rows.map((template) => ({
        id: createId(),
        cells: Object.fromEntries(
          columns.map((column) => [column.id, template.cells[column.id] ?? ""]),
        ),
      })),
    );
  }

  return {
    version: DETAIL_TABLE_SCHEMA_VERSION,
    columns,
    rows,
  };
}

export function encodeDetailTableAttribute(model: DetailTableModel) {
  return encodeURIComponent(JSON.stringify(model));
}

export function decodeDetailTableAttribute(encoded: string | null | undefined) {
  if (!encoded?.trim()) return null;
  try {
    const json = decodeURIComponent(encoded);
    const parsed = JSON.parse(json) as unknown;
    return normalizeDetailTableModel(parsed);
  } catch {
    try {
      const parsed = JSON.parse(encoded) as unknown;
      return normalizeDetailTableModel(parsed);
    } catch {
      return null;
    }
  }
}

export function writeDetailTableToHost(
  host: HTMLElement,
  model: DetailTableModel,
) {
  host.dataset.detailTableVersion = String(DETAIL_TABLE_SCHEMA_VERSION);
  host.setAttribute("data-table", encodeDetailTableAttribute(model));
}

export function readDetailTableFromHost(host: HTMLElement): DetailTableModel {
  return (
    decodeDetailTableAttribute(host.getAttribute("data-table")) ??
    createDefaultDetailTable()
  );
}

export function detailTableModelFromGrid(
  headers: string[],
  grid: string[][],
): DetailTableModel {
  const columnCount = Math.max(
    headers.length,
    ...grid.map((row) => row.length),
    1,
  );

  const columns: DetailTableColumn[] = Array.from(
    { length: columnCount },
    (_, index) => ({
      id: createId(),
      label:
        (headers[index] ?? "").trim() || columnLabel(index),
      type: "text",
    }),
  );

  const rows: DetailTableRow[] = grid.map((cells) => {
    const rowCells: Record<string, string> = {};
    columns.forEach((column, index) => {
      rowCells[column.id] = (cells[index] ?? "").trim();
    });
    return { id: createId(), cells: rowCells };
  });

  if (rows.length === 0) {
    rows.push(...createDefaultDetailTable(1, columnCount).rows);
  }

  return {
    version: DETAIL_TABLE_SCHEMA_VERSION,
    columns,
    rows,
  };
}