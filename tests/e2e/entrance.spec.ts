import { test, expect } from "@playwright/test";

test("ingresso illustrato su telefono, tablet e desktop", async ({ page }) => {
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

test("la password si può mostrare e torna nascosta cambiando modalità", async ({
  page,
}) => {
  await page.goto("/access");
  const password = page.getByLabel("Password", { exact: true });
  await password.fill("segreto-di-prova");
  const toggle = page.getByRole("button", { name: "Mostra password" });
  await expect(password).toHaveAttribute("type", "password");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(password).toHaveAttribute("type", "text");
  await expect(password).toHaveValue("segreto-di-prova");
  await page.getByRole("button", { name: "Crea account" }).click();
  await expect(password).toHaveAttribute("type", "password");
});

for (const reducedMotion of ["no-preference", "reduce"] as const)
  test(`bussare alla porta accompagna nell’ingresso (${reducedMotion})`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion });
    await page.setViewportSize({ width: 1586, height: 992 });
    let logins = 0;
    await page.route("https://ds-test.supabase.co/**", (route) => {
      if (!route.request().url().includes("/token"))
        return route.fulfill({ json: [] });
      logins++;
      return route.fulfill({
        json: {
          access_token: "t",
          refresh_token: "f",
          token_type: "bearer",
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: { id: "u", email: "test@example.test" },
        },
      });
    });
    await page.goto("/access");
    const email = page.getByLabel("Email", { exact: true });
    await expect(email).toBeVisible();
    // The doorway in the painting: it asks for what is missing, then submits.
    await page.mouse.click(1340, 415);
    await expect(email).toBeFocused();
    await email.fill("test@example.test");
    await page.mouse.click(1340, 415);
    const password = page.getByLabel("Password", { exact: true });
    await expect(password).toBeFocused();
    expect(logins).toBe(0);
    await password.fill("prova-per-test");
    await page.mouse.click(1340, 415);
    const create = page.getByRole("button", { name: "Nuova campagna" });
    await expect(create).toBeVisible();
    await expect(page.locator(".threshold")).toHaveCount(0);
    await create.click();
    expect(logins).toBe(1);
  });
