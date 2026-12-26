import { test, expect } from "@playwright/test";
test("la mappa riprende la posizione, riusa la vista e la nasconde alla revoca", async ({
  page,
  browserName,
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
  const sheets = [
    { sheet_id: "one", data: { fields: { Nome: "Lira", PF: "11" } } },
    { sheet_id: "two", data: { fields: { Nome: "Ivo", PF: "17" } } },
  ];
  await page.route("https://ds-test.supabase.co/**", async (route) => {
    const req = route.request();
    if (new URL(req.url()).pathname.endsWith("/sheets"))
      return route.fulfill({ json: sheets });
    if (req.url().endsWith("/board_walk")) {
      const d = req.postDataJSON();
      const [start, end] = d.way;
      if (
        d.piece === "lira" &&
        d.scene === 1 &&
        String(start) === "2,4" &&
        String(end) === "3,4"
      )
        x = 3;
      return route.fulfill({ json: 1 });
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
  // The arrows move only what one controls.
  await page.keyboard.press("ArrowRight");
  await expect(page.getByLabel("Pedina Varek")).toBeVisible();
  await expect(hero).toContainText("3 · 5");
  await hero.click();
  await page.keyboard.press("ArrowRight");
  await expect(hero).toContainText("4 · 5");
  expect(reused).toBe(true);
  await page.reload();
  await expect(hero).toContainText("4 · 5");
  await page.setViewportSize({ width: 360, height: 720 });
  const tab = (name: string) => page.getByRole("button", { name, exact: true });
  // On a phone the panel opens on request, and the turns stay in sight.
  await expect(page.locator(".board-panel")).toBeHidden();
  await tab("Chat").click();
  await expect(hero).toBeVisible();
  await page.getByLabel("Messaggio o tiro").fill("Appunto in corso");
  await page.getByText("Opzioni di tiro e visibilità").click();
  await page.getByLabel("Solo io e i master").check();
  await tab("Scheda").click();
  const people = page.getByRole("list", { name: "Personaggi" });
  await expect(people.getByRole("button")).toHaveCount(2);
  // On a phone the sheet opens over the table, not in another window.
  await people.getByRole("button", { name: "Ivo" }).click();
  const sheet = page.getByRole("dialog", { name: "Ivo", exact: true });
  await expect(sheet.locator(".field-sheet .hp")).toContainText("17");
  // What changes at the table reaches the sheet already open.
  sheets[1].data.fields.PF = "16";
  await expect(sheet.locator(".field-sheet .hp")).toContainText("16", {
    timeout: 15000,
  });
  await sheet.getByRole("button", { name: "Chiudi scheda" }).click();
  await tab("Diario").click();
  await expect(page.getByText("Registra voce")).toHaveCount(0);
  await tab("Chat").click();
  await expect(page.getByLabel("Solo io e i master")).toBeChecked();
  await expect(page.getByLabel("Messaggio o tiro")).toHaveValue(
    "Appunto in corso",
  );
  sheets.pop();
  await tab("Scheda").click();
  await expect(people.getByRole("button")).toHaveCount(1);
  await expect(people).toContainText("11 PF");
  await tab("Scheda").click();
  await expect(page.locator(".board-panel")).toBeHidden();
  await tab("Griglia").click();
  await expect(page.locator("svg rect[fill='url(#cells)']")).toHaveCount(0);
  await tab("Misura").click();
  const map = page.getByLabel("Mappa tattica");
  const rect = (await map.boundingBox())!;
  for (const [x, y] of [
    [1, 1],
    [4, 5],
  ])
    await map.click({
      position: {
        x: (rect.width * (x + 0.5)) / 20,
        y: (rect.height * (y + 0.5)) / 15,
      },
    });
  await expect(page.getByText("Distanza · 4 caselle · 20 ft")).toBeVisible();
  await expect(hero).toContainText("4 · 5");
  await tab("Seleziona").click();
  await page.setViewportSize({ width: 320, height: 720 });
  const enlarge = tab("Ingrandisci mappa");
  await enlarge.click();
  const reset = page.getByRole("button", { name: /Ripristina zoom/ });
  await expect(reset).toBeInViewport({ ratio: 1 });
  await expect(reset).toHaveText("150%");
  if (browserName === "webkit" && process.platform === "linux") {
    // On the Linux runner Shift+Tab skips native buttons in WebKit.
    await reset.focus();
  } else {
    await enlarge.focus();
    await page.keyboard.press("Shift+Tab");
  }
  await expect(reset).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(reset).toHaveText("100%");
  await expect(tab("Riduci mappa")).toBeDisabled();
  const controls = page.locator(".map-rail button, .board-tools button");
  await expect(controls).toHaveCount(9);
  // The zoom lies on the map, the tools in one row below it.
  for (const group of [".map-rail", ".board-tools"]) {
    let right = 0;
    for (const control of await page.locator(group + " button").all()) {
      const box = (await control.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(right);
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      right = box.x + box.width;
    }
    expect(right).toBeLessThanOrEqual(320);
  }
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

test("il master avanza il turno e applica il danno alla pedina scelta", async ({
  page,
}) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("table:dm", "board:room");
    localStorage.setItem(
      "sb-ds-test-auth-token",
      JSON.stringify({
        user: { id: "dm", email: "dm@example.test" },
        access_token: "test",
        refresh_token: "fixture",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        token_type: "bearer",
      }),
    );
  });
  const damageIds: string[] = [];
  let version = 1,
    hp = 12,
    current = "hero";
  await page.route("https://ds-test.supabase.co/**", (route) => {
    const request = route.request();
    if (request.url().includes("/campaigns?"))
      return route.fulfill({ json: [{ name: "L’abbazia sommersa" }] });
    if (request.url().endsWith("/sheets"))
      return route.fulfill({
        json: [
          { sheet_id: "hero", data: { fields: { Nome: "Lira", PF: "11" } } },
          {
            sheet_id: "enemy",
            data: { fields: { Nome: "Custode", PF: String(hp) } },
          },
        ],
      });
    if (request.url().endsWith("/table_people"))
      return route.fulfill({
        json: [{ id: "player", name: "Mara", role: "player", online: true }],
      });
    if (request.url().endsWith("/messages"))
      return route.fulfill({
        json: [
          {
            sender: "dm",
            request: "roll",
            sent: "2026-01-01T20:20:00Z",
            content: "/r 1d20+3",
            mode: "normal",
            result: { dice: [14], bonus: 3, total: 17 },
          },
        ],
      });
    if (request.url().endsWith("/end_turn")) {
      const d = request.postDataJSON();
      if (d.sid !== "session" || d.piece !== current || d.round !== 3)
        return route.fulfill({ status: 409, json: { code: "PT409" } });
      current = "enemy";
      version++;
      return route.fulfill({ status: 204 });
    }
    if (request.url().endsWith("/table_points")) {
      const d = request.postDataJSON();
      if (d.sid !== "session" || d.piece !== "enemy" || d.kind !== "damage")
        return route.fulfill({ status: 400, json: { code: "22023" } });
      if (!damageIds.includes(d.rid)) hp -= d.points;
      damageIds.push(d.rid);
      version++;
      // Counted, but the answer is lost: the page repeats the same request.
      if (damageIds.length === 1) return route.abort("connectionreset");
      return route.fulfill({ status: 204 });
    }
    if (!request.url().endsWith("/read_board"))
      return route.fulfill({ json: [] });
    return route.fulfill({
      json: {
        version: String(version),
        dm: true,
        generation: 1,
        width: 640,
        height: 480,
        step: 32,
        edges: [],
        opened: [],
        image: "map",
        png: "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAG0lEQVR4nO3BAQEAAAABIP6f9sCCKg0AAADANSB/AALgZmIoAAAAAElFTkSuQmCC",
        combat: {
          sid: "session",
          round: 3,
          current,
          paused: false,
          order: [
            { id: "hero", score: 18 },
            { id: "enemy", score: 12 },
          ],
        },
        tokens: [
          {
            id: "enemy",
            label: "Custode",
            control: true,
            hp: String(hp),
            position: { x: 10, y: 6, shared: true },
          },
          {
            id: "hero",
            label: "Lira",
            control: true,
            hp: "11",
            position: { x: 5, y: 4, shared: true },
          },
        ],
      },
    });
  });
  await page.goto("/access");
  await expect(page.locator(".board-token").first()).toContainText("Lira");
  await expect(page.getByRole("status")).toHaveText("Turno di Lira");
  await expect(page.getByRole("log")).toContainText("17");
  for (const width of [1440, 768, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(
      page.getByRole("button", { name: "Chat", exact: true }),
    ).toHaveAttribute("aria-pressed", String(width === 1440));
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  const enemy = page.getByRole("button", { name: /Custode/ }).first();
  await enemy.click();
  await page.getByLabel("Punti ferita").fill("4");
  await page.getByRole("button", { name: "Danno", exact: true }).click();
  await expect.poll(() => damageIds.length).toBe(2);
  expect(damageIds[1]).toBe(damageIds[0]);
  await expect(page.getByText(/Conferma assente/)).toHaveCount(0);
  await expect(enemy).toContainText("8 PF");
  await page.getByRole("button", { name: "Turno successivo" }).click();
  await expect(enemy).toHaveAttribute("aria-current", "step");
  await page.reload();
  await expect(page.getByRole("status")).toHaveText("Turno di Custode");
  await expect(enemy).toContainText("8 PF");
  await page.getByRole("button", { name: "Scheda", exact: true }).click();
  const names = page.getByRole("list", { name: "Personaggi" });
  const unfold = async (name: string) => {
    const opening = page.waitForEvent("popup");
    await names.getByRole("button", { name }).click();
    return opening;
  };
  const [first, second] = [await unfold("Custode"), await unfold("Lira")];
  await expect(first.locator(".field-sheet .hp")).toContainText("8");
  await expect(second.locator(".identity h3")).toHaveText("Lira");
  // The same name again brings its window forward, without a third one.
  await names.getByRole("button", { name: "Custode" }).click();
  expect(page.context().pages()).toHaveLength(3);
  // A refused window opens the sheet in the page.
  await second.close();
  await page.evaluate(() => {
    window.open = () => null;
  });
  await names.getByRole("button", { name: "Lira" }).click();
  const inside = page.getByRole("dialog", { name: "Lira", exact: true });
  await expect(inside.getByRole("alert")).toContainText("Consenti i popup");
  await inside.getByRole("button", { name: "Chiudi scheda" }).click();
  await page.getByRole("button", { name: "Diario", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Visibilità", exact: true })
    .selectOption("player", { timeout: 5000 });
  await expect(page.locator('#diario select[name="viewer"]')).toHaveValue(
    "player",
  );
  // Out of the table the window stays, and is only read.
  await page.getByRole("button", { name: "Campagne", exact: true }).click();
  await expect(first.locator(".field-sheet")).toHaveCount(0);
  await expect(first.locator(".identity h3")).toHaveText("Custode");
});
