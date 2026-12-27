import { test, expect } from "@playwright/test";

test("due inviti, codice temporaneo e revoca dopo la ricarica", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "sb-ds-test-auth-token",
      JSON.stringify({
        user: { id: "owner", email: "owner@example.test" },
        access_token: "test",
        refresh_token: "fixture",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        token_type: "bearer",
      }),
    ),
  );
  let rows: {
    recipient: string;
    role: string;
    id: string;
    expires_at: string;
  }[] = [];
  let offline = false;
  await page.route("https://ds-test.supabase.co/**", (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (path.endsWith("/campaigns"))
      return route.fulfill({
        json: [{ id: "room", name: "Il pozzo", owner_id: "owner" }],
      });
    if (path.endsWith("/pending_invites"))
      return offline
        ? route.fulfill({ status: 403, json: { message: "test" } })
        : route.fulfill({ json: rows });
    if (path.endsWith("/invite_member")) {
      const { email_address, member_role } = req.postDataJSON();
      const id = String(rows.length);
      rows.push({
        recipient: email_address,
        role: member_role,
        id,
        expires_at: "2099-12-20T14:30:00Z",
      });
      return route.fulfill({ json: [{ invite_id: id, code: "test-" + id }] });
    }
    if (path.endsWith("/revoke_invite"))
      rows = rows.filter((r) => r.id !== req.postDataJSON().invitation);
    return route.fulfill({ json: [] });
  });
  await page.goto("/access");
  await page.locator(".adventures button").first().click();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page
    .getByText("Invita un partecipante", { exact: true })
    .press("Enter");
  const panel = page.locator("#inviti");
  await expect(panel).toContainText(
    "Usa l’email dell’account del destinatario",
  );
  const email = panel.getByLabel("Email del destinatario");
  const first = "elena@example.test",
    second = "riccardo@example.test";
  await email.fill(first);
  await button("Genera codice").click();
  await expect(panel.getByLabel("Codice per " + first)).toHaveValue("test-0");
  await button("Nuovo invito").click();
  await expect(email).toBeFocused();
  await email.fill(first);
  await button("Genera codice").click();
  await expect(panel.getByRole("alert")).toContainText("già un invito");
  await email.fill(second);
  await panel.getByLabel("Ruolo").selectOption("dm");
  await button("Genera codice").click();
  await expect(panel.getByLabel("Codice per " + second)).toHaveValue("test-1");
  await expect(panel.locator("li")).toHaveCount(2);
  await page.reload();
  await page.getByText("Invita un partecipante", { exact: true }).click();
  await expect(panel.locator("li")).toHaveCount(2);
  await expect(panel.getByLabel(/Codice per/)).toHaveCount(0);
  await expect(panel.locator("li").last()).toContainText("Master");
  for (const width of [1440, 768, 360]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await button("Revoca invito per " + first).click();
  await panel.getByRole("button", { name: "Annulla" }).click();
  await expect(panel.locator("li")).toHaveCount(2);
  await button("Revoca invito per " + first).click();
  await button("Conferma revoca").click();
  await expect(panel.locator("li")).toHaveCount(1);
  await expect(panel.locator("li")).toContainText(second);
  offline = true;
  const chapter = panel.locator(":scope > summary");
  await chapter.click();
  await chapter.click();
  await expect(panel.getByRole("alert")).toBeVisible();
  await expect(panel.locator("li")).toHaveCount(0);
  offline = false;
  await button("Riprova").click();
  await expect(panel.locator("li")).toHaveCount(1);
});
