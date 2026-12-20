import { test, expect } from "@playwright/test";

test("ingresso del Grimorio su telefono, tablet e desktop", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const image = page.waitForResponse((r) => r.url().includes("crypt.jpg"));
  await page.goto("/access");
  expect((await image).ok()).toBe(true);
  const heading = page.getByRole("heading", { name: "Torna al tavolo" });
  const email = page.getByLabel("Email", { exact: true });
  const submit = page.getByRole("button", { name: "Accedi", exact: true });
  await expect(heading).toBeVisible();
  for (const [width, height] of [
    [1586, 992],
    [1440, 900],
    [1280, 720],
    [1024, 768],
    [768, 1024],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(submit).toBeInViewport({ ratio: 0.99 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    const box = await email.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    if (width >= 1024) expect(box!.x + box!.width).toBeLessThan(width * 0.46);
    if (process.env.DS_ENTRANCE_PREVIEW === "1")
      await page.screenshot({
        path: ".local/entrance-" + width + ".png",
        fullPage: true,
      });
  }
});

test("l’invio in corso blocca un secondo invio e mantiene leggibile l’email", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  await page.route("https://ds-test.supabase.co/**", async (route) => {
    requests++;
    await gate;
    await route.fulfill({ json: {} });
  });
  await page.goto("/access");
  await page.getByRole("button", { name: "Accedi con un link" }).click();
  const email = page.getByLabel("Email", { exact: true });
  await email.fill("test@example.test");
  await email.press("Enter");
  const pending = page.getByRole("button", { name: "Invio in corso…" });
  try {
    await expect(pending).toBeDisabled();
    await expect(email).toHaveAttribute("readonly", "");
    await expect(email).toHaveValue("test@example.test");
    await email.press("Enter");
  } finally {
    release();
  }
  await expect(page.getByRole("status")).toContainText("controlla la posta");
  expect(requests).toBe(1);
});
