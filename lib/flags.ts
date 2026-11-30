import type { QualityFlag } from "./api-types";

export const FLAG_DESCRIPTIONS: Record<QualityFlag, string> = {
  PROVISIONAL: "Recent days may still change while the platform finalises its data.",
  THRESHOLDED: "Google Analytics withheld some rows to protect user privacy (thresholding).",
  SAMPLED: "The platform based this value on a sample of the data.",
  ROUNDED: "The platform publishes this number rounded.",
  OTHER_ROW: "Some low-volume values were grouped into “(other)” by the platform.",
  PARTIAL_DATA: "Some days in this range have no data.",
  PARTIAL_PERIOD: "The period is not over yet.",
  NO_SNAPSHOT: "No snapshot exists for this date, so the value is unknown (not zero).",
  NOT_AVAILABLE_FOR_RANGE: "The platform does not provide this metric for this exact range.",
  PREVIOUS_PERIOD_BEFORE_HISTORY: "The comparison period starts before the stored history begins.",
  DERIVED_VALUE_SUPPRESSED: "Calculated values are hidden to comply with the platform’s policy.",
};

export function describeFlags(flags: readonly QualityFlag[] | undefined): string[] {
  return (flags ?? []).map((flag) => FLAG_DESCRIPTIONS[flag] ?? flag);
}
