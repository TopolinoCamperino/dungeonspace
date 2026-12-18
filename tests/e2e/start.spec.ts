import { test, expect } from "@playwright/test";
test("avvio del tavolo", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "DungeonSpace" }),
  ).toBeVisible();
});
