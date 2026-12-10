// CSV writer for the report exports. The file is meant to be opened with Excel in Spanish, so:
//  - it starts with a UTF-8 byte order mark, so accents and "ñ" are read correctly;
//  - fields are separated by ";", Excel's list separator in Spanish, which also leaves the comma free inside texts;
//  - numbers use a decimal point (20.6), and rows end with CRLF.
export type CsvCell = string | number | null;

const BYTE_ORDER_MARK = "\uFEFF";
const SEPARATOR = ";";

// A text that starts with one of these characters would be read by a spreadsheet as a formula.
const formulaStart = /^[=+\-@\t\r]/;

export function csvCell(value: CsvCell): string {
  if (value === null) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  const text = formulaStart.test(value) ? `'${value}` : value;
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(headers: readonly string[], rows: readonly (readonly CsvCell[])[]): string {
  const lines = [headers, ...rows].map((row) => row.map(csvCell).join(SEPARATOR));
  return `${BYTE_ORDER_MARK}${lines.join("\r\n")}\r\n`;
}