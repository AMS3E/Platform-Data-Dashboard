/**
 * Categorical series colours (validated palette, see app/globals.css). Slots are assigned in this fixed order and
 * follow the entity (the account), never its rank, so filtering never repaints the remaining lines.
 * Charts show at most MAX_SERIES lines; more accounts are picked by the user rather than given generated colours.
 */
export const SERIES_COLORS = [
  "var(--series-1)",
  "var(--series-2)",
  "var(--series-3)",
  "var(--series-4)",
  "var(--series-5)",
  "var(--series-6)",
  "var(--series-7)",
  "var(--series-8)",
] as const;

export const MAX_SERIES = SERIES_COLORS.length;

export function seriesColor(slot: number): string {
  return SERIES_COLORS[((slot % MAX_SERIES) + MAX_SERIES) % MAX_SERIES]!;
}

/** Stable slot per id: the id's position in a stable, sorted list of all ids (independent of filters). */
export function slotsFor(ids: readonly string[]): Map<string, number> {
  const sorted = [...new Set(ids)].sort();
  return new Map(sorted.map((id, index) => [id, index]));
}
