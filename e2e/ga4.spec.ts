import { expect, test, type Page } from "@playwright/test";
import { registerAndSignIn } from "./support/auth";

/**
 * Google Analytics 4 report hub, end to end: connect Google Analytics, add a property, read its Reports snapshot
 * (live cards from the Data API, with comparison) and its Realtime report, on a wide and a narrow screen.
 *
 * REQUIRES THE ISOLATED E2E STACK (infra/docker-compose.e2e.yml): the backend uses a test OAuth client against the
 * ga4-mock WireMock stand-in, whose sign-in page (127.0.0.1:3103) redirects straight back with a code. No real Google
 * account or property is used.
 */
test.describe.configure({ mode: "serial" });

const PROPERTY = "E2E Shop";

async function screenshot(page: Page, name: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

/** Connects Google Analytics (the stand-in), adds the property and opens its page; returns the page's address. */
async function connectProperty(page: Page): Promise<string> {
  await registerAndSignIn(page, { name: "E2E Analytics User", emailPrefix: "e2e-ga4" });
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Connected platforms" }).click();
  const card = page.getByRole("group", { name: "Google Analytics 4" });
  await expect(card).toBeVisible();
  // Google's sign-in (the stand-in) sends the browser back to the dashboard's callback.
  await card.getByRole("button", { name: "Connect Google Analytics 4" }).click();
  await expect(page).toHaveURL(/\/platforms\/connections\/[0-9a-f-]{36}\/select\?result=connected/, { timeout: 20_000 });
  await page.getByRole("checkbox", { name: new RegExp(PROPERTY) }).check();
  await page.getByRole("button", { name: "Add 1 selected account" }).click();
  await expect(page.getByText("Added — initial sync queued")).toBeVisible();

  // The property's page is the hub's Reports snapshot, with the reporting sidebar.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Analytics" }).click();
  const section = page.getByRole("region", { name: /Google Analytics 4 · 1 property/ });
  await expect(section).toBeVisible();
  await section.getByRole("link", { name: PROPERTY, exact: true }).click();
  await expect(page).toHaveURL(/\/analytics\/google-analytics\/[0-9a-f-]{36}$/);
  return page.url();
}

test("connect Google Analytics → add a property → Reports snapshot live cards → Realtime", async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const propertyUrl = await connectProperty(page);
  const reports = page.getByRole("navigation", { name: "Google Analytics reports" });
  await expect(reports.getByRole("link", { name: "Reports snapshot" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Reports snapshot", level: 2 })).toBeVisible();
  // As in Google Analytics, the date presets end on yesterday in the property's time zone (the stand-in: Phnom Penh).
  const todayThere = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Phnom_Penh" }).format(new Date());
  const yesterdayThere = new Date(`${todayThere}T00:00:00Z`);
  yesterdayThere.setUTCDate(yesterdayThere.getUTCDate() - 1);
  const yesterdayLabel = yesterdayThere.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  await expect(page.getByRole("region", { name: "Date range" })).toContainText(`– ${yesterdayLabel}`);

  // Reports snapshot in Google Analytics' layout: total users, views per session and average session duration as
  // tabs over the chart, the realtime card beside it, then ranked cards with their first item, share and a link.
  const tabs = page.getByRole("tablist", { name: "Overview metrics" });
  await expect(tabs.getByRole("tab", { name: /^Total users\s*600/ })).toHaveAttribute("aria-selected", "true");
  await expect(tabs.getByRole("tab", { name: /^Views per session\s*1\.5/ })).toBeVisible();
  await tabs.getByRole("tab", { name: /^Average session duration/ }).click();
  await expect(tabs.getByRole("tab", { name: /^Average session duration/ })).toHaveAttribute("aria-selected", "true");
  const teaser = page.getByRole("region", { name: "Active users in last 30 minutes" });
  await expect(teaser.getByText("14", { exact: true })).toBeVisible();
  await expect(teaser.getByRole("rowheader", { name: "Cambodia" })).toBeVisible();
  const topPages = page.getByRole("region", { name: "Top pages and screens" });
  await expect(topPages.getByText("#1 unifiedScreenName 1")).toBeVisible();
  await expect(topPages.getByText("50%")).toBeVisible();
  await expect(topPages.getByRole("row", { name: "unifiedScreenName 1 300" })).toBeVisible();
  await expect(topPages.getByRole("link", { name: "View pages and screens" })).toHaveAttribute("href", /\/reports\/traffic-pages$/);
  await expect(page.getByRole("region", { name: "Active users by Country" }).getByText(/^#1 /)).toBeVisible();
  // Google's snapshot table cards: source / medium, top seven, compact values, no "#1" headline.
  const bySource = page.getByRole("region", { name: "Active users by First user source / medium" });
  await expect(bySource.getByRole("row", { name: "firstUserSourceMedium 1 300" })).toBeVisible();
  await expect(bySource.getByText(/^#1 /)).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Sessions by Session source / medium" }).getByRole("rowheader", { name: "sessionSourceMedium 1" })).toBeVisible();
  // No events, key events or new vs returning cards (owner's choice).
  for (const removed of ["Event count by Event name", "Key events by Event name", "New vs Returning users"]) {
    await expect(page.getByRole("region", { name: removed })).toHaveCount(0);
  }
  // The dashboard's generic sections are gone from a GA4 snapshot.
  await expect(page.getByRole("heading", { name: "Performance overview" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Live from Google Analytics" })).toHaveCount(0);
  await screenshot(page, "ga4-snapshot-1440");

  // Realtime: its own address, no date range; laid out as in Google Analytics.
  await page.getByRole("link", { name: "View realtime" }).click();
  await expect(page).toHaveURL(/\/reports\/realtime$/);
  await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByText("Realtime")).toBeVisible();
  await expect(reports.getByRole("link", { name: "Realtime overview", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("region", { name: "Date range" })).toHaveCount(0);
  await expect(page.getByText(/^Updated /)).toBeVisible();
  // Top card: active users in the last 30 and 5 minutes side by side, per minute, and the top countries.
  const last30 = page.getByRole("region", { name: "Active users in the last 30 minutes" });
  await expect(last30.getByRole("definition").filter({ hasText: /^14$/ })).toBeVisible();
  await expect(last30.getByRole("definition").filter({ hasText: /^5$/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Top countries" }).getByRole("rowheader", { name: "Cambodia" })).toBeVisible();
  // Each card leads with its first item, its share and its values per minute, as in Google Analytics.
  const audience = page.getByRole("region", { name: "Active users by Audience" });
  await expect(audience.getByText("#1 All Users")).toBeVisible();
  await expect(audience.getByText("93.33%")).toBeVisible();
  await expect(audience.getByRole("img", { name: "All Users, per minute over the last 30 minutes" })).toBeVisible();
  await expect(audience.getByRole("navigation", { name: "Active users by Audience pages" })).toContainText("1 – 2 of 2");
  // Cards: active users by a chosen dimension (no traffic sources in realtime), audience, views by page, events, key events.
  const byDimension = page.getByRole("region", { name: "Active users by Country" });
  await expect(byDimension.getByText(/no traffic sources/)).toBeVisible();
  await byDimension.getByLabel("Breakdown").selectOption("city");
  await expect(page.getByRole("region", { name: "Active users by City" }).getByRole("rowheader", { name: "Phnom Penh" })).toBeVisible();
  await page.getByRole("region", { name: "Active users by City" }).getByLabel("Breakdown").selectOption("platform");
  await expect(page.getByRole("region", { name: "Active users by Platform" }).getByRole("rowheader", { name: "Web" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Active users by Audience" }).getByRole("rowheader", { name: "All Users" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Views by Page title and screen name" }).getByRole("row", { name: "Home – E2E Shop 20" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Event count by Event name" }).getByRole("row", { name: "page_view 52" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Key events by Event name" }).getByRole("row", { name: "purchase 1" })).toBeVisible();
  await page.getByRole("radio", { name: "Table" }).click();
  await expect(page.getByRole("row", { name: "This minute 3", exact: true })).toBeVisible();
  await expect(page.getByRole("row", { name: "3 minutes ago 0", exact: true })).toBeVisible();
  await screenshot(page, "ga4-realtime-1440");

  // Narrow screens pick the report from a list above it.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(reports).toBeHidden();
  await screenshot(page, "ga4-realtime-390");
  await page.getByRole("combobox", { name: "Report", exact: true }).selectOption("snapshot");
  await expect(page).toHaveURL(propertyUrl);

  // An unknown report has no page.
  await page.goto(`${propertyUrl}/reports/no-such-report`);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("the report menu matches the owner's Google Analytics, and every report reads its own GA4 data", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const propertyUrl = await connectProperty(page);
  const reports = page.getByRole("navigation", { name: "Google Analytics reports" });
  const topic = (name: string) => reports.getByRole("list", { name, exact: true });
  const open = async (topicName: string | null, label: string, heading: string) => {
    const scope = topicName ? topic(topicName) : reports;
    await scope.getByRole("link", { name: label, exact: true }).click();
    await expect(scope.getByRole("link", { name: label, exact: true })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { name: heading, level: 2 })).toBeVisible();
  };
  const region = (name: string) => page.getByRole("region", { name, exact: true });

  // The menu: Reports snapshot and Realtime at the top, then Business objectives and User with their topics.
  for (const label of ["Reports snapshot", "Realtime overview", "Realtime pages"]) {
    await expect(reports.getByRole("link", { name: label, exact: true })).toBeVisible();
  }
  await expect(reports.getByRole("button", { name: "Business objectives" })).toHaveAttribute("aria-expanded", "true");
  await expect(reports.getByRole("button", { name: "User", exact: true })).toHaveAttribute("aria-expanded", "true");
  await expect(topic("Understand web and/or app traffic").getByRole("link")).toHaveText([
    "Understand web and/or app traffic overview",
    "Demographic details: Country",
    "Pages and screens",
  ]);
  await expect(topic("View user engagement & retention").getByRole("link")).toHaveText(["Overview", "Events", "Pages and screens"]);
  await expect(topic("User attributes").getByRole("link")).toHaveText(["User attributes overview", "Demographic details: Country", "Audiences"]);
  await expect(topic("Tech").getByRole("link")).toHaveText(["Overview", "Tech details"]);
  for (const removed of ["Acquisition", "Monetization", "Retention", "Custom report", "Property details"]) {
    await expect(reports.getByRole("link", { name: removed, exact: true })).toHaveCount(0);
  }
  // Topics and collections open and close.
  await reports.getByRole("button", { name: "Tech", exact: true }).click();
  await expect(reports.getByRole("button", { name: "Tech", exact: true })).toHaveAttribute("aria-expanded", "false");
  await expect(topic("Tech")).toBeHidden();
  await reports.getByRole("button", { name: "Tech", exact: true }).click();
  await expect(topic("Tech")).toBeVisible();
  await screenshot(page, "ga4-menu-1440");

  // Understand web and/or app traffic.
  await open("Understand web and/or app traffic", "Understand web and/or app traffic overview", "Understand web and/or app traffic overview");
  await expect(page.getByRole("tablist", { name: "Overview metrics" }).getByRole("tab", { name: /Active users\s*600/ })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "firstUserDefaultChannelGroup 1" })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "sessionDefaultChannelGroup 1" })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "sessionSourceMedium 1" })).toBeVisible();
  await screenshot(page, "ga4-traffic-overview-1440");
  await open("Understand web and/or app traffic", "Demographic details: Country", "Demographic details: Country");
  const demographics = region("Demographic details");
  await expect(demographics.getByRole("rowheader", { name: "country 1" })).toBeVisible();
  // Country, region, city and language: no age, gender or interests breakdowns, and no note about them.
  const breakdown = demographics.getByLabel("Breakdown");
  await expect(breakdown.locator('option[value="region"]')).toHaveCount(1);
  for (const removed of ["userAgeBracket", "userGender", "brandingInterest"]) {
    await expect(breakdown.locator(`option[value="${removed}"]`)).toHaveCount(0);
  }
  await expect(page.getByText("No age, gender or interests data")).toHaveCount(0);
  await open("Understand web and/or app traffic", "Pages and screens", "Pages and screens");
  await expect(region("Pages and screens").getByRole("rowheader", { name: "unifiedScreenName 1" })).toBeVisible();
  // A search in page titles also looks in page paths. An id or a path is shown by page path, one row per address
  // (/detail/1339609, /news/central/1339609…), as Google Analytics lists them.
  const pagesTable = region("Pages and screens");
  const pagesBreakdown = pagesTable.getByLabel("Breakdown");
  const searchedBy = (dimension: string, text: string, also: string) =>
    page.waitForRequest((r) => {
      const body = r.url().includes("/ga4/reports") ? (r.postData() ?? "") : "";
      return body.includes(`"dimensions":["${dimension}"]`) && body.includes(`"field":"${dimension}","operator":"CONTAINS","values":["${text}"],"alsoFields":["${also}"]`);
    });
  const byPath = searchedBy("unifiedPagePathScreen", "1339609", "unifiedScreenName");
  await pagesTable.getByRole("searchbox", { name: "Search page title or path" }).fill("1339609");
  await pagesTable.getByRole("searchbox", { name: "Search page title or path" }).press("Enter");
  await byPath;
  await expect(pagesBreakdown).toHaveValue("unifiedPagePathScreen");
  await expect(pagesTable.getByRole("rowheader", { name: "unifiedPagePathScreen 1" })).toBeVisible();
  // Search results can always choose how many rows a page shows.
  const pagesRows = pagesTable.getByLabel("Rows per page");
  await expect(pagesRows).toHaveValue("25");
  const moreRows = page.waitForRequest((r) => r.url().includes("/ga4/reports") && (r.postData() ?? "").includes('"limit":50') && (r.postData() ?? "").includes("1339609"));
  await pagesRows.selectOption("50");
  await moreRows;
  // The search stays when switching between page paths and titles.
  const byTitle = searchedBy("unifiedScreenName", "1339609", "unifiedPagePathScreen");
  await pagesBreakdown.selectOption("unifiedScreenName");
  await byTitle;
  await expect(pagesTable.getByRole("searchbox", { name: "Search page title or path" })).toHaveValue("1339609");
  // Words are searched on the breakdown chosen.
  const byWord = searchedBy("unifiedScreenName", "news", "unifiedPagePathScreen");
  await pagesTable.getByRole("searchbox", { name: "Search page title or path" }).fill("news");
  await pagesTable.getByRole("searchbox", { name: "Search page title or path" }).press("Enter");
  await byWord;
  await expect(pagesBreakdown).toHaveValue("unifiedScreenName");
  await pagesTable.getByRole("button", { name: "Clear", exact: true }).click();

  // View user engagement & retention: the same Pages and screens report, marked in this topic only.
  await open("View user engagement & retention", "Overview", "Engagement overview");
  const tiles = page.getByRole("tablist", { name: "Overview metrics" });
  await expect(tiles.getByRole("tab", { name: /Average engagement time per active user\s*1s/ })).toBeVisible();
  await expect(tiles.getByRole("tab", { name: /Engaged sessions per active user\s*1/ })).toBeVisible();
  await expect(tiles.getByRole("tab", { name: /DAU \/ MAU · daily average/ })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "eventName 1" })).toBeVisible();
  await open("View user engagement & retention", "Events", "Events");
  await expect(region("Events").getByRole("rowheader", { name: "eventName 1" })).toBeVisible();
  await open("View user engagement & retention", "Pages and screens", "Pages and screens");
  await expect(topic("Understand web and/or app traffic").getByRole("link", { name: "Pages and screens" })).not.toHaveAttribute("aria-current", "page");
  await expect(region("Pages and screens").getByRole("rowheader", { name: "unifiedScreenName 1" })).toBeVisible();

  // User: attributes and tech.
  await open("User attributes", "User attributes overview", "User attributes overview");
  // Country, city and language only: no age, gender or interests cards, and no note about them.
  await expect(page.getByRole("rowheader", { name: "city 1" })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "language 1" })).toBeVisible();
  for (const removed of ["Active users by gender", "Active users by interests", "Active users by age"]) {
    await expect(page.getByRole("heading", { name: removed })).toHaveCount(0);
  }
  await expect(page.getByText("No age, gender or interests data")).toHaveCount(0);
  await open("User attributes", "Demographic details: Country", "Demographic details: Country");
  await expect(region("Demographic details").getByRole("rowheader", { name: "country 1" })).toBeVisible();
  await open("User attributes", "Audiences", "Audiences");
  await expect(region("Audiences").getByRole("rowheader", { name: "audienceName 1" })).toBeVisible();
  await open("Tech", "Overview", "Tech overview");
  await expect(page.getByRole("rowheader", { name: "platformDeviceCategory 1" })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "mobileDeviceModel 1" })).toBeVisible();
  await screenshot(page, "ga4-tech-overview-1440");
  await open("Tech", "Tech details", "Tech details");
  await expect(region("Tech details").getByRole("rowheader", { name: "browser 1" })).toBeVisible();

  // Realtime pages: every page of the last 30 minutes, searched and sorted here.
  await open(null, "Realtime pages", "Realtime pages");
  const realtimePages = region("Views by page title and screen name");
  await expect(realtimePages.getByRole("row", { name: "Home – E2E Shop 20 6 45 1" })).toBeVisible();
  await realtimePages.getByRole("button", { name: "Active users" }).click();
  await expect(realtimePages.getByRole("columnheader", { name: "Active users" })).toHaveAttribute("aria-sort", "descending");
  await realtimePages.getByRole("searchbox", { name: "Search pages and screens" }).fill("menu");
  await expect(realtimePages.getByRole("rowheader")).toHaveText([/Menu – E2E Shop/]);
  await screenshot(page, "ga4-realtime-pages-1440");

  // The removed reports have no page; on a narrow screen the tables scroll inside their card.
  await page.goto(`${propertyUrl}/reports/acquisition`);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await page.goto(`${propertyUrl}/reports/engagement-pages`);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(region("Pages and screens").getByRole("rowheader", { name: "unifiedScreenName 1" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await screenshot(page, "ga4-pages-390");
});

test("report tables search, sort, page, drill down, compare and export", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await connectProperty(page);
  // What the dashboard asks Google Analytics for (the stand-in answers every shape with the same three rows).
  const asked: { dimensions?: string[]; metrics: string[]; from?: string; to?: string; filters?: { field: string; operator: string; values: string[] }[]; orderBy?: string; desc?: boolean; offset?: number; limit?: number }[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/ga4/reports") && r.method() === "POST") asked.push(...(r.postDataJSON() as { reports: typeof asked }).reports);
  });
  const lastAsked = () => asked.at(-1)!;
  const reports = page.getByRole("navigation", { name: "Google Analytics reports" });
  await reports.getByRole("list", { name: "Tech", exact: true }).getByRole("link", { name: "Tech details" }).click();
  const tech = page.getByRole("region", { name: "Tech details", exact: true });
  await expect(tech.getByRole("rowheader", { name: "browser 1" })).toBeVisible();

  // Search: a case-insensitive "contains" filter on the breakdown, sent to Google Analytics while typing (no Enter
  // needed, as in Google Analytics).
  await tech.getByRole("searchbox", { name: "Search Browser" }).fill("chrome");
  await expect.poll(() => JSON.stringify(lastAsked().filters)).toContain('{"field":"browser","operator":"CONTAINS","values":["chrome"]}');
  await tech.getByRole("button", { name: "Clear", exact: true }).click();

  // Sort by any column: largest first, then smallest first.
  await tech.getByRole("button", { name: "New users" }).click();
  await expect(tech.getByRole("columnheader", { name: "New users" })).toHaveAttribute("aria-sort", "descending");
  await expect.poll(() => `${lastAsked().orderBy} ${lastAsked().desc}`).toBe("newUsers true");
  await tech.getByRole("button", { name: "New users" }).click();
  await expect(tech.getByRole("columnheader", { name: "New users" })).toHaveAttribute("aria-sort", "ascending");
  await expect.poll(() => `${lastAsked().orderBy} ${lastAsked().desc}`).toBe("newUsers false");

  // Pages of 25 rows at first; "Rows per page" offers 10, 25, 50, 100 and 250, and a new choice starts at page 1.
  const pager = tech.getByRole("navigation", { name: "Tech details pages" });
  await expect(pager.getByText("1–25 of 60")).toBeVisible();
  await expect(pager.getByText("Page 1 of 3")).toBeVisible();
  await pager.getByRole("button", { name: "Next page" }).click();
  await expect.poll(() => lastAsked().offset).toBe(25);
  await expect(pager.getByText("26–50 of 60")).toBeVisible();
  const rowsPerPage = pager.getByLabel("Rows per page");
  await expect(rowsPerPage.locator("option")).toHaveText(["10", "25", "50", "100", "250"]);
  await rowsPerPage.selectOption("100");
  await expect.poll(() => `${lastAsked().limit} ${lastAsked().offset}`).toBe("100 undefined");
  await expect(pager.getByText("1–60 of 60")).toBeVisible();
  await expect(pager.getByText("Page 1 of 1")).toBeVisible();
  await rowsPerPage.selectOption("10");
  await expect.poll(() => lastAsked().limit).toBe(10);
  await expect(pager.getByText("Page 1 of 6")).toBeVisible();
  await pager.getByRole("button", { name: "Next page" }).click();
  await expect.poll(() => `${lastAsked().limit} ${lastAsked().offset}`).toBe("10 10");

  // Drill-down: a value becomes a filter and the table breaks it down by the report's next dimension.
  await tech.getByRole("rowheader", { name: "browser 1" }).getByRole("button").click();
  const chips = tech.getByRole("group", { name: "Drill-down filters" });
  await expect(chips.getByText("browser 1")).toBeVisible();
  await expect(tech.getByLabel("Breakdown")).toHaveValue("deviceCategory");
  await expect.poll(() => JSON.stringify(lastAsked())).toContain('{"field":"browser","operator":"EXACT","values":["browser 1"]}');
  expect(lastAsked().dimensions).toEqual(["deviceCategory"]);
  expect(lastAsked().offset).toBeUndefined();
  await chips.getByRole("button", { name: "Remove Browser: browser 1" }).click();
  await expect(tech.getByLabel("Breakdown")).toHaveValue("browser");
  await expect(chips).toHaveCount(0);

  // The property's custom dimensions are offered as breakdowns.
  await tech.getByLabel("Breakdown").selectOption("customEvent:plan");
  await expect(tech.getByRole("rowheader", { name: "customEvent:plan 1" })).toBeVisible();
  await tech.getByLabel("Breakdown").selectOption("browser");

  // Comparison: each value's change, or the comparison period's value.
  const comparison = tech.getByRole("radiogroup", { name: "Comparison" });
  await comparison.getByRole("radio", { name: "Comparison period" }).click();
  await expect(tech.getByText("comparison period:", { exact: false }).first()).toBeAttached();

  // Export: every row (up to 10,000) as CSV or Excel.
  await tech.getByRole("button", { name: "Export" }).click();
  const csvDownload = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "CSV" }).click();
  const csv = await csvDownload;
  expect(csv.suggestedFilename()).toMatch(/^e2e-shop-tech-details-browser-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.csv$/);
  const text = (await import("node:fs")).readFileSync((await csv.path())!, "utf8");
  expect(text).toContain("Browser,Active users,Active users comparison period,Active users change (%)");
  expect(text).toContain("Engagement rate (%)");
  expect(text).toMatch(/\r\nTotal,600,600,0,/);
  expect(text).toContain("\r\nbrowser 1,300,");
  expect(lastAsked().limit).toBe(10000);
  await tech.getByRole("button", { name: "Export" }).click();
  const xlsxDownload = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Excel (.xlsx)" }).click();
  const xlsx = await xlsxDownload;
  expect(xlsx.suggestedFilename()).toMatch(/\.xlsx$/);
  expect((await import("node:fs")).statSync((await xlsx.path())!).size).toBeGreaterThan(1000);
  await screenshot(page, "ga4-table-tools-1440");

  // A new article (the stand-in has views of 1340765 only today): nothing in the period, which ends yesterday, so the
  // search looks from two years ago up to today, says when Google Analytics has it and offers those days.
  await reports.getByRole("list", { name: "Understand web and/or app traffic", exact: true }).getByRole("link", { name: "Pages and screens" }).click();
  const pagesTable = page.getByRole("region", { name: "Pages and screens", exact: true });
  await expect(pagesTable.getByRole("rowheader", { name: "unifiedScreenName 1" })).toBeVisible();
  await pagesTable.getByRole("searchbox").fill("1340765");
  await pagesTable.getByRole("searchbox").press("Enter");
  await expect(pagesTable.getByText('No page path or title contains "1340765" in this period')).toBeVisible();
  await expect(pagesTable.getByText(/^Google Analytics has 9 views for it on .+ \(today\), outside .+\. It is new/)).toBeVisible();
  const lookedUp = asked.find((q) => q.dimensions?.[0] === "date" && JSON.stringify(q.filters ?? []).includes("1340765"))!;
  await pagesTable.getByRole("button", { name: /^Show / }).click();
  await expect
    .poll(() => asked.some((q) => q.dimensions?.[0] === "unifiedPagePathScreen" && q.from === lookedUp.to && q.to === lookedUp.to))
    .toBe(true);
  await expect(page.getByRole("region", { name: "Date range" }).getByText(/· Custom range · 1 day/)).toBeVisible();
  // The stand-in still has no rows for the day: days inside the period on screen are never offered.
  await expect(pagesTable.getByText(/Search looks for the text anywhere/)).toBeVisible();
  await expect(pagesTable.getByRole("button", { name: /^Show / })).toHaveCount(0);
  await screenshot(page, "ga4-search-new-article-1440");
});
