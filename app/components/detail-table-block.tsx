"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDownNarrowWide,
  ArrowUpNarrowWide,
  Columns2,
  Filter,
  Minus,
  Plus,
  Rows2,
} from "lucide-react";
import { sanitizePastedHtml } from "./detail-paste";
import {
  readDetailTableFromHost,
  writeDetailTableToHost,
  type DetailTableColumn,
  type DetailTableModel,
} from "@/lib/detail-table-model";

type DetailTableHostProps = {
  host: HTMLElement;
  onDirty: () => void;
};

type SortState = {
  columnId: string;
  direction: "asc" | "desc";
} | null;

function createColumnId() {
  return crypto.randomUUID?.() ?? `col-${Date.now()}`;
}

function createRowId() {
  return crypto.randomUUID?.() ?? `row-${Date.now()}`;
}

function plainTextFromHtml(html: string) {
  const temp = document.createElement("div");
  temp.innerHTML = sanitizePastedHtml(html);
  return (temp.textContent ?? "").replace(/\u00a0/g, " ");
}

function compareCellValues(left: string, right: string) {
  return left.localeCompare(right, undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

function DetailTableEditor({
  host,
  onDirty,
}: {
  host: HTMLElement;
  onDirty: () => void;
}) {
  const [model, setModel] = useState<DetailTableModel>(() =>
    readDetailTableFromHost(host),
  );
  const [sort, setSort] = useState<SortState>(null);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [openFilterColumnId, setOpenFilterColumnId] = useState<string | null>(
    null,
  );
  const [selectedRowIndex, setSelectedRowIndex] = useState(0);
  const [selectedColIndex, setSelectedColIndex] = useState(0);

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setModel(readDetailTableFromHost(host));
    });
    observer.observe(host, {
      attributes: true,
      attributeFilter: ["data-table"],
    });
    return () => observer.disconnect();
  }, [host]);

  const commit = useCallback(
    (next: DetailTableModel) => {
      setModel(next);
      writeDetailTableToHost(host, next);
      onDirty();
    },
    [host, onDirty],
  );

  const displayRows = useMemo(() => {
    const matches = model.rows
      .map((row, rowIndex) => ({ row, rowIndex }))
      .filter(({ row }) =>
        model.columns.every((column) => {
          const filter = (filters[column.id] ?? "").trim().toLowerCase();
          if (!filter) return true;
          const value = (row.cells[column.id] ?? "").toLowerCase();
          return value.includes(filter);
        }),
      );

    if (!sort) return matches;

    const sorted = [...matches];
    sorted.sort((left, right) => {
      const valueA = left.row.cells[sort.columnId] ?? "";
      const valueB = right.row.cells[sort.columnId] ?? "";
      const result = compareCellValues(valueA, valueB);
      return sort.direction === "asc" ? result : -result;
    });
    return sorted;
  }, [filters, model.columns, model.rows, sort]);

  const toggleSort = (columnId: string) => {
    setSort((current) => {
      if (!current || current.columnId !== columnId) {
        return { columnId, direction: "asc" };
      }
      if (current.direction === "asc") {
        return { columnId, direction: "desc" };
      }
      return null;
    });
  };

  const addRow = () => {
    const cells: Record<string, string> = {};
    for (const column of model.columns) cells[column.id] = "";
    commit({
      ...model,
      rows: [...model.rows, { id: createRowId(), cells }],
    });
  };

  const addColumn = () => {
    const column: DetailTableColumn = {
      id: createColumnId(),
      label: `Col ${model.columns.length + 1}`,
      type: "text",
    };
    commit({
      ...model,
      columns: [...model.columns, column],
      rows: model.rows.map((row) => ({
        ...row,
        cells: { ...row.cells, [column.id]: "" },
      })),
    });
  };

  const removeRow = () => {
    if (model.rows.length <= 1) return;
    const sourceIndex = selectedRowIndex;
    commit({
      ...model,
      rows: model.rows.filter((_, index) => index !== sourceIndex),
    });
    setSelectedRowIndex((index) => Math.max(0, index - 1));
  };

  const removeColumn = () => {
    if (model.columns.length <= 1) return;
    const removeId = model.columns[selectedColIndex]?.id;
    if (!removeId) return;
    commit({
      ...model,
      columns: model.columns.filter((column) => column.id !== removeId),
      rows: model.rows.map((row) => {
        const cells = { ...row.cells };
        delete cells[removeId];
        return { ...row, cells };
      }),
    });
    setSelectedColIndex((index) => Math.max(0, index - 1));
  };

  const updateHeader = (columnId: string, label: string) => {
    commit({
      ...model,
      columns: model.columns.map((column) =>
        column.id === columnId ? { ...column, label } : column,
      ),
    });
  };

  const showHeaderRow = model.columns.some(
    (column) => column.label.trim().length > 0,
  );

  const updateCell = (rowIndex: number, columnId: string, value: string) => {
    commit({
      ...model,
      rows: model.rows.map((row, index) =>
        index === rowIndex
          ? { ...row, cells: { ...row.cells, [columnId]: value } }
          : row,
      ),
    });
  };

  const patchCellsFromGrid = (
    startRowIndex: number,
    startColIndex: number,
    grid: string[][],
  ) => {
    const next = JSON.parse(JSON.stringify(model)) as DetailTableModel;
    for (let rowOffset = 0; rowOffset < grid.length; rowOffset += 1) {
      const targetRow = startRowIndex + rowOffset;
      while (targetRow >= next.rows.length) {
        const cells: Record<string, string> = {};
        for (const col of next.columns) cells[col.id] = "";
        next.rows.push({ id: createRowId(), cells });
      }
      const patchRow = grid[rowOffset] ?? [];
      for (let colOffset = 0; colOffset < patchRow.length; colOffset += 1) {
        const targetCol = startColIndex + colOffset;
        while (targetCol >= next.columns.length) {
          const id = createColumnId();
          next.columns.push({
            id,
            label: `Col ${next.columns.length + 1}`,
            type: "text",
          });
          for (const row of next.rows) row.cells[id] = "";
        }
        const column = next.columns[targetCol];
        if (!column) continue;
        next.rows[targetRow]!.cells[column.id] = patchRow[colOffset] ?? "";
      }
    }
    commit(next);
  };

  return (
    <div className="detail-table-editor group/table">
      <div className="detail-table-toolbar">
        <button type="button" className="detail-table-tool" onClick={addRow} title="Add row">
          <Rows2 size={13} />
          <Plus size={11} />
        </button>
        <button
          type="button"
          className="detail-table-tool"
          onClick={removeRow}
          title="Remove row"
        >
          <Rows2 size={13} />
          <Minus size={11} />
        </button>
        <button
          type="button"
          className="detail-table-tool"
          onClick={addColumn}
          title="Add column"
        >
          <Columns2 size={13} />
          <Plus size={11} />
        </button>
        <button
          type="button"
          className="detail-table-tool"
          onClick={removeColumn}
          title="Remove column"
        >
          <Columns2 size={13} />
          <Minus size={11} />
        </button>
      </div>

      <div className="detail-table-scroll">
        <table className="detail-table-grid">
          {showHeaderRow ? (
          <thead>
            <tr>
              {model.columns.map((column, columnIndex) => {
                const sorted =
                  sort?.columnId === column.id ? sort.direction : null;
                const filterValue = filters[column.id] ?? "";
                const isFilterOpen = openFilterColumnId === column.id;
                return (
                  <th
                    key={column.id}
                    className={`detail-table-header-cell${sorted ? " detail-table-header-cell--sorted" : ""}`}
                  >
                    <div className="detail-table-header-inner">
                      <button
                        type="button"
                        className="detail-table-sort-trigger"
                        onClick={() => toggleSort(column.id)}
                        title="Sort column"
                      >
                        <HeaderTitle
                          value={column.label}
                          onChange={(value) => updateHeader(column.id, value)}
                        />
                        {sorted === "asc" ? (
                          <ArrowUpNarrowWide size={11} />
                        ) : sorted === "desc" ? (
                          <ArrowDownNarrowWide size={11} />
                        ) : (
                          <span className="detail-table-sort-idle" />
                        )}
                      </button>
                      <button
                        type="button"
                        className={`detail-table-filter-trigger${filterValue || isFilterOpen ? " detail-table-filter-trigger--active" : ""}`}
                        onClick={() =>
                          setOpenFilterColumnId((current) =>
                            current === column.id ? null : column.id,
                          )
                        }
                        title="Filter column"
                      >
                        <Filter size={11} />
                      </button>
                    </div>
                    {isFilterOpen ? (
                      <input
                        className="detail-table-filter-input"
                        value={filterValue}
                        placeholder="Filter…"
                        onChange={(event) =>
                          setFilters((current) => ({
                            ...current,
                            [column.id]: event.target.value,
                          }))
                        }
                      />
                    ) : null}
                  </th>
                );
              })}
            </tr>
          </thead>
          ) : null}
          <tbody>
            {displayRows.map(({ row, rowIndex }) => (
              <tr key={row.id}>
                {model.columns.map((column, columnIndex) => (
                  <td key={column.id} className="detail-table-body-cell">
                    <ReferenceCell
                      value={row.cells[column.id] ?? ""}
                      isSelected={
                        rowIndex === selectedRowIndex &&
                        columnIndex === selectedColIndex
                      }
                      onFocus={() => {
                        setSelectedRowIndex(rowIndex);
                        setSelectedColIndex(columnIndex);
                      }}
                      onChange={(value) => updateCell(rowIndex, column.id, value)}
                      onNavigate={(direction) => {
                        const rowCount = model.rows.length;
                        const colCount = model.columns.length;
                        if (direction === "down") {
                          setSelectedRowIndex((current) =>
                            Math.min(rowCount - 1, current + 1),
                          );
                        } else if (direction === "up") {
                          setSelectedRowIndex((current) => Math.max(0, current - 1));
                        } else if (direction === "right") {
                          setSelectedColIndex((current) =>
                            Math.min(colCount - 1, current + 1),
                          );
                        } else if (direction === "left") {
                          setSelectedColIndex((current) => Math.max(0, current - 1));
                        }
                      }}
                      onPasteGrid={(patch) =>
                        patchCellsFromGrid(rowIndex, columnIndex, patch)
                      }
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function HeaderTitle({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <span
      className="detail-table-header-title"
      contentEditable
      suppressContentEditableWarning
      onBlur={(event) => onChange(event.currentTarget.textContent ?? "")}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
        event.stopPropagation();
      }}
    >
      {value}
    </span>
  );
}

function ReferenceCell({
  value,
  isSelected,
  onFocus,
  onChange,
  onNavigate,
  onPasteGrid,
}: {
  value: string;
  isSelected: boolean;
  onFocus: () => void;
  onChange: (value: string) => void;
  onNavigate: (direction: "up" | "down" | "left" | "right") => void;
  onPasteGrid: (rows: string[][]) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isSelected) {
      ref.current?.focus();
    }
  }, [isSelected]);

  return (
    <div
      ref={ref}
      className="detail-table-cell-input"
      contentEditable
      suppressContentEditableWarning
      data-detail-table-cell="true"
      onFocus={onFocus}
      onInput={(event) => onChange(event.currentTarget.textContent ?? "")}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Tab") {
          event.preventDefault();
          onNavigate(event.shiftKey ? "left" : "right");
        } else if (event.key === "Enter") {
          event.preventDefault();
          onNavigate(event.shiftKey ? "up" : "down");
        } else if (event.key === "ArrowDown") {
          event.preventDefault();
          onNavigate("down");
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          onNavigate("up");
        }
      }}
      onPaste={(event) => {
        event.stopPropagation();
        const plain = event.clipboardData.getData("text/plain");
        const html = event.clipboardData.getData("text/html");
        if (plain.includes("\n") || plain.includes("\t")) {
          event.preventDefault();
          const grid = plain
            .replace(/\r\n/g, "\n")
            .replace(/\r/g, "\n")
            .split("\n")
            .filter((line) => line.length > 0)
            .map((line) => line.split("\t"));
          onPasteGrid(grid);
          return;
        }
        if (html.trim()) {
          event.preventDefault();
          onChange(plainTextFromHtml(html));
        }
      }}
    >
      {value}
    </div>
  );
}

export function DetailTableHost({ host, onDirty }: DetailTableHostProps) {
  return createPortal(<DetailTableEditor host={host} onDirty={onDirty} />, host);
}

export function listDetailTableHosts(
  editor: HTMLElement,
): Array<{ key: string; host: HTMLElement }> {
  return Array.from(editor.querySelectorAll(".detail-table-block"))
    .filter((node): node is HTMLElement => node instanceof HTMLElement)
    .map((host) => {
      const line = host.closest(".detail-line");
      const key =
        line instanceof HTMLElement && line.dataset.lineId
          ? line.dataset.lineId
          : host.getAttribute("data-table")?.slice(0, 32) ?? String(Math.random());
      return { key, host };
    });
}