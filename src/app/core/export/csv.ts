/** CSV compatible Excel (locale française) : BOM UTF-8, séparateur « ; », CRLF, champs entre guillemets. */
export const CSV_SEPARATOR = ';';
const BOM = '﻿';
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export type CsvValue = string | number | boolean | null | undefined;

/** Protège contre l’injection de formules dans un tableur (CWE-1236). */
export function neutralizeFormula(value: string): string {
  return FORMULA_PREFIX.test(value) ? `'${value}` : value;
}

export function csvCell(value: CsvValue): string {
  if (value === null || value === undefined) return '""';
  const text = typeof value === 'number' ? (Number.isFinite(value) ? String(value).replace('.', ',') : '') : String(value);
  const safe = typeof value === 'number' ? text : neutralizeFormula(text);
  return `"${safe.replace(/"/g, '""')}"`;
}

export function toCsv(headers: readonly string[], rows: ReadonlyArray<readonly CsvValue[]>): string {
  const lines = [headers.map(csvCell).join(CSV_SEPARATOR), ...rows.map((row) => row.map(csvCell).join(CSV_SEPARATOR))];
  return `${BOM}${lines.join('\r\n')}\r\n`;
}
