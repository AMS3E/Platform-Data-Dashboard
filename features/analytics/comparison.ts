import type { Account, Comparison, MetricDefinition } from "@/lib/api-types";
import { FLAG_DESCRIPTIONS } from "@/lib/flags";

/** Metrics where a decrease is the good direction (colours the change accordingly). */
const LOWER_IS_BETTER = ["subscribers_lost", "unfollows", "bounce_rate"];

export function lowerIsBetter(code: string): boolean {
  return LOWER_IS_BETTER.some((suffix) => code.endsWith(suffix));
}

export type ChangeView =
  | { kind: "none" }
  | { kind: "policy"; reason: string }
  | { kind: "unavailable"; reason: string }
  | { kind: "change"; percent: number | null; absolute: number; direction: "up" | "down" | "flat"; good: boolean | null };

/**
 * How to present a comparison's change. Change values come from the backend only; when they are missing the reason
 * is shown instead (YouTube policy forbids derived values such as percentage changes).
 */
export function changeView(comparison: Comparison | undefined): ChangeView {
  if (!comparison || comparison.mode === "NONE") return { kind: "none" };
  const { absoluteChange, percentChange, changeSuppressedReason, current } = comparison;
  if (current.flags.includes("DERIVED_VALUE_SUPPRESSED")) {
    return { kind: "policy", reason: changeSuppressedReason ?? FLAG_DESCRIPTIONS.DERIVED_VALUE_SUPPRESSED };
  }
  if (absoluteChange === null) {
    return { kind: "unavailable", reason: changeSuppressedReason ?? "No comparable value for the previous period." };
  }
  const direction = absoluteChange > 0 ? "up" : absoluteChange < 0 ? "down" : "flat";
  const good = direction === "flat" ? null : (direction === "up") !== lowerIsBetter(comparison.metricCode);
  return { kind: "change", percent: percentChange, absolute: absoluteChange, direction, good };
}

/**
 * Why a value is missing, in the user's words. Returns null when the value exists.
 */
export function missingValueReason(
  comparison: Comparison | undefined,
  account: Pick<Account, "accessMode" | "platform"> | undefined,
  definition: MetricDefinition | undefined,
): string | null {
  if (comparison && comparison.current.value !== null) return null;
  if (account?.accessMode === "PUBLIC" && definition?.accessRequirement === "AUTHORIZED") {
    return account.platform === "YOUTUBE"
      ? "Only available when the channel owner signs in (YouTube Analytics API). Public channels show public statistics."
      : "Only available when the account owner signs in.";
  }
  if (comparison?.current.flags.includes("NOT_AVAILABLE_FOR_RANGE")) return FLAG_DESCRIPTIONS.NOT_AVAILABLE_FOR_RANGE;
  if (!comparison) return "This metric is not provided for this account.";
  return "No data for this period yet. It appears after the next successful sync.";
}
