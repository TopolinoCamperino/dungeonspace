import { test, expect } from "@playwright/test";

test("ingresso illustrato su telefono, tablet e desktop", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const image = page.waitForResponse((r) => r.url().includes("chamber.jpg"));
  await page.goto("/access");
  expect((await image).ok()).toBe(true);
  const heading = page.getByRole("heading", { name: "Siedi al tavolo" });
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
    // The form hangs on the door, in the middle.
    expect(Math.abs(box!.x + box!.width / 2 - width / 2)).toBeLessThan(2);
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

// Test browsers draw without a graphics card, where visitors get the still
// picture. The "sala 3D" case lifts that limit, in a small window, to walk
// through the real room.
for (const scene of ["immagine fissa", "movimento ridotto", "sala 3D"])
  test(`bussare alla porta accompagna nell’ingresso (${scene})`, async ({
    page,
    browserName,
  }) => {
    // Only Chromium is sure to offer WebGL without a screen.
    const room = scene === "sala 3D" && browserName === "chromium";
    // Drawing on the processor takes seconds per step on a shared runner.
    const patience = { timeout: room ? 25_000 : 5_000 };
    if (room) test.setTimeout(90_000);
    if (scene === "movimento ridotto")
      await page.emulateMedia({ reducedMotion: "reduce" });
    if (room)
      await page.addInitScript(() => {
        const type = WebGL2RenderingContext.prototype;
        const original = type.getParameter;
        type.getParameter = function (name: number) {
          const value = original.call(this, name);
          return typeof value === "string" &&
            /swiftshader|llvmpipe/i.test(value)
            ? "Test GPU"
            : value;
        };
      });
    await page.setViewportSize({ width: 640, height: 700 });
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
    if (room)
      await expect(page.locator(".threshold canvas.ready")).toHaveCount(
        1,
        patience,
      );
    // Knocking on the door above the form: it asks for what is missing, then submits.
    await page.mouse.click(320, 120);
    await expect(email).toBeFocused(patience);
    await email.fill("test@example.test");
    await page.mouse.click(320, 120);
    const password = page.getByLabel("Password", { exact: true });
    await expect(password).toBeFocused(patience);
    expect(logins).toBe(0);
    await password.fill("prova-per-test");
    await page.mouse.click(320, 120);
    const create = page.getByRole("button", { name: "Nuova campagna" });
    await expect(create).toBeVisible(patience);
    if (room) await expect(page.locator(".threshold.leaving")).toHaveCount(1);
    await expect(page.locator(".threshold")).toHaveCount(0, patience);
    await create.click();
    expect(logins).toBe(1);
  });

test("le tre porte cambiano modulo e conservano l’email", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/access");
  const email = page.getByLabel("Email", { exact: true });
  await email.fill("test@example.test");
  // Swiping on the room turns to the next door, never past the last one.
  const swipe = async (from: number, to: number) => {
    await page.mouse.move(from, 760);
    await page.mouse.down();
    await page.mouse.move(to, 760, { steps: 4 });
    await page.mouse.up();
  };
  await swipe(300, 100);
  await expect(
    page.getByRole("heading", { name: "Accesso via email" }),
  ).toBeVisible();
  await expect(page.getByLabel("Password", { exact: true })).toHaveCount(0);
  await swipe(300, 100);
  await expect(email).toHaveValue("test@example.test");
  await swipe(100, 300);
  await expect(
    page.getByRole("heading", { name: "Siedi al tavolo" }),
  ).toBeVisible();
  await swipe(100, 300);
  await expect(
    page.getByRole("heading", { name: "Crea il tuo account" }),
  ).toBeVisible();
  await expect(email).toHaveValue("test@example.test");
});
