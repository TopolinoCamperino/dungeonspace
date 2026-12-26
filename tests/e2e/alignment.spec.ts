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
  // WebKit does not show the body of a Blob to the test: read it in the page.
  await page.addInitScript(() => {
    const send = window.fetch;
    window.fetch = async (input, init) => {
      if (init?.body instanceof Blob && String(input).endsWith("/player")) {
        const bytes = new Uint8Array(await init.body.arrayBuffer());
        document.documentElement.dataset.stored = btoa(
          Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""),
        );
      }
      return send(input, init);
    };
  });
  await page.route("https://ds-test.supabase.co/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({
      json: path.endsWith("campaigns")
        ? [{ id: "room", name: "Sala", owner_id: "dm" }]
        : path.endsWith("add_campaign_map")
          ? "m1"
          : [],
    });
  });
  await page.route("**/campaign-maps/**", (route) =>
    route.fulfill({ status: 204 }),
  );
  await page.goto("/access");
  await page.locator(".adventures button").first().click();
  await page.getByText("Mappe", { exact: true }).click();
  await page.getByRole("button", { name: "Le tue", exact: true }).click();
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
  await form.getByText("Allinea la versione giocatori").click();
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
  await form.getByLabel(/Posso usare questa mappa/).check();
  await form.locator('[name="title"]').fill("Sala");
  await form.locator('[name="rights"]').fill("Fixture");
  const pending = page.waitForRequest(
    (r) =>
      r.method() === "PUT" && r.url().endsWith("/campaign-maps/room/m1/player"),
  );
  await form.getByRole("button", { name: "Carica la mappa" }).click();
  await pending;
  const stored = (await page.locator("html").getAttribute("data-stored"))!;
  const pixels = await page.evaluate(async (png) => {
    const img = new Image();
    img.src = "data:;base64," + png;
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
  }, stored);
  const covered = [16, 22, 30, 255],
    player = [0, 255, 0, 255];
  expect(pixels[0]).toBe(400);
  // The picture is compressed: colours may move a little.
  [...covered, ...player, ...(affine ? covered : player)].forEach((value, i) =>
    expect(Math.abs(pixels[i + 1] - value)).toBeLessThan(12),
  );
  // The form is ready for the next map.
  await expect(form.locator('[name="title"]')).toHaveValue("");
}
