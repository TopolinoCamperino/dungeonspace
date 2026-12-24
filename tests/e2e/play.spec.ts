import { test, expect, type Page } from "@playwright/test";

const png =
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAG0lEQVR4nO3BAQEAAAABIP6f9sCCKg0AAADANSB/AALgZmIoAAAAAElFTkSuQmCC";

async function enter(page: Page, id: string, board = false) {
  await page.addInitScript(
    ([id, board]) => {
      if (board) sessionStorage.setItem("table:" + id, "board:room");
      localStorage.setItem(
        "sb-ds-test-auth-token",
        JSON.stringify({
          user: { id, email: id + "@example.test" },
          access_token: "test",
          refresh_token: "fixture",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          token_type: "bearer",
        }),
      );
    },
    [id, board] as const,
  );
}

test("la pedina trascinata cammina attorno al muro e la porta si apre dalla mappa", async ({
  page,
}) => {
  await enter(page, "dm", true);
  const steps: string[] = [],
    said: string[] = [];
  let version = 1,
    at = { x: 2, y: 2 },
    opened: number[] = [];
  await page.route("https://ds-test.supabase.co/**", (route) => {
    const url = route.request().url();
    if (url.endsWith("/post_message")) {
      said.push(route.request().postDataJSON().body);
      return route.fulfill({ status: 204 });
    }
    if (url.endsWith("/messages"))
      return route.fulfill({
        json: said.map((content, i) => ({
          sender: "dm",
          request: "roll" + i,
          sent: "2026-01-01T20:20:00Z",
          content,
          mode: "normal",
          result: { dice: [20], bonus: 0, total: 20 },
        })),
      });
    if (url.endsWith("/board_action")) {
      const d = route.request().postDataJSON();
      if (d.expected !== String(version))
        return route.fulfill({ status: 409, json: { code: "PT409" } });
      version++;
      if (d.action === "door") opened = [d.door];
      else {
        at = { x: d.cx, y: d.cy };
        steps.push(d.cx + "," + d.cy);
      }
      return route.fulfill({ status: 204 });
    }
    if (!url.endsWith("/read_board")) return route.fulfill({ json: [] });
    return route.fulfill({
      json: {
        version: String(version),
        dm: true,
        generation: 1,
        width: 640,
        height: 480,
        step: 32,
        edges: [
          // A wall right of the piece, and a door far from it.
          {
            kind: "wall",
            a: { x: 96, y: 0 },
            b: { x: 96, y: 96 },
            width: 0.1,
          },
          {
            kind: "door",
            a: { x: 480, y: 160 },
            b: { x: 480, y: 224 },
            width: 0.1,
          },
        ],
        opened,
        image: "map",
        png,
        tokens: [
          {
            id: "hero",
            label: "Lira",
            control: true,
            hp: "11",
            position: { ...at, shared: true },
          },
        ],
      },
    });
  });
  const seen: string[] = [];
  page.on("console", (m) => m.text().startsWith("EV ") && seen.push(m.text()));
  page.on("pageerror", (e) => seen.push("ERR " + e.message));
  page.on("request", (r) => {
    if (r.url().includes("board")) seen.push("RQ " + r.url().split("/").pop() + " " + JSON.stringify(r.postDataJSON()));
  });
  page.on("response", (r) => {
    if (r.url().includes("board")) seen.push("RS " + r.url().split("/").pop() + " " + r.status());
  });
  await page.addInitScript(() => {
    for (const type of ["pointerdown", "pointerup", "pointercancel", "gotpointercapture", "lostpointercapture", "mousedown", "mouseup", "click", "dragstart", "dragend", "selectstart", "contextmenu"])
      addEventListener(type, (e) => {
        const t = e.target as Element, m = e as PointerEvent;
        console.log("EV " + Math.round(performance.now()) + " " + type + " " + t.tagName + "." + (t.getAttribute?.("class") ?? "") + " in " + (t.parentElement?.getAttribute("class") ?? "") + " " + m.clientX + "," + m.clientY + " b" + m.buttons + " d" + m.detail);
      }, { capture: true });
  });
  await page.goto("/access");
  const hero = page.getByRole("button", { name: /Lira/ });
  await expect(hero).toContainText("3 · 3");
  const box = (await page.getByLabel("Mappa tattica").boundingBox())!;
  const cell = (x: number, y: number) =>
    [
      box.x + (box.width * (x + 0.5)) / 20,
      box.y + (box.height * (y + 0.5)) / 15,
    ] as const;
  await page.mouse.move(...cell(2, 2));
  await page.mouse.down();
  await page.mouse.move(...cell(3, 2), { steps: 6 });
  await expect(page.locator(".trail-steps")).toContainText("3 caselle");
  // Browsers may send no click after a pull: the next one must still count.
  await page.evaluate(() => {
    const swallow = (event: Event) => event.stopImmediatePropagation();
    addEventListener("click", swallow, { capture: true });
    addEventListener(
      "pointerdown",
      () => removeEventListener("click", swallow, { capture: true }),
      { capture: true, once: true },
    );
  });
  await page.mouse.up();
  await expect(hero).toContainText("4 · 3");
  expect(steps).toEqual(["2,3", "3,3", "3,2"]);
  await expect(page.getByRole("alert")).toHaveCount(0);

  // The last step is still being confirmed: until then the doors are locked.
  await expect(
    page.getByRole("button", { name: "Apri porta 2" }),
  ).toBeEnabled();
  await page.mouse.click(...cell(14.5, 5.5));
  try {
    await expect(
      page.getByRole("button", { name: "Chiudi porta 2" }),
    ).toBeVisible();
  } catch (e) {
    const [x, y] = cell(14.5, 5.5);
    console.log("DIAG\n" + seen.join("\n") + "\n" + (await page.evaluate(([x, y]) => {
      const el = document.elementFromPoint(x, y)!;
      return "AT " + el.outerHTML.slice(0, 200) + " | parent " + el.parentElement?.getAttribute("class") + " | alert " + document.querySelector("[role=alert]")?.textContent + " | " + JSON.stringify(document.querySelector(".board-scroll")?.getBoundingClientRect());
    }, [x, y])) + "\nBOX " + JSON.stringify(box) + " HERO " + (await hero.textContent()) + "\nEND");
    throw e;
  }
  expect(steps).toHaveLength(3);

  await page.getByRole("button", { name: "d20", exact: true }).click();
  await expect(page.getByRole("log")).toContainText("20");
  expect(said).toEqual(["/r 1d20"]);
  await expect(page.locator(".dice-throw")).toHaveCount(1);
  await expect(page.locator(".dice-throw")).toHaveCount(0, { timeout: 9000 });
});

