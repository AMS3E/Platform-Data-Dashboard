import {
  changeText,
  excelValue,
  header,
  label,
  metricGuideSheet,
  metricHeader,
  note,
  section,
  title,
} from "@/features/analytics/report-export";
import type { Account, Comparison, MetricDefinition } from "@/lib/api-types";
import type { DateRange } from "@/lib/date-range";
import { formatRange } from "@/lib/format";
import { platformByCode } from "@/lib/platforms";
import type { XlsxCell, XlsxSheet } from "@/lib/xlsx";

export interface ReportsWorkbookInput {
  /** The chosen accounts, in the table's order. */
  accounts: Account[];
  /** The table's rows: one comparison per account and metric, in the table's order. */
  rows: Comparison[];
  definitions: Map<string, MetricDefinition>;
  /** The date filter's name ("Last 1 month", "Custom range"). */
  filterLabel: string;
  range: DateRange;
  /** The comparison period, or null without comparison. */
  previous: DateRange | null;
  /** When the file was made, in the dashboard's time zone. */
  exportedAt: string;
  /** A row's notes as the page shows them (flags, why a change is missing). */
  notes: (row: Comparison) => string[];
}

const accountName = (a: Account) => (a.handle ? `${a.displayName} (${a.handle})` : a.displayName);

/**
 * The Reports page as an Excel workbook:
 * - Report: title, accounts, filter, period, comparison; then one section per account with each metric's value for the
 *   period and the previous one (a change only where the platform's policy allows the backend to calculate it);
 * - Side by side (two or more accounts): one column per account, to compare them;
 * - Metric guide: what each metric means.
 */
export function reportsWorkbook(x: ReportsWorkbookInput): XlsxSheet[] {
  const platforms = [...new Set(x.accounts.map((a) => platformByCode(a.platform).name))];
  const policyHidden = x.rows.some((r) => r.previous && r.percentChange === null && r.current.flags.includes("DERIVED_VALUE_SUPPRESSED"));
  const withChange = !!x.previous && x.rows.some((r) => r.percentChange !== null);
  // The policy line at the top says why YouTube has no change; each row keeps only its own notes.
  const rowNote = (r: Comparison) => x.notes(r).filter((n) => !/policy/i.test(n)).join(" ");
  const withNote = x.rows.some((r) => rowNote(r) !== "");
  const metricName = (r: Comparison) => {
    const d = x.definitions.get(r.metricCode);
    return d ? metricHeader(d) : r.metricName;
  };

  const top: XlsxCell[][] = [
    [title(x.accounts.length === 1 ? `${x.accounts[0]!.displayName} · report` : "Platform Data report")],
    [],
    [label(x.accounts.length === 1 ? "Account" : "Accounts"), x.accounts.map((a) => `${accountName(a)}, ${platformByCode(a.platform).name}`).join("; ")],
    [label("Date filter"), x.filterLabel],
    [label("Period"), formatRange(x.range.from, x.range.to)],
    ...(x.previous ? [[label("Compared with"), formatRange(x.previous.from, x.previous.to)]] : []),
    [label("Exported"), x.exportedAt],
    ...(policyHidden
      ? [[label("Note"), "YouTube's API policy does not allow calculated changes, so YouTube rows show both periods' values without a change."]]
      : []),
    [],
  ];
  const head: XlsxCell[] = [header("Metric"), header(`This period\n${formatRange(x.range.from, x.range.to)}`, true)];
  if (x.previous) head.push(header(`Previous period\n${formatRange(x.previous.from, x.previous.to)}`, true));
  if (withChange) head.push(header("Change", true));
  if (withNote) head.push(header("Note"));

  const body: XlsxCell[][] = [];
  for (const account of x.accounts) {
    const rows = x.rows.filter((r) => r.accountId === account.id);
    if (rows.length === 0) continue;
    body.push([section(`${account.displayName} · ${platformByCode(account.platform).name}`)]);
    for (const r of rows) {
      const row: XlsxCell[] = [metricName(r), excelValue(r.current.value, r.unit)];
      if (x.previous) row.push(excelValue(r.previous?.value ?? null, r.unit));
      if (withChange) row.push(changeText(r.percentChange));
      if (withNote) row.push(rowNote(r) ? note(rowNote(r)) : null);
      body.push(row);
    }
  }
  const metricWidth = Math.max(24, ...x.rows.map((r) => metricName(r).length + 3), ...x.accounts.map((a) => a.displayName.length + 12));
  const sheets: XlsxSheet[] = [{
    name: "Report",
    rows: [...top, head, ...body],
    widths: [metricWidth, 26, ...(x.previous ? [26] : []), ...(withChange ? [10] : []), ...(withNote ? [60] : [])],
    freezeBelowRow: top.length + 2,
    rowHeights: { 1: 24, [top.length + 1]: 32 },
    landscape: true,
  }];

  if (x.accounts.length > 1) {
    // One row per metric (with its platform when several are chosen), one column per account: this period's values.
    const metricKeys = [...new Set(x.rows.map((r) => r.metricCode))];
    const several = platforms.length > 1;
    sheets.push({
      name: "Side by side",
      rows: [
        [title("Side by side")],
        [],
        [label("Period"), formatRange(x.range.from, x.range.to)],
        [],
        [header("Metric"), ...x.accounts.map((a) => header(a.displayName, true))],
        ...metricKeys.map((code) => {
          const sample = x.rows.find((r) => r.metricCode === code)!;
          const name = several ? `${metricName(sample)} (${platformByCode(sample.platform).name})` : metricName(sample);
          return [name, ...x.accounts.map((a) => {
            const r = x.rows.find((row) => row.accountId === a.id && row.metricCode === code);
            return r ? excelValue(r.current.value, r.unit) : null;
          })];
        }),
      ],
      widths: [metricWidth + (several ? 12 : 0), ...x.accounts.map((a) => Math.min(28, Math.max(14, a.displayName.length + 2)))],
      freezeBelowRow: 6,
      rowHeights: { 1: 24, 5: 32 },
      landscape: true,
    });
  }

  const used = [...new Set(x.rows.map((r) => r.metricCode))].map((c) => x.definitions.get(c)).filter((d): d is MetricDefinition => !!d);
  sheets.push(metricGuideSheet(used, platforms.length === 1 ? platforms[0]! : "Each platform"));
  return sheets;
}
