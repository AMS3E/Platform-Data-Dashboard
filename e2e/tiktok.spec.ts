import { expect, test, type Page } from "@playwright/test";
import { registerAndSignIn } from "./support/auth";

/**
 * TikTok, end to end: connect a TikTok account (Login Kit), add it, sync it and read its analytics.
 *
 * REQUIRES THE ISOLATED E2E STACK (infra/docker-compose.e2e.yml): the backend uses a test TikTok app against the
 * tiktok-mock WireMock stand-in, whose consent page (127.0.0.1:3102) redirects straight back to the dashboard's
 * callback with a code, as the real TikTok + https tunnel relay would. No real TikTok app or account is used.
 */
test.describe.configure({ mode: "serial" });

const ACCOUNT = "E2E Creator";

async function screenshot(page: Page, name: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

test("connect TikTok → add the account → sync → profile totals, measured trends and public videos", async ({ page }) => {
  test.setTimeout(150_000);
  await registerAndSignIn(page, { name: "E2E TikTok User", emailPrefix: "e2e-tiktok" });

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Connected platforms" }).click();
  const card = page.getByRole("group", { name: "TikTok" });
  await expect(card).toBeVisible();
  // What TikTok provides and who can sign in (in the card's collapsed details).
  await expect(card.getByText(/Login Kit and the Display API/)).toBeAttached();
  await expect(card.getByText(/only accounts added as target users of its sandbox can sign in/)).toBeAttached();
  await card.getByRole("button", { name: "Connect TikTok" }).click();
  await expect(page).toHaveURL(/\/platforms\/connections\/[0-9a-f-]{36}\/select\?result=connected/, { timeout: 20_000 });

  // One sign-in is one TikTok account, listed with TikTok's own counts.
  const checkbox = page.getByRole("checkbox", { name: new RegExp(ACCOUNT) });
  await expect(checkbox).toBeVisible();
  await expect(page.getByText("@e2ecreator").first()).toBeVisible();
  await screenshot(page, "tiktok-select-1280");
  await checkbox.check();
  await page.getByRole("button", { name: "Add 1 selected account" }).click();
  await expect(page.getByText("Added — initial sync queued")).toBeVisible();

  // The sign-in shows when TikTok's refresh token ends (refresh_expires_in: one year).
  await page.getByRole("link", { name: "Back to connected platforms" }).click();
  await expect(card.getByText(ACCOUNT).first()).toBeVisible();
  await expect(card.getByText(/Sign-in ends/)).toBeVisible();

  // Cache Components keeps visited pages mounted but hidden: take the link from the Analytics page's TikTok section.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Analytics" }).click();
  const tiktokSection = page.getByRole("region", { name: /TikTok · 1 account/ });
  await expect(tiktokSection).toBeVisible();
  await tiktokSection.getByRole("link", { name: ACCOUNT, exact: true }).click();
  await expect(page).toHaveURL(/\/analytics\/tiktok\/[0-9a-f-]{36}/);
  await expect(page.getByRole("heading", { name: ACCOUNT })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Sync status: Synced/ })).toBeVisible({ timeout: 90_000 });
  await page.reload();

  // The same date filter as YouTube and Facebook. TikTok gives current totals only, so on its page the presets end on
  // the account's newest saved day (today's sync), and the top bar shows the same range as the page's filter bar.
  const dateRange = page.getByRole("region", { name: "Date range" });
  await expect(dateRange.getByRole("radiogroup", { name: "Quick date ranges" })).toBeVisible();
  await expect(dateRange.getByText(/TikTok reports current totals only, saved once a day since/)).toBeVisible();
  const pageRange = (await dateRange.getByRole("button", { name: /open the calendar/ }).locator("span.font-semibold").textContent())!;
  const topBar = page.getByRole("button", { name: /change period/ });
  await expect(topBar).toContainText(pageRange);

  // The same performance overview as YouTube and Facebook (labelled rows of cards, Export Excel, Customize; a card
  // picks the chart), in TikTok's order: what the period has on its own first, then the account's totals.
  await expect(page.getByRole("heading", { name: "Performance overview" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Export Excel" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Customize" })).toBeVisible();
  const period = page.getByRole("tablist", { name: /^Performance · / });
  const gained = page.getByRole("tablist", { name: /^Gained/ });
  const totals = page.getByRole("tablist", { name: /^Account totals · as of / });
  await expect(period.getByRole("tab")).toHaveCount(4);
  await expect(gained.getByRole("tab")).toHaveCount(3);
  await expect(totals.getByRole("tab")).toHaveCount(6);
  // The six account totals; large counts are compact on the cards (the full value is in the title). Engagement
  // (likes + comments + shares of the public videos) is added up by the dashboard, with its rate: 11,796 / 154,500.
  const followers = totals.getByRole("tab", { name: /^Followers/ });
  await expect(followers).toContainText("12,480");
  await expect(totals.getByRole("tab", { name: /^Video views/ })).toContainText("154.5K");
  await expect(totals.getByRole("tab", { name: /^Engagement/ })).toContainText(/11,796.*7\.6% engagement rate/);
  await expect(totals.getByRole("tab", { name: /^Total likes/ })).toContainText("356.2K");
  await expect(totals.getByRole("tab", { name: /^Total videos/ })).toContainText("3");
  await expect(totals.getByRole("tab", { name: /^Following/ })).toContainText("87");
  // TikTok has no past values: the previous period has no total until the dashboard has saved enough days.
  await expect(followers).toContainText(/Recorded since \w{3} \d+ · compared once \w{3} \d+(, \d{4})? is saved/);
  // What the totals gained is measured between saved days: from the day after the first one.
  await expect(gained.getByRole("tab", { name: /^Followers gained/ })).toContainText(/Measured from/);
  // Another preset keeps today's totals (the period still ends on the newest saved day).
  await dateRange.getByRole("radio", { name: "Last 7 days" }).click();
  await expect(followers).toContainText("12,480");

  // The period row follows the filter: the videos published in it (TikTok's publish dates: Nov 18, 24 and 30, 2026),
  // with the sums of their lifetime counts. The video table lists the same videos, or all of them.
  await dateRange.getByRole("radio", { name: "Last 2 years" }).click();
  await expect(period.getByRole("tab", { name: /^Videos published/ })).toContainText("3");
  await expect(period.getByRole("tab", { name: /^Views/ })).toContainText("154.5K"); // 98,000 + 41,000 + 15,500
  await expect(period.getByRole("tab", { name: /^Likes/ })).toContainText("11,200"); // 7,400 + 2,900 + 900
  // Engagement: 11,200 likes + 427 comments + 169 shares, 7.6% of their views.
  await expect(period.getByRole("tab", { name: /^Engagement/ })).toContainText(/11,796.*7\.6% of their views/);
  // The page opens on a chart of what was published each day (TikTok's only daily values): views of those videos.
  await expect(period.getByRole("tab", { name: /^Views/ })).toHaveAttribute("aria-selected", "true");
  const viewsPanel = page.getByRole("tabpanel", { name: "Views of published videos" });
  await expect(viewsPanel.getByText(/^Total\s*154,500/)).toBeVisible();
  await expect(viewsPanel.getByRole("img", { name: /Views of published videos by day/ })).toBeVisible();
  await period.getByRole("tab", { name: /^Videos published/ }).click();
  await expect(page.getByRole("tabpanel", { name: "Videos published" }).getByText(/^Total\s*3/)).toBeVisible();

  // A gain needs totals saved on two consecutive days, and says so.
  await gained.getByRole("tab", { name: /^Followers gained/ }).click();
  await expect(page.getByRole("tabpanel", { name: "Followers gained" }).getByText("No change measured in this period yet")).toBeVisible();
  // The totals' own chart starts after a second saved day, and says so.
  await followers.click();
  await expect(followers).toHaveAttribute("aria-selected", "true");
  const panel = page.getByRole("tabpanel", { name: "Followers" });
  await expect(panel.getByText(/^Tracking started on/)).toBeVisible();
  await expect(panel.getByText(/saves TikTok's totals once a day; the chart appears from the second saved day/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Videos" }).getByText(/^3 published/)).toBeVisible();
  await page.getByRole("radiogroup", { name: "Published" }).getByRole("radio", { name: "All" }).click();
  await expect(page.getByRole("region", { name: "Videos" }).getByText("3 items")).toBeVisible();

  // Public videos with their lifetime counts as of the end of the period; a video without a title shows its description.
  const videos = page.getByRole("region", { name: "Videos" });
  await expect(page.getByText("Street food tour").first()).toBeVisible();
  await expect(page.getByText("Morning market").first()).toBeVisible();
  await expect(videos.getByText("98K")).toBeVisible();
  // The caption under the title, and the video's engagement (7,400 + 310 + 120).
  await expect(videos.getByText("Street food tour #phnompenh")).toBeVisible();
  await expect(videos.getByRole("columnheader", { name: "Engagement" })).toBeVisible();
  await expect(videos.getByText("7.8K")).toBeVisible();
  await screenshot(page, "tiktok-account-1280");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("heading", { name: ACCOUNT })).toBeVisible();
  await screenshot(page, "tiktok-account-390");

  await page.setViewportSize({ width: 1280, height: 900 });

  // A period that ended before the first save (November, before today's first sync) still shows its own videos: those
  // published in it (Nov 18 and 24), with their newest lifetime counts. TikTok gives no older totals, so one note takes
  // the place of the Gained and Account totals rows.
  await dateRange.getByRole("radio", { name: "Custom range" }).click();
  const picker = page.getByRole("dialog", { name: "Choose a date range" });
  await picker.getByLabel("Start date", { exact: true }).fill("2026-11-01");
  await picker.getByLabel("End date", { exact: true }).fill("2026-11-25");
  await picker.getByRole("button", { name: "Apply" }).click();
  await expect(period.getByRole("tab", { name: /^Videos published/ })).toContainText(/^Videos published\s*2(?!\d)/);
  await expect(period.getByRole("tab", { name: /^Views/ })).toContainText("56,500"); // 41,000 + 15,500
  await expect(period.getByRole("tab", { name: /^Likes/ })).toContainText("3,800"); // 2,900 + 900
  await expect(page.getByRole("tabpanel", { name: "Views of published videos" }).getByText(/^Total\s*56,500/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Account totals and gains" })).toContainText(/This period ended before that/);
  await expect(gained).toHaveCount(0);
  await expect(totals).toHaveCount(0);
  await expect(videos.getByText("41K")).toBeVisible();
  await dateRange.getByRole("radio", { name: "Last 2 years" }).click();
  await expect(totals.getByRole("tab", { name: /^Followers/ })).toContainText("12,480");

  // Leaving the TikTok page gives the presets back their dashboard-wide end (the newest complete day).
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Overview" }).click();
  await expect(page).toHaveURL(/\/overview/);
  await expect(topBar).not.toContainText(pageRange);

  // There the range ends before today's TikTok snapshot, so the TikTok card reads through TikTok's newest saved day,
  // and says so; its other figures are TikTok's totals.
  const tiktokCard = page.getByRole("group", { name: "TikTok" });
  await expect(tiktokCard).toContainText(/Followers · through/);
  await expect(tiktokCard).toContainText("12,480");
  await expect(tiktokCard.getByText("Engagement")).toBeVisible();
  await expect(tiktokCard.getByText("Total videos")).toBeVisible();

  // Content Performance (all platforms): TikTok videos show their newest saved values too.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Content Performance" }).click();
  await expect(page).toHaveURL(/\/content/);
  await expect(page.getByText("Street food tour").first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "98K" }).first()).toBeVisible();
});
