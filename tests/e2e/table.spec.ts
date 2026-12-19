import { test, expect } from "@playwright/test";
test("master e giocatore condividono porta, posizione e turno anche senza WebGL", async ({
  browser,
  request,
}, info) => {
  const revision = await (await request.get("/table/revision")).json();
  const reset = await request.post("/table/command", {
    data: { revision, action: { type: "reset" } },
    headers: { authorization: "Bearer test-dm" },
  });
  expect(reset.ok()).toBe(true);
  const dm = await browser.newPage();
  const player = await browser.newPage();
  await dm.goto("/#test-dm");
  await player.goto("/");
  await expect(dm.getByText("Master", { exact: true })).toBeVisible();
  await expect(player.getByText(/2 online/)).toBeVisible();
  await expect(player.getByText("Apri porta")).toHaveCount(0);
  const webgl = await player.evaluate(
    () => !!document.createElement("canvas").getContext("webgl2"),
  );
  if (info.project.name === "chromium") expect(webgl).toBe(true);
  await expect(dm.getByRole("button", { name: "2D" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  if (webgl) {
    await expect(player.locator("canvas")).toBeVisible();
    await player.getByRole("button", { name: "2D" }).click();
    await player.getByRole("button", { name: "3D" }).click();
    await expect(player.getByRole("button", { name: "3D" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  } else {
    await expect(player.getByLabel("Pianta semplificata")).toBeVisible();
    await expect(player.getByRole("button", { name: "3D" })).toBeDisabled();
  }
  await player.getByText("→", { exact: true }).click();
  await expect(player.getByRole("status")).toContainText("chiusa");
  await dm.getByText("Apri porta").click();
  await expect(player.getByText("Porta aperta")).toBeVisible();
  await player.getByText("→", { exact: true }).click();
  await expect(dm.getByTestId("pos0")).toHaveText("G5");
  await dm.getByText("Prossimo turno", { exact: false }).click();
  await player.reload();
  await expect(player.getByTestId("pos0")).toHaveText("G5");
  await expect(player.getByText("Attendi il turno di Lira.")).toBeVisible();
  await player.screenshot({ path: info.outputPath("player.png") });
  await dm.screenshot({ path: info.outputPath("dm.png") });
  await dm.close();
  await player.close();
});
test("pianta accessibile senza WebGL", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/");
  await expect(
    page.getByLabel("Pianta semplificata").getByRole("button"),
  ).toHaveCount(96);
});
test("la camera conserva turno e posizione e recupera dalla perdita WebGL", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "WebGL2 richiesto");
  await page.goto("/");
  const pos = page.getByTestId("pos0");
  await expect(pos).toBeVisible();
  const start = await pos.innerText();
  const round = await page.getByText(/^Round /).innerText();
  await page.getByLabel("Avvicina").click();
  await page.getByLabel("Ruota a destra").click();
  await page.setViewportSize({ width: 980, height: 740 });
  await page.getByLabel("Ripristina camera").click();
  await expect(page.getByLabel("Ripristina camera")).toHaveText("100%");
  await page
    .locator("canvas")
    .evaluate((canvas) => canvas.dispatchEvent(new Event("webglcontextlost")));
  await expect(
    page.getByLabel("Pianta semplificata").getByRole("button"),
  ).toHaveCount(96);
  await expect(pos).toHaveText(start);
  await expect(page.getByText(round)).toBeVisible();
});
