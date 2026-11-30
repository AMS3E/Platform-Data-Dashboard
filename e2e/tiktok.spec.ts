import { expect, test, type Page } from "@playwright/test";

/**
 * TikTok, end to end: connect a TikTok account (Login Kit), add it, sync it and read its analytics.
 *
 * REQUIRES THE ISOLATED E2E STACK (infra/docker-compose.e2e.yml): the backend uses a test TikTok app against the
 * tiktok-mock WireMock stand-in, whose consent page (127.0.0.1:3102) redirects straight back to the dashboard's
 * callback with a code, as the real TikTok + https tunnel relay would. No real TikTok app or account is used.
 */
test.describe.configure({ mode: "serial" });

const ACCOUNT = "E2E Creator";

async function registerAndSignIn(page: Page) {
  const email = `e2e-tiktok-${Date.now()}@example.com`;
  const password = "e2e correct horse battery";
  await page.goto("/register");
  await page.getByLabel("Name").fill("E2E TikTok User");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/login\?registered=1/);
  await page.getByLabel("Email").filter({ visible: true }).fill(email);
  await page.getByLabel("Password").filter({ visible: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/overview/);
}

async function screenshot(page: Page, name: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

test("connect TikTok → add the account → sync → profile totals, measured trends and public videos", async ({ page }) => {
  test.setTimeout(150_000);
  await registerAndSignIn(page);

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

  // TikTok's current totals, and the changes the dashboard measures between syncs.
  const growth = page.getByRole("tablist", { name: "Growth" });
  await expect(growth.getByRole("tab", { name: /Followers/ }).first()).toBeVisible();
  await expect(growth.getByRole("tab", { name: /Views gained/ })).toBeVisible();
  await expect(growth.getByRole("tab", { name: /Views \(public videos\)/ })).toBeVisible();
  const totals = page.getByRole("tablist", { name: "Account totals" });
  await expect(totals.getByRole("tab", { name: /Total likes/ })).toBeVisible();
  await expect(totals.getByRole("tab", { name: /Public videos/ })).toBeVisible();

  // Public videos with their lifetime counts; a video without a title shows its description.
  await expect(page.getByText("Street food tour").first()).toBeVisible();
  await expect(page.getByText("Morning market").first()).toBeVisible();
  await screenshot(page, "tiktok-account-1280");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("heading", { name: ACCOUNT })).toBeVisible();
  await screenshot(page, "tiktok-account-390");
});
