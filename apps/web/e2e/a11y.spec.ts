import { expect, test, type Page } from "@playwright/test";

function uniqueSuffix(): string {
  return `${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 1000)}`;
}

async function register(page: Page, name: string, email: string): Promise<void> {
  await page.goto("/en/sign-up");
  await page.getByLabel("Display name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("password123");
  await page.getByLabel("Confirm password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/en\/chat$/);
  await expect(page.getByText(`Signed in as ${name}`)).toBeVisible();
}

test("the skip link is the first stop and jumps to the main content", async ({ page }) => {
  await page.goto("/en");

  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();

  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main-content$/);
});

test("modal dialogs trap focus, close on Escape, and restore the trigger", async ({ page }) => {
  const suffix = uniqueSuffix();
  await register(page, `E2E A11y ${suffix}`, `a11y-${suffix}@example.com`);

  const trigger = page.getByRole("button", { name: "New group" });
  await trigger.click();

  const dialog = page.getByRole("dialog", { name: "Create group" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Group name")).toBeFocused();

  // Tabbing repeatedly must never leave the dialog.
  for (let index = 0; index < 12; index += 1) {
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  }

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("a failed conversations request can be retried", async ({ page }) => {
  const suffix = uniqueSuffix();
  await register(page, `E2E Retry ${suffix}`, `retry-${suffix}@example.com`);

  const conversationsRoute = /\/api\/conversations$/;
  await page.route(conversationsRoute, (route) => route.abort());
  await page.reload();

  await expect(page.getByText("Couldn't load this")).toBeVisible();

  await page.unroute(conversationsRoute);
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("No conversations yet")).toBeVisible();
});

test("the group chat header fits a narrow phone viewport", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const suffix = uniqueSuffix();
  const groupName = `Mobile group ${suffix}`;

  await register(page, `E2E Mobile ${suffix}`, `mobile-${suffix}@example.com`);

  await page.getByRole("button", { name: "New group" }).click();
  const dialog = page.getByRole("dialog", { name: "Create group" });
  await dialog.getByLabel("Group name").fill(groupName);
  await dialog.getByLabel("Description").fill("Mobile layout check");
  await dialog.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByPlaceholder("Write a message")).toBeVisible();

  await expect(page.getByRole("button", { name: "Audio call" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Video call" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Call history" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Group info" })).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
