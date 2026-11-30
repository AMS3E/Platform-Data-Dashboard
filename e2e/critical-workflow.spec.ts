import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { RANGE_PRESETS, daysBetweenInclusive, lastCompleteDay, resolveRange } from "../lib/date-range";

/**
 * Critical workflow, end to end.
 *
 * REQUIRES THE FULL RUNNING STACK: PostgreSQL + Spring Boot API + this Next.js app at
 * PLAYWRIGHT_BASE_URL, with the YouTube Data API mocked (for example WireMock) so the public
 * channel in E2E_YOUTUBE_CHANNEL resolves. Run with `npm run test:e2e`.
 */
const channel = process.env.E2E_YOUTUBE_CHANNEL ?? "@e2e-test-channel";

test.describe.configure({ mode: "serial" });

test("unauthenticated visitors are sent to sign in", async ({ page }) => {
  await page.goto("/accounts");
  await expect(page).toHaveURL(/\/login\?next=%2Faccounts/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("register → sign in → add a public YouTube channel → sync → sync history", async ({ page }) => {
  const email = `e2e-${Date.now()}@example.com`;
  const password = "e2e correct horse battery";

  await page.goto("/register");
  await page.getByLabel("Name").fill("E2E User");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/login\?registered=1/);

  // Cache Components keeps visited pages mounted but hidden (React Activity), so the register form is still in
  // the DOM: it must not keep the submitted password, and the sign-in fields are targeted by visibility.
  const inputValues = await page.locator("input").evaluateAll((inputs) =>
    inputs.map((input) => (input as HTMLInputElement).value),
  );
  expect(inputValues).not.toContain(password);

  await page.getByLabel("Email").filter({ visible: true }).fill(email);
  await page.getByLabel("Password").filter({ visible: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/overview/);

  // A full page reload restores the session from the HttpOnly refresh cookie instead of signing out.
  await page.reload();
  await expect(page).toHaveURL(/\/overview/);
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Connected platforms" }).click();
  await expect(page.getByRole("heading", { name: "Connected platforms" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "YouTube" })).toBeVisible();

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Accounts" }).click();
  await page.getByRole("button", { name: "Connect platform", exact: true }).first().click();
  await page.getByRole("dialog", { name: "Connect a platform" }).getByRole("button", { name: "Track a public channel" }).click();
  await page.getByLabel("Channel handle, ID or URL").fill(channel);
  await page.getByRole("button", { name: "Add channel" }).click();
  await expect(page.getByText("1 account added")).toBeVisible();

  const row = page.getByRole("row").filter({ hasText: "YouTube" }).first();
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: /^Sync .* now$/ }).click();
  await expect(page.getByText(/Sync queued|already running/)).toBeVisible();

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Sync history" }).click();
  await expect(page.getByRole("heading", { name: "Sync history" })).toBeVisible();
  await expect(page.getByRole("cell", { name: /History import|Metrics sync|Video statistics refresh/ }).first()).toBeVisible();

  // Analytics → platform → account: each platform lists its accounts and each account opens its own analytics.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Analytics" }).click();
  await expect(page.getByRole("heading", { name: /YouTube · 1 channel/ })).toBeVisible();
  await page.getByRole("link", { name: "E2E Test Channel", exact: true }).click();
  await expect(page).toHaveURL(/\/analytics\/youtube\/[0-9a-f-]{36}/);
  await expect(page.getByRole("heading", { name: "E2E Test Channel" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Performance overview" })).toBeVisible();
  // Sync status with its details, Sync now, and the channel on YouTube.
  await expect(page.getByRole("button", { name: /^Sync status: (Synced|Syncing|Importing history|Connected)/ })).toBeVisible();
  // Current statistics have their own freshness line. This e2e channel is tracked publicly (no daily analytics), so
  // it has no daily-analytics line; the backend tests cover that one.
  await expect(page.getByText("Channel statistics", { exact: true })).toBeVisible();
  await expect(page.getByText("Daily analytics", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Sync status: Synced/ })).toBeVisible({ timeout: 30_000 });
  // Channel and video statistics are separate pipelines, each with its own retrieval time.
  await expect(page.getByText("Video statistics", { exact: true })).toBeVisible();
  await expect(page.getByText(/Latest statistics retrieved/)).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Refresh statistics" })).toBeVisible();
  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(page.getByRole("button", { name: /^Sync status: (Syncing|Synced)/ })).toBeVisible();
  // The result of Sync now.
  const result = page.getByRole("status").filter({ hasText: "Sync finished" });
  await expect(result).toContainText("Channel statistics retrieved", { timeout: 30_000 });
  await expect(result).toContainText("Video statistics retrieved");
  // Refresh statistics: the channel and its videos again, without the daily analytics.
  await page.getByRole("button", { name: "Refresh statistics" }).click();
  await expect(page.getByRole("button", { name: /^Sync status: (Syncing|Synced)/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Sync status: Synced/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Open on YouTube/ })).toHaveAttribute("href", /youtube\.com\/channel\/UC/);
  // Cards in the recommended rows. This public channel has no analytics, so the Performance and Engagement rows are
  // empty and left out; its counts are in Audience and Content.
  await expect(page.getByRole("tablist", { name: "Audience" }).getByRole("tab", { name: /Total subscribers/ })).toBeVisible();
  await expect(page.getByRole("tablist", { name: "Content" }).getByRole("tab", { name: /Public videos/ })).toBeVisible();
  await expect(page.getByRole("tablist", { name: "Performance" })).toHaveCount(0);
  // The overview cards and the chart/table panel of the selected metric.
  await expect(page.getByRole("tabpanel")).toBeVisible();
  await page.getByRole("tabpanel").getByRole("radio", { name: "Table" }).click();
  await expect(page.getByRole("tabpanel").getByRole("table").or(page.getByRole("tabpanel").getByText("No values for this period."))).toBeVisible();
  await page.getByRole("tabpanel").getByRole("radio", { name: "Chart" }).click();

  await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "YouTube" }).click();
  await expect(page).toHaveURL(/\/analytics\/youtube(\?.*)?$/);
  await expect(page.getByRole("heading", { name: "Channels · 1" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Trends" })).toBeVisible();
  // The account picker only appears when a platform has two or more accounts.
  await expect(page.getByRole("button", { name: "All channels" })).toHaveCount(0);
});

test("redesigned dashboard: overview, period, search, theme, audience and report export", async ({ page }) => {
  test.setTimeout(150_000);
  const email = `e2e-${Date.now()}-b@example.com`;
  const password = "e2e correct horse battery";
  await page.goto("/register");
  await page.getByLabel("Name").fill("E2E Redesign");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/login\?registered=1/);
  await page.getByLabel("Email").filter({ visible: true }).fill(email);
  await page.getByLabel("Password").filter({ visible: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/overview/);

  // Dark is the default theme.
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Accounts" }).click();
  await page.getByRole("button", { name: "Connect platform", exact: true }).first().click();
  await page.getByRole("dialog", { name: "Connect a platform" }).getByRole("button", { name: "Track a public channel" }).click();
  await page.getByLabel("Channel handle, ID or URL").fill(channel);
  await page.getByRole("button", { name: "Add channel" }).click();
  await expect(page.getByText("1 account added")).toBeVisible();

  // Wait for the background worker to finish the initial import.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Sync History" }).click();
  await expect(page).toHaveURL(/\/sync-history/);
  await expect(async () => {
    await page.reload();
    await expect(page.getByRole("table").getByText("Succeeded").first()).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 90_000 });

  // Overview: the YouTube card shows the public subscriber count; top content lists the channel's videos.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Overview" }).click();
  const youtubeCard = page.getByRole("group", { name: "YouTube" });
  await expect(youtubeCard.getByText("Subscribers")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cross-platform performance" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Top content" })).toBeVisible();
  await expect(page.getByText("E2E video one").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Account status" })).toBeVisible();

  // The period picker in the top bar changes the period for every page.
  await page.getByRole("button", { name: /change period/ }).click();
  await page.getByRole("dialog", { name: "Date range" }).getByRole("radio", { name: "Last 7 days" }).click();
  await expect(page.getByRole("button", { name: /change period/ })).toContainText("Last 7 days");

  // The date range filter on the page changes the same dashboard-wide range: quick presets, granularity, custom range.
  const topBar = page.getByRole("button", { name: /change period/ });
  const dateFilter = page.getByRole("region", { name: "Date range" });
  await expect(dateFilter.getByRole("radio", { name: "Last 7 days" })).toBeChecked();
  // Exactly the eight ranges (no Today or Last 30 days, decisions #38 and #39), and each one selects the dates it promises (ending on YouTube's newest complete day).
  await expect(dateFilter.getByRole("radiogroup", { name: "Quick date ranges" }).getByRole("radio")).toHaveText(RANGE_PRESETS.map((p) => p.label));
  // Presets end on the newest released day (decision #68); this user's channel is tracked publicly (no daily
  // analytics), so that is YouTube's newest complete day (Pacific Time).
  const lastDay = lastCompleteDay(["America/Los_Angeles"], "Asia/Phnom_Penh");
  for (const preset of RANGE_PRESETS.filter((p) => p.value !== "custom")) {
    await dateFilter.getByRole("radio", { name: preset.label, exact: true }).click();
    const days = daysBetweenInclusive(resolveRange(preset.value, lastDay));
    await expect(dateFilter).toContainText(`${preset.label} · ${days.toLocaleString("en-US")} ${days === 1 ? "day" : "days"}`);
    await expect(topBar).toContainText(preset.label);
  }
  await dateFilter.getByRole("radio", { name: "Last 3 months" }).click();
  await expect(topBar).toContainText("Last 3 months");
  await dateFilter.getByRole("radio", { name: "Last 1 year" }).click();
  await expect(topBar).toContainText("Last 1 year");
  await dateFilter.getByRole("radio", { name: "Last quarter" }).click();
  await expect(topBar).toContainText("Last quarter");
  await expect(dateFilter.getByRole("radio", { name: "Last 3 months" })).not.toBeChecked();

  // Granularity is independent: switching it keeps the selected range.
  const granularity = page.getByRole("radiogroup", { name: "Metrics granularity" }).first();
  await granularity.getByRole("radio", { name: "Quarterly" }).click();
  await expect(granularity.getByRole("radio", { name: "Quarterly" })).toBeChecked();
  await expect(topBar).toContainText("Last quarter");

  // Custom range: typed dates are validated and only applied with Apply.
  await dateFilter.getByRole("radio", { name: "Custom range" }).click();
  const picker = page.getByRole("dialog", { name: "Choose a date range" });
  await picker.getByLabel("Start date", { exact: true }).fill("2026-01-01");
  await picker.getByLabel("End date", { exact: true }).fill("2025-12-01");
  await picker.getByRole("button", { name: "Apply" }).click();
  await expect(picker.getByRole("alert")).toContainText("start date");
  await picker.getByLabel("End date", { exact: true }).fill("2026-01-31");
  await picker.getByRole("button", { name: "Apply" }).click();
  await expect(dateFilter).toContainText("Jan 1, 2026 – Jan 31, 2026");
  await expect(dateFilter).toContainText("31 days");
  await expect(topBar).toContainText("Custom range");

  // Calendar: pick a start and an end day; Cancel leaves the dashboard unchanged, Apply updates it.
  await dateFilter.getByRole("button", { name: /open the calendar/ }).click();
  await picker.locator('[data-day="2026-01-05"]').click();
  await picker.locator('[data-day="2026-01-10"]').click();
  await picker.getByRole("button", { name: "Cancel" }).click();
  await expect(dateFilter).toContainText("Jan 1, 2026 – Jan 31, 2026");
  await dateFilter.getByRole("button", { name: /open the calendar/ }).click();
  await picker.locator('[data-day="2026-01-05"]').click();
  await picker.locator('[data-day="2026-01-10"]').click();
  await picker.getByRole("button", { name: "Apply" }).click();
  await expect(dateFilter).toContainText("Jan 5, 2026 – Jan 10, 2026");
  await expect(dateFilter).toContainText("6 days");
  await granularity.getByRole("radio", { name: "Daily" }).click();
  await dateFilter.getByRole("radio", { name: "Last 7 days" }).click();

  // Global search finds the account and opens its analytics.
  const search = page.getByRole("combobox", { name: "Search pages, accounts and content" });
  await search.fill("E2E Test");
  await expect(page.getByRole("option", { name: /E2E Test Channel/ }).first()).toBeVisible();
  await search.press("ArrowDown");
  await page.getByRole("option", { name: /E2E Test Channel/ }).first().click();
  await expect(page).toHaveURL(/\/analytics\/youtube\/[0-9a-f-]{36}/);
  await expect(page.getByRole("heading", { name: "Top videos" })).toBeVisible();

  // "Export Excel" follows the selected date filter: one workbook for that filter's own period, with a title, the
  // channel and four sheets. The workbook's parts are stored uncompressed, so its XML can be read from the file.
  const channelFilter = page.getByRole("region", { name: "Date range" });
  for (const preset of ["Last 7 days", "Last 1 month"]) {
    await channelFilter.getByRole("radio", { name: preset, exact: true }).click();
    const range = resolveRange(RANGE_PRESETS.find((p) => p.label === preset)!.value, lastDay);
    const exportButton = page.getByRole("button", { name: "Export Excel" });
    await expect(exportButton).toBeEnabled();
    const download = page.waitForEvent("download");
    await exportButton.click();
    const file = await download;
    expect(file.suggestedFilename()).toBe(`e2e-test-channel-${preset.toLowerCase().replace(/ /g, "-")}-report-${range.from}-to-${range.to}.xlsx`);
    const workbook = readFileSync(await file.path()).toString("utf-8");
    expect(workbook.startsWith("PK")).toBe(true);
    for (const sheet of ["Summary", "Day by day", "Top videos", "Metric guide"]) expect(workbook).toContain(`<sheet name="${sheet}"`);
    expect(workbook).toContain("E2E Test Channel · YouTube report");
    expect(workbook).toContain(`>${preset}<`);
    expect(workbook).toContain("E2E video one"); // the Top videos sheet lists the channel's videos
  }
  await expect(page.getByRole("button", { name: /CSV/ })).toHaveCount(0);
  await channelFilter.getByRole("radio", { name: "Last 7 days", exact: true }).click();

  // Light theme from the account menu, kept after a reload (cookie).
  await page.getByRole("button", { name: /Account menu for/ }).last().click();
  await page.getByRole("menuitem", { name: "Switch to light theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  // Audience explains why a public channel has no audience data.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Audience" }).click();
  await expect(page.getByText("Audience data is not available for this account")).toBeVisible();

  // Reports: pick the channel; the table fills in by itself (no generate step); untick a metric; export CSV.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Reports" }).click();
  await page.getByRole("checkbox", { name: "E2E Test Channel" }).check();
  await expect(page.getByRole("cell", { name: "Subscribers", exact: true })).toBeVisible();
  await page.getByRole("checkbox", { name: "Subscribers", exact: true }).uncheck();
  await expect(page.getByRole("cell", { name: "Subscribers", exact: true })).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Subscribers", exact: true }).check();
  await expect(page.getByRole("cell", { name: "Subscribers", exact: true })).toBeVisible();
  // Export Excel: a formatted report of the table (title, account, period), no CSV.
  await expect(page.getByRole("button", { name: /CSV/ })).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export Excel" }).click();
  const report = await download;
  expect(report.suggestedFilename()).toMatch(/^e2e-test-channel-last-7-days-report-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.xlsx$/);
  const workbook = readFileSync(await report.path()).toString("utf-8");
  for (const sheet of ["Report", "Metric guide"]) expect(workbook).toContain(`<sheet name="${sheet}"`);
  expect(workbook).toContain("E2E Test Channel · report");
  expect(workbook).toContain(">Total subscribers<");
});
