import { expect, test } from "@playwright/test";

function uniqueEmail(): string {
  return `e2e-${Date.now()}-${Math.floor(Math.random() * 100_000)}@example.com`;
}

test("landing page renders and switches language", async ({ page }) => {
  await page.goto("/en");

  await expect(page.getByRole("heading", { level: 1 })).toContainText("Chat and call");

  await page.getByRole("button", { name: "Switch language" }).click();

  await expect(page).toHaveURL(/\/bn$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("চ্যাট");
});

test("protected chat route redirects to sign in", async ({ page }) => {
  await page.goto("/en/chat");

  await expect(page).toHaveURL(/\/en\/sign-in/);
});

test("register, sign out, then sign in", async ({ page }) => {
  const email = uniqueEmail();

  await page.goto("/en/sign-up");
  await page.getByLabel("Display name").fill("E2E Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("password123");
  await page.getByLabel("Confirm password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/en\/chat$/);
  await expect(page.getByText("Signed in as E2E Tester")).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/en$/);

  await page.goto("/en/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("password123");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(/\/en\/chat$/);
});

test("guest can enter chat with a temporary name", async ({ page }) => {
  await page.goto("/en/sign-in");
  await page.getByRole("button", { name: "Continue as guest" }).click();

  await expect(page).toHaveURL(/\/en\/chat$/);
  await expect(page.getByText("Guest", { exact: true })).toBeVisible();
  await expect(page.getByText(/Guest-\d{4}/).first()).toBeVisible();
});

test("sign up shows a password mismatch error", async ({ page }) => {
  await page.goto("/en/sign-up");
  await page.getByLabel("Display name").fill("Mismatch User");
  await page.getByLabel("Email").fill(uniqueEmail());
  await page.getByLabel("Password", { exact: true }).fill("password123");
  await page.getByLabel("Confirm password").fill("different123");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByText("Passwords do not match.")).toBeVisible();
});
