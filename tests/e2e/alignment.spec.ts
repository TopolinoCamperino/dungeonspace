import { test, expect, type Page } from "@playwright/test";

test("allinea la variante in scala uniforme", ({ page }) =>
  verifyAlignment(page, false));
test("compensa le proporzioni diverse con un terzo punto", ({ page }) =>
  verifyAlignment(page, true));

async function verifyAlignment(page: Page, affine: boolean) {
  await page.addInitScript(() =>
    localStorage.setItem(
      "sb-ds-test-auth-token",
      JSON.stringify({
        user: { id: "dm", email: "dm@example.test" },
        access_token: "test",
        refresh_token: "fixture",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        token_type: "bearer",
      }),
    ),
  );
  await page.route("https://ds-test.supabase.co/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({
      json: path.endsWith("campaigns")
        ? [{ id: "room", name: "Sala", owner_id: "dm" }]
        : [],
    });
  });
  await page.goto("/access");
  await page.locator(".adventures button").first().click();
  await page.getByText("Mappe private · master", { exact: true }).click();
  const form = page
    .locator("form")
    .filter({ has: page.locator('[name="original"]') });
  const images = await page.evaluate(
    (stretch) =>
      [400, 200].map((size) => {
        const c = document.createElement("canvas");
        c.width = c.height = size;
        if (stretch && size === 200) c.height = 100;
        const ctx = c.getContext("2d")!;
        ctx.fillStyle = size === 400 ? "red" : "lime";
        ctx.fillRect(0, 0, size, size);
        return c.toDataURL().split(",")[1];
      }),
    affine,
  );
  for (const [i, name] of ["original", "variant"].entries()) {
    await form.locator('[name="' + name + '"]').setInputFiles({
      name: name + ".png",
      mimeType: "image/png",
      buffer: Buffer.from(images[i], "base64"),
    });
  }
  await form.getByText("Allinea la variante all’originale").click();
  await form.getByText("Allinea con punti comuni").click();
  const original = form.getByLabel("Originale", { exact: true }),
    variant = form.getByLabel("Variante", { exact: true });
  // Firefox può arrotondare i clic dopo lo scorrimento tra i due canvas.
  // Misuriamo la quota effettiva di ogni clic in pixel dell’immagine.
  const mark = async (canvas: typeof original, x: number, y = 80) => {
    await canvas.evaluate((el: HTMLCanvasElement) => {
      el.addEventListener(
        "click",
        (event) => {
          const rect = el.getBoundingClientRect();
          el.dataset.clickY = String(
            ((event.clientY - rect.top) * el.height) / rect.height,
          );
        },
        { once: true },
      );
    });
    await canvas.click({ position: { x, y } });
    return Number(await canvas.getAttribute("data-click-y"));
  };
  const originalA = await mark(original, 100);
  await mark(original, 200);
  const variantA = await mark(variant, 40);
  await mark(variant, 40);
  await expect(form.getByRole("alert")).toContainText("distinti");
  await form.getByText("Annulla ultimo punto · Variante").click();
  await mark(variant, 140);
  await expect(form.getByRole("status")).toContainText("Scala 2.000");
  if (affine) {
    await form.getByLabel(/Confermo l’allineamento/).check();
    await form.getByLabel(/Proporzioni diverse/).check();
    await expect(form.getByLabel("Confronto delle mappe")).toHaveCount(0);
    const originalC = await mark(original, 100, 130);
    const variantC = await mark(variant, 40, 180);
    const status = form.getByRole("status");
    await expect(status).toContainText("Scala X 2.000 · Scala Y");
    const scaleY = (await status.innerText()).match(/Scala Y ([\d.]+)/);
    const expectedY = (originalC - originalA) / (variantC - variantA);
    expect(Math.abs(expectedY - 1)).toBeLessThan(0.03);
    expect(Number(scaleY?.[1])).toBeCloseTo(expectedY, 2);
    await expect(form.getByLabel(/Confermo l’allineamento/)).not.toBeChecked();
  }
  await form.getByRole("slider").press("End");
  await form.getByLabel(/Confermo l’allineamento/).check();
  await form.getByLabel(/Confermo i diritti/).check();
  await form.locator('[name="title"]').fill("Sala");
  await form.locator('[name="rights"]').fill("Fixture");
  const pending = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().endsWith("/save_map"),
  );
  await form.getByText("Salva mappa privata").click();
  const { player_png } = (await pending).postDataJSON();
  const pixels = await page.evaluate(async (png) => {
    const img = new Image();
    img.src = "data:image/png;base64," + png;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = c.height = 400;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    return [
      img.width,
      ...ctx.getImageData(5, 100, 1, 1).data,
      ...ctx.getImageData(200, 100, 1, 1).data,
      ...ctx.getImageData(200, 170, 1, 1).data,
    ];
  }, player_png);
  const covered = [16, 22, 30, 255],
    player = [0, 255, 0, 255];
  expect(pixels).toEqual([
    400,
    ...covered,
    ...player,
    ...(affine ? covered : player),
  ]);
  await expect(form.getByText("Allinea con punti comuni")).toBeVisible();
}