test("le porte si aprono da tastiera e sul banco resta aperto un solo capitolo", async ({
  page,
}) => {
  await enter(page, "dm");
  await page.route("https://ds-test.supabase.co/**", (route) =>
    route.fulfill({
      json: route.request().url().includes("/campaigns")
        ? ["Abbazia", "Bosco", "Torre"].map((name) => ({
            id: name,
            name,
            owner_id: "dm",
          }))
        : [],
    }),
  );
  await page.goto("/access");
  const main = page.locator(".place.main");
  await expect(main).toContainText("Abbazia");
  await page.getByRole("button", { name: /Bosco/ }).focus();
  await page.keyboard.press("Enter");
  await expect(main).toContainText("Bosco");
  await page.keyboard.press("Enter");
  await expect(page.locator("#scelta")).toHaveText("Bosco");
  const chapter = (name: string) =>
    page.locator(".desk > details > summary").filter({ hasText: name });
  await chapter("Chat e dadi").click();
  await expect(page.locator("#chat")).toHaveJSProperty("open", true);
  await chapter("Compendio").click();
  await expect(page.locator("#catalogo")).toHaveJSProperty("open", true);
  await expect(page.locator("#chat")).toHaveJSProperty("open", false);
  await chapter("Compendio").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".desk > details[open]")).toHaveCount(0);

  // Every door can be chosen, on a phone too.
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: 800 });
    for (const name of ["Torre", "Bosco"]) {
      await page.getByText("Le mie campagne").click();
      await page.getByRole("button", { name: new RegExp(name) }).click();
      await page.getByRole("button", { name: "Apri la campagna" }).click();
      await expect(page.locator("#scelta")).toHaveText(name);
    }
  }
});

test("dalla porta grande il proprietario apre le impostazioni ed elimina", async ({
  page,
}) => {
  await enter(page, "dm");
  let names = ["Abbazia", "Bosco"];
  const removed: unknown[] = [];
  // Set while an answer is held back on its way.
  let held: Promise<void> | undefined;
  let read = () => {};
  await page.route("https://ds-test.supabase.co/**", async (route) => {
    const url = route.request().url();
    if (url.endsWith("/delete_campaign")) {
      const sent = route.request().postDataJSON();
      removed.push(sent);
      names = names.filter((name) => name !== sent.cid);
      return route.fulfill({ status: 204 });
    }
    if (url.includes("/campaigns")) {
      const rows = names.map((name) => ({ id: name, name, owner_id: "dm" }));
      read();
      await held;
      return route.fulfill({ json: rows });
    }
    return route.fulfill({
      json: url.includes("/memberships")
        ? [{ campaign_id: "Bosco", role: "player", user_id: "lira" }]
        : [],
    });
  });
  await page.goto("/access");
  const main = page.locator(".place.main");
  const button = (name: string) => main.getByRole("button", { name });
  await page.getByRole("button", { name: /Bosco/ }).click();
  await button("Impostazioni").click();
  await expect(main).toContainText("Giocatore · lira");
  await page.keyboard.press("Escape");
  await expect(button("Impostazioni")).toBeFocused();
  await button("Elimina").click();
  await expect(button("Elimina per sempre")).toBeDisabled();
  await main.getByLabel(/per confermare/).fill("Abbazia");
  await expect(button("Elimina per sempre")).toBeDisabled();
  await main.getByLabel(/per confermare/).fill("Bosco");
  await button("Elimina per sempre").click();
  await expect(main).toContainText("Abbazia");
  await expect(page.locator(".place")).toHaveCount(1);
  expect(removed).toEqual([{ cid: "Bosco", title: "Bosco" }]);

  // What others do appears by itself, even if it happens during a reading.
  const focus = () => page.evaluate(() => dispatchEvent(new Event("focus")));
  await page.waitForLoadState("networkidle");
  let release = () => {};
  held = new Promise((resolve) => (release = resolve));
  const reading = new Promise<void>((resolve) => (read = resolve));
  await focus();
  await reading;
  names = ["Abbazia", "Torre"];
  await focus();
  release();
  await expect(page.getByRole("button", { name: /Torre/ })).toBeVisible();
});
