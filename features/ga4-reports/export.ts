import type { DateRange } from "@/lib/date-range";
import { formatRange } from "@/lib/format";
import { excelDuration, type XlsxCell, type XlsxSheet } from "@/lib/xlsx";
import { ga4Label, isFraction } from "./format";
import type { Ga4MetricSpec } from "./report-specs";
import type { Ga4ReportResult } from "./types";
import { change, metricColumns, specType, specValue } from "./values";

/** Everything an export of one report table needs: what was asked, and Google's answer with every row. */
export interface Ga4ReportExport {
  property: string;
  title: string;
  dimension: string;
  dimensionLabel: string;
  metrics: Ga4MetricSpec[];
  result: Ga4ReportResult;
  range: DateRange;
  previous: DateRange | null;
  /** "Session channel group = Organic Search", "Country contains cam". */
  filters: string[];
  /** Rows Google has in total (the export holds at most the first 10,000). */
  rowCount: number;
}

type Kind = "count" | "seconds" | "fraction" | "currency" | "number";

function kind(spec: Ga4MetricSpec, result: Ga4ReportResult): Kind {
  const type = specType(spec, result);
  if (isFraction(spec.apiName ?? spec.id)) return "fraction";
  if (type === "TYPE_INTEGER") return "count";
  if (type === "TYPE_SECONDS" || type === "TYPE_MILLISECONDS" || type === "TYPE_MINUTES" || type === "TYPE_HOURS") return "seconds";
  if (type === "TYPE_CURRENCY") return "currency";
  return "number";
}

/** Values in seconds whatever unit Google used. */
function seconds(value: number, type: string | null): number {
  if (type === "TYPE_MILLISECONDS") return value / 1000;
  if (type === "TYPE_MINUTES") return value * 60;
  if (type === "TYPE_HOURS") return value * 3600;
  return value;
}

interface Line {
  label: string;
  values: (number | null)[];
  previous: (number | null)[];
}

function lines(x: Ga4ReportExport): Line[] {
  const columns = metricColumns(x.result);
  const previousRows = new Map((x.result.previous?.rows ?? []).map((r) => [r.dimensionValues.join("\u0000"), r.metricValues]));
  const read = (values: readonly (number | null)[] | null | undefined) => x.metrics.map((m) => specValue(m, values, columns));
  return [
    { label: "Total", values: read(x.result.current.totals), previous: read(x.result.previous?.totals) },
    ...x.result.current.rows.map((row) => ({
      label: ga4Label(x.dimension, row.dimensionValues[0] ?? ""),
      values: read(row.metricValues),
      previous: read(previousRows.get(row.dimensionValues.join("\u0000"))),
    })),
  ];
}

function infoRows(x: Ga4ReportExport): string[][] {
  const rows = [
    [`${x.title} by ${x.dimensionLabel}`],
    [`Property: ${x.property}`],
    [`Period: ${formatRange(x.range.from, x.range.to)}${x.previous ? `, compared with ${formatRange(x.previous.from, x.previous.to)}` : ""}`],
  ];
  if (x.filters.length) rows.push([`Filters: ${x.filters.join("; ")}`]);
  if (x.rowCount > x.result.current.rows.length) {
    rows.push([`The first ${x.result.current.rows.length.toLocaleString("en-US")} of ${x.rowCount.toLocaleString("en-US")} rows.`]);
  }
  for (const w of x.result.warnings) rows.push([w]);
  rows.push(["Source: Google Analytics Data API (live)."]);
  return rows;
}

// ---- Excel ------------------------------------------------------------------------------------------------------

function excelCell(value: number | null, k: Kind, type: string | null): XlsxCell {
  if (value === null) return null;
  switch (k) {
    case "count":
      return { value, style: "integer" };
    case "seconds":
      return { value: excelDuration(seconds(value, type)), style: "duration" };
    case "fraction":
      return { value, style: "percent" };
    default:
      return { value, style: "decimal" };
  }
}

