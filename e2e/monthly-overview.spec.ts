import { expect, test } from "@playwright/test";
import { monthsBefore } from "../features/analytics/components/channel/monthly-overview";

/** The monthly overview's months: complete months before this one, then this month up to the newest complete day. */

test("3 months on Nov 16, 2026: Aug, Sep, Oct and November so far", () => {
  expect(monthsBefore("2026-11-16", 3)).toEqual([
    { key: "2026-08", from: "2026-08-01", to: "2026-08-31", partial: false },
    { key: "2026-09", from: "2026-09-01", to: "2026-09-30", partial: false },
    { key: "2026-10", from: "2026-10-01", to: "2026-10-31", partial: false },
    { key: "2026-11", from: "2026-11-01", to: "2026-11-16", partial: true },
  ]);
});

test("12 months cross the year; February in a leap year; the last day of a month is a complete month", () => {
  const twelve = monthsBefore("2027-01-10", 12);
  expect(twelve[0]).toEqual({ key: "2026-01", from: "2026-01-01", to: "2026-01-31", partial: false });
  expect(twelve.at(-1)).toEqual({ key: "2027-01", from: "2027-01-01", to: "2027-01-10", partial: true });
  expect(monthsBefore("2028-03-05", 1)[0]).toEqual({ key: "2028-02", from: "2028-02-01", to: "2028-02-29", partial: false });
  expect(monthsBefore("2026-11-30", 0)).toEqual([{ key: "2026-11", from: "2026-11-01", to: "2026-11-30", partial: false }]);
});
