import { expect, test } from "@playwright/test";

test("il portale cita la fonte SRD e la sua licenza", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() =>
    localStorage.setItem(
      "sb-ds-test-auth-token",
      JSON.stringify({
        user: { id: "player", email: "player@example.test" },
        access_token: "test",
        refresh_token: "fixture",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        token_type: "bearer",
      }),
    ),
  );
  await page.route("https://ds-test.supabase.co/**", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.goto("/access");
  const footer = page.locator("footer.project-credits");
  await footer.getByText("Fonti e licenze").click();
  await expect(footer.getByText(/This work includes material/)).toBeVisible();
  await expect(
    footer.getByRole("link", { name: /creativecommons/ }),
  ).toHaveAttribute(
    "href",
    "https://creativecommons.org/licenses/by/4.0/legalcode",
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});
