import { test, expect } from "@playwright/test";
test("master 2D e giocatore 3D condividono porta, posizione e turno", async ({
  browser,
}, info) => {
  const dm = await browser.newPage();
  const player = await browser.newPage();
  await dm.goto("/#test-dm");
  await player.goto("/");
  await expect(dm.getByText("Master", { exact: true })).toBeVisible();
  await expect(player.getByText(/2 online/)).toBeVisible();
  await expect(player.getByText("Apri porta")).toHaveCount(0);
  await expect(player.locator("canvas")).toBeVisible();
  await expect(dm.getByRole("button", { name: "2D" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await player.getByRole("button", { name: "2D" }).click();
  await player.getByRole("button", { name: "3D" }).click();
  await expect(player.getByRole("button", { name: "3D" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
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
