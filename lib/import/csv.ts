// Built-in CSV parsing for the fixed import templates (S-4, A3). No library: the templates are
// small and fixed, so a short RFC 4180 parser is enough. Safe in browser and server code.

export type CsvTable = { header: string[]; rows: string[][] };

export class CsvFormatError extends Error {}

/** Max rows in one import file. Keeps the all-or-nothing transaction short. */
export const MAX_IMPORT_ROWS = 500;

/**
 * Parses CSV text: commas, double-quoted fields, "" inside quotes, CRLF or LF line ends,
 * a leading byte-order mark (Excel adds one). Blank lines are skipped.
 */
export function parseCsv(text: string): CsvTable {
  const src = text.replace(/^﻿/, "");
  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let inQuotes = false;
  let i = 0;

  const endRecord = () => {
    record.push(field);
    field = "";
    if (!(record.length === 1 && record[0].trim() === "")) records.push(record);
    record = [];
  };

  while (i < src.length) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
      } else {
        field += ch;
      }
      i++;
      continue;
    }
    if (ch === '"' && field === "") inQuotes = true;
    else if (ch === ",") {
      record.push(field);
      field = "";
    } else if (ch === "\r") {
      if (src[i + 1] === "\n") i++;
      endRecord();
    } else if (ch === "\n") endRecord();
    else field += ch;
    i++;
  }
  if (inQuotes) throw new CsvFormatError("The file has a quote that is never closed. Re-save it from the template.");
  if (field !== "" || record.length > 0) endRecord();

  if (records.length === 0) throw new CsvFormatError("The file is empty.");
  const [header, ...rows] = records;
  return { header: header.map((h) => h.trim()), rows };
}

export type RowError = { row: number; messages: string[] };

/**
 * Checks the header matches the template exactly (same names, same order), then turns each
 * row into an object keyed by column. Row numbers count the header as row 1, like a spreadsheet.
 */
export function rowsToObjects(table: CsvTable, columns: readonly string[], alsoAccepted: readonly (readonly string[])[] = []) {
  const expected = columns.join(",");
  const header = table.header.join(",").toLowerCase();
  // Older templates stay importable (verticals plan, D7): the first accepted column set that matches wins.
  const match = [columns, ...alsoAccepted].find((set) => set.join(",").toLowerCase() === header);
  if (!match) {
    throw new CsvFormatError(`The columns don't match the template. Expected: ${expected}. Download the template and copy your rows into it.`);
  }
  columns = match;
  if (table.rows.length === 0) throw new CsvFormatError("The file has the header row but no data rows.");
  if (table.rows.length > MAX_IMPORT_ROWS) {
    throw new CsvFormatError(`The file has ${table.rows.length} rows. Import at most ${MAX_IMPORT_ROWS} at a time.`);
  }
  return table.rows.map((cells, index) => {
    const values: Record<string, string> = {};
    columns.forEach((c, k) => (values[c] = (cells[k] ?? "").trim()));
    return { row: index + 2, values, extraCells: cells.length > columns.length && cells.slice(columns.length).some((c) => c.trim() !== "") };
  });
}

/** Writes one CSV line, quoting where needed. Used for the downloadable templates. */
export function toCsvLine(values: readonly string[]): string {
  return values.map((v) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(",");
}
