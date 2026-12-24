import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

const panel = (page: Page, name: string) =>
  page.getByRole("article", { exact: true, name });
const lastCall = (page: Page) =>
  page.getByRole("region", { name: "Last call" });

async function loaded(page: Page) {
  await expect(page.getByText("Up to date")).toHaveCount(4);
}

test.describe("swr-catalyst demo", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?delay=100");
    await loaded(page);
  });

  test("has no accessibility violations, with an error on screen too", async ({
    page,
  }) => {
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await page.getByLabel("Fail next").check();
    await page.getByRole("button", { name: "Add member" }).click();
    await expect(lastCall(page)).toContainText("Failed with 500");
    // The highlight fades in 900 ms, and axe would read the contrast of a frame in between.
    await page.waitForFunction(() => document.getAnimations().length === 0);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });

  test("matches the loaded screen", async ({ page }) => {
    await expect(page.locator(".page")).toHaveScreenshot("loaded.png");
  });

  test("adds a member: only the members group lights up and refetches", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Add member" }).click();

    await expect(lastCall(page)).toContainText('mutateByGroup("members"');
    await expect(panel(page, "Members")).toContainText("Gabi");
    await expect(panel(page, "Pending payments")).toContainText("2payments");
    for (const name of ["Members", "Pending payments"]) {
      await expect(panel(page, name)).toHaveAttribute("data-lit", "members");
    }
    for (const name of ["Member", "Invoice"]) {
      await expect(panel(page, name)).not.toHaveAttribute("data-lit");
      await expect(panel(page, name)).toContainText("fetched 1×");
    }
  });

  test("renames the open member from the API answer", async ({ page }) => {
    await page.getByRole("button", { name: "Rename Carla" }).click();

    await expect(panel(page, "Member")).toContainText("Carla Souza");
    await expect(panel(page, "Member")).toContainText("fetched 1×");
    await expect(panel(page, "Members")).toContainText("Carla Souza");
    await expect(lastCall(page)).toContainText('mutateById("members")');
  });

  test("pays the invoice, clearing billing first", async ({ page }) => {
    // Long enough for the empty state to be seen under load.
    await page.goto("/?delay=1000");
    await loaded(page);
    await page.getByLabel("Clear first").check();
    await page.getByRole("button", { name: "Pay invoice" }).click();

    await expect(panel(page, "Invoice")).toContainText("No data. Fetching…");
    await expect(panel(page, "Pending payments")).toContainText("No data");
    await expect(panel(page, "Members")).toContainText("Up to date");
    await expect(panel(page, "Invoice")).toContainText("Paid");
    await expect(lastCall(page)).toContainText("{ clear: true }");
    for (const name of ["Pending payments", "Invoice"]) {
      await expect(panel(page, name)).toHaveAttribute("data-lit", "billing");
    }
  });

  test("hides billing from the Team role, then logs out", async ({ page }) => {
    await page.getByLabel("Role").selectOption("team");

    await expect(panel(page, "Invoice")).toContainText("No access");
    await expect(lastCall(page)).toContainText(
      'resetCache(["me"], { revalidate: true })'
    );
    await expect(page.getByText("Ana", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page.getByText("Empty", { exact: true })).toHaveCount(4);
    await expect(page.getByText("Ana", { exact: true })).toHaveCount(0);
    await expect(lastCall(page)).toContainText("resetCache()");
  });

  test("works from the keyboard and announces the call", async ({
    browserName,
    page,
  }) => {
    // Safari moves focus to buttons with Option+Tab only.
    const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
    const add = page.getByRole("button", { name: "Add member" });
    await add.focus();
    await page.keyboard.press(tab);
    await expect(
      page.getByRole("button", { name: "Rename Carla" })
    ).toBeFocused();
    await page.keyboard.press(`Shift+${tab}`);
    await page.keyboard.press("Enter");

    const live = lastCall(page).locator("[aria-live=polite]");
    await expect(live).toContainText('mutateByGroup("members"');
    await expect(panel(page, "Members")).toContainText("Gabi");
  });
});
