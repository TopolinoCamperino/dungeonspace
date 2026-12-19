import { test, expect } from "@playwright/test";
test("la mappa riprende la posizione, riusa la vista e la nasconde alla revoca", async ({
  page,
}) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("table:player", "board:room");
    localStorage.setItem(
      "sb-ds-test-auth-token",
      JSON.stringify({
        user: { id: "player", email: "player@example.test" },
        access_token: "test",
        refresh_token: "fixture",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        token_type: "bearer",
      }),
    );
  });
  let x = 2,
    revoked = false,
    reused = false;
  await page.route("https://ds-test.supabase.co/**", async (route) => {
    const req = route.request();
    if (req.url().endsWith("/board_action")) {
      const d = req.postDataJSON();
      if (
        d.action === "move" &&
        d.piece === "lira" &&
        d.cx === 3 &&
        d.cy === 4 &&
        d.expected === "a"
      )
        x = 3;
      return route.fulfill({ status: 204 });
    }
    if (!req.url().endsWith("/read_board")) return route.fulfill({ json: [] });
    const known = req.postDataJSON().known_image === "safe";
    if (known) reused = true;
    return route.fulfill({
      json: revoked
        ? null
        : {
            version: x === 2 ? "a" : "b",
            dm: false,
            generation: 1,
            width: 640,
            height: 480,
            step: 32,
            edges: [],
            opened: [],
            image: "safe",
            png: known
              ? null
              : "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAG0lEQVR4nO3BAQEAAAABIP6f9sCCKg0AAADANSB/AALgZmIoAAAAAElFTkSuQmCC",
            tokens: [
              {
                id: "lira",
                label: "Lira",
                control: true,
                hp: "11",
                position: { x, y: 4, shared: false },
              },
              {
                id: "other",
                label: "Varek",
                control: false,
                position: { x: 10, y: 6, shared: true },
              },
            ],
          },
    });
  });
  await page.goto("/access");
  const hero = page.getByRole("button", { name: /Lira/ });
  await expect(hero).toContainText("3 · 5");
  await page.getByRole("button", { name: /Varek/ }).click();
  await expect(page.getByRole("button", { name: "Destra" })).toHaveCount(0);
  await hero.click();
  await page.getByRole("button", { name: "Destra" }).click();
  await expect(hero).toContainText("4 · 5");
  expect(reused).toBe(true);
  await page.reload();
  await expect(hero).toContainText("4 · 5");
  await page.setViewportSize({ width: 360, height: 720 });
  await page.getByLabel("Ingrandisci mappa").click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  revoked = true;
  await expect(page.getByText("In attesa della mappa")).toBeVisible({
    timeout: 8000,
  });
  await expect(page.locator("svg image")).toHaveCount(0);
  await expect(hero).toHaveCount(0);
});