/** One sheet: what was asked, then the table (with the comparison period's values and the change, when compared). */
export function ga4ReportSheets(x: Ga4ReportExport): XlsxSheet[] {
  const kinds = x.metrics.map((m) => kind(m, x.result));
  const types = x.metrics.map((m) => specType(m, x.result));
  const comparing = Boolean(x.previous && x.result.previous);
  const header: XlsxCell[] = [{ value: x.dimensionLabel, style: "header" }];
  for (const m of x.metrics) {
    header.push({ value: m.label, style: "headerNumber" });
    if (comparing) {
      header.push({ value: `${m.label} (comparison period)`, style: "headerNumber" });
      header.push({ value: `${m.label} change`, style: "headerNumber" });
    }
  }
  const info: XlsxCell[][] = infoRows(x).map(([text], i) => [{ value: text ?? "", style: i === 0 ? "title" : "note" }]);
  const body: XlsxCell[][] = lines(x).map((line) => {
    const row: XlsxCell[] = [line.label === "Total" ? { value: "Total", style: "label" } : line.label];
    x.metrics.forEach((_, i) => {
      const now = line.values[i] ?? null;
      row.push(excelCell(now, kinds[i]!, types[i] ?? null));
      if (comparing) {
        const then = line.previous[i] ?? null;
        row.push(excelCell(then, kinds[i]!, types[i] ?? null));
        const delta = change(now, then);
        row.push(delta === null ? null : { value: delta / 100, style: "percent" });
      }
    });
    return row;
  });
  const headerRow = info.length + 2;
  return [
    {
      name: x.title.replace(/[[\]:*?/\\]/g, " ").slice(0, 31),
      rows: [...info, [], header, ...body],
      widths: [40, ...header.slice(1).map(() => 18)],
      freezeBelowRow: headerRow + 1,
      landscape: header.length > 6,
    },
  ];
}

// ---- CSV --------------------------------------------------------------------------------------------------------

/** Quotes a field; a leading = + - @ (a formula in spreadsheets) is neutralised with an apostrophe. */
function csvField(value: string | number | null): string {
  if (value === null) return "";
  if (typeof value === "number") return String(Math.round(value * 1e6) / 1e6);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function csvValue(value: number | null, k: Kind, type: string | null): number | null {
  if (value === null) return null;
  if (k === "fraction") return value * 100;
  if (k === "seconds") return seconds(value, type);
  return value;
}

function csvHeader(label: string, k: Kind, currency: string | null): string {
  if (k === "fraction") return `${label} (%)`;
  if (k === "seconds") return `${label} (seconds)`;
  if (k === "currency" && currency) return `${label} (${currency})`;
  return label;
}

/** The table as CSV (UTF-8 with BOM for spreadsheets): rates in percent, durations in seconds. */
export function ga4ReportCsv(x: Ga4ReportExport): string {
  const kinds = x.metrics.map((m) => kind(m, x.result));
  const types = x.metrics.map((m) => specType(m, x.result));
  const comparing = Boolean(x.previous && x.result.previous);
  const header: string[] = [x.dimensionLabel];
  x.metrics.forEach((m, i) => {
    const name = csvHeader(m.label, kinds[i]!, x.result.currencyCode);
    header.push(name);
    if (comparing) header.push(`${name} comparison period`, `${m.label} change (%)`);
  });
  const rows = lines(x).map((line) => {
    const row: (string | number | null)[] = [line.label];
    x.metrics.forEach((_, i) => {
      const now = line.values[i] ?? null;
      row.push(csvValue(now, kinds[i]!, types[i] ?? null));
      if (comparing) {
        const then = line.previous[i] ?? null;
        row.push(csvValue(then, kinds[i]!, types[i] ?? null), change(now, then));
      }
    });
    return row;
  });
  const info = infoRows(x).map(([text]) => csvField(`# ${text}`));
  return "﻿" + [...info, header.map(csvField).join(","), ...rows.map((r) => r.map(csvField).join(","))].join("\r\n") + "\r\n";
}

export function downloadCsv(filename: string, text: string): void {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function fileSlug(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "report"
  );
}
